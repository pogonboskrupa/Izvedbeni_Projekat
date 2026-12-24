// Gazdinske klase: normalna zaliha, dozvoljeni intenzitet i šifarnik; poređenje sa stanjem izabranog odsjeka.
import { klasaZaliha, nazivGk, normalaGk, RAZREDI_DEBLJINE, RAZREDI_STAROSTI } from "../calc/gazdinskeKlase";
import { KLASE_ZALIHA, NAZIVI_GK } from "../data/gazdinskeKlase";
import { intenzitet, kolona, poGrupi } from "../calc/taksacija";
import { zbir } from "../calc/vals";
import { stanje, taksacijaZa, type Ctx } from "./context";
import { fmt, h, pct } from "./dom";
import { stupci } from "./graf";
import { tabela, type Row } from "./table";

const izbor = { gk: 0, odsjek: "", trazi: "" };

export function gkView(ctx: Ctx): HTMLElement {
  const o = ctx.odsjek, kljuc = `${o.gjBr}/${o.odjel}/${o.odsjek}`;
  // Promjena odsjeka gore vraća prikaz na njegovu klasu.
  if (izbor.odsjek !== kljuc) { izbor.odsjek = kljuc; izbor.gk = o.gk; }
  const gk = izbor.gk, k = klasaZaliha(gk), n = normalaGk(gk);
  const bira = h("select", { id: "gk-izbor", ariaLabel: "Gazdinska klasa" },
    ...[...new Set([...Object.keys(NAZIVI_GK).map(Number), o.gk])].sort((a, b) => a - b).map((x) => h("option", { value: String(x) }, `${x}${x === o.gk ? " (ovaj odsjek)" : ""}`)));
  bira.value = String(gk);
  bira.onchange = () => { izbor.gk = Number(bira.value); ctx.rerender(); };

  const cinjenica = (naslov: string, v: string): HTMLElement | false => v !== "" && h("div", { className: "cinjenica" }, h("small", {}, naslov), h("span", {}, v));
  const vrh = h("section", { className: "block" },
    h("div", { className: "blockhead" }, h("h2", {}, `Gazdinska klasa ${gk}`), bira),
    h("p", { className: "gk-naziv" }, nazivGk(gk) || "Klasa nije u šifarniku."),
    h("div", { className: "cinjenice" },
      cinjenica("Dozvoljeni intenzitet, četinari", n?.intenzitet.Č === undefined ? "nije određen" : pctB(n.intenzitet.Č)), cinjenica("Dozvoljeni intenzitet, lišćari", n?.intenzitet.L === undefined ? "nije određen" : pctB(n.intenzitet.L)),
      ...(k ? [cinjenica("Sistem gospodarenja", k.sistem), cinjenica("Omjer smjese", k.smjesa), cinjenica("Prosječni bonitet", k.bonitet),
        cinjenica(k.razredi === "starost" ? "Produkcioni period" : "Završni debljinski stepen", k.stepen), cinjenica("Obnova", k.obnova),
        cinjenica("Površina klase", `${fmt(k.povrsina, 1)} ha`), cinjenica("Sklop", k.sklop === null ? "" : `${fmt(k.sklop, 1)} %`)] : [])));

  const dijelovi: HTMLElement[] = [];
  if (k) {
    const razredi = k.razredi === "starost" ? RAZREDI_STAROSTI : RAZREDI_DEBLJINE;
    const uk = razredi.map((_, i) => Object.values(k.vrste).reduce((a, v) => a + (v[i] ?? 0), 0));
    dijelovi.push(tabela(`Normalna zaliha u sredini turnusa (m³/ha), po ${k.razredi === "starost" ? "klasama starosti" : "debljinskim razredima"}`, ["Vrsta drveća", ...razredi, "Ukupno"], [
      ...Object.entries(k.vrste).map(([v, x]): Row => ({ label: v, cells: [...x, k.ukupno[v] ?? 0] })),
      { label: "UKUPNO", kind: "total", cells: [...uk, Object.values(k.ukupno).reduce((a, b) => a + b, 0)] }]));
    if (gk === o.gk) {
      const t = taksacijaZa(ctx.data, o, stanje(ctx)), P = t.povrsina, d = kolona(t.redovi, "d").map((x) => (P > 0 ? x / P : 0));
      const ukN = Object.values(k.ukupno).reduce((a, b) => a + b, 0), ukD = zbir(d);
      if (k.razredi === "debljina") dijelovi.push(stupci(`Odjel ${o.odjel}, odsjek ${o.odsjek}: stanje poslije sječe i normala`, "m³/ha", [...RAZREDI_DEBLJINE, ">80"],
        [{ naziv: "poslije sječe", vrijednosti: [(d[0] ?? 0) + (d[1] ?? 0), ...d.slice(2)] }, { naziv: "normala", vrijednosti: [...uk, 0] }]));
      const int = (cet: boolean): string => pct(intenzitet(poGrupi(t.redovi, cet)));
      dijelovi.push(h("p", { className: "note" }, `Zaliha poslije sječe je ${fmt(ukD)} m³/ha, normalna ${fmt(ukN)} m³/ha: ${ukD < ukN ? "ispod" : "iznad"} normale za ${fmt(Math.abs(ukD - ukN))} m³/ha. Ostvareni intenzitet: četinari ${int(true)}, lišćari ${int(false)}.`));
    }
  } else dijelovi.push(h("p", { className: "note" }, "Za ovu klasu ŠGO ne daje normalnu zalihu."));

  const pregled = tabela("Sve klase s normalnom zalihom", ["GK", "Površina (ha)", "Omjer smjese", "Zaliha (m³/ha)", "Četinari (%)", "Lišćari (%)"], KLASE_ZALIHA.map((x): Row => {
    const i = normalaGk(x.gk)?.intenzitet;
    return { label: String(x.gk), kind: x.gk === gk ? "sum" : undefined, cells: [fmt(x.povrsina, 1), x.smjesa, Object.values(x.ukupno).reduce((a, b) => a + b, 0), i?.Č === undefined ? "–" : fmt(i.Č), i?.L === undefined ? "–" : fmt(i.L)] };
  }));

  const redovi = h("tbody");
  const crtaj = (): void => {
    const q = izbor.trazi.trim().toLowerCase();
    const nadjeno = Object.entries(NAZIVI_GK).filter(([s, naziv]) => s.includes(q) || naziv.toLowerCase().includes(q));
    redovi.replaceChildren(...(nadjeno.length ? nadjeno.map(([s, naziv]) => {
      const b = h("button", { type: "button", className: "link" }, s);
      b.onclick = () => { izbor.gk = Number(s); ctx.rerender(); scrollTo({ top: 0 }); };
      return h("tr", {}, h("th", { scope: "row" }, b), h("td", { className: "tekst" }, naziv));
    }) : [h("tr", {}, h("td", { colSpan: 2, className: "tekst" }, "Nema klase za ovu pretragu."))]));
  };
  const trazi = h("input", { type: "search", placeholder: "Šifra ili dio naziva", value: izbor.trazi, ariaLabel: "Traži u šifarniku" });
  trazi.oninput = () => { izbor.trazi = trazi.value; crtaj(); };
  crtaj();
  return h("div", { className: "stack" }, vrh, ...dijelovi, pregled,
    h("section", { className: "block" }, h("div", { className: "blockhead" }, h("h3", {}, "Šifarnik gazdinskih klasa"), trazi),
      h("p", { className: "note" }, "Šifarnik nije potpun, a nazivi koji završavaju sa „…“ skraćeni su već u izvorniku. Upiši puni opis u Postavkama."),
      h("div", { className: "scroll" }, h("table", { className: "sifarnik" }, redovi))));
}
const pctB = (x: number): string => `${fmt(x)} %`;
