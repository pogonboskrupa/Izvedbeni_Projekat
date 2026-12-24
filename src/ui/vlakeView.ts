import { docxTekst, xlsxTekst } from "../ai/izvuciTekst";
import { citajSpisak, MAX_VLAKA, prosjekVlaka, prosjekZone, provjeriSpisak, ukupnaDuzina, vlakeIzTeksta, zapisiVlake, type Vlaka } from "../calc/vlake";
import { brojZona, nazivZone, zone, zicaraZone } from "../calc/zone";
import { parseBroj } from "../parse";
import { vlakeDokument } from "../print/vlakeDok";
import type { Ctx } from "./context";
import { dokumentAkcije, imeFajla, poljaObrasca } from "./dokument";
import { fmt, h } from "./dom";

const PRAZNA: Vlaka = { broj: "", duzina: null, zona: 0 };
const kratko = (x: number): string => fmt(x).replace(/,00$/, "");

export function vlakeView(ctx: Ctx): HTMLElement {
  const p = poljaObrasca(ctx), nZona = brojZona(p.polja()), nazivi = zone(p.polja(), {}).map(nazivZone);
  let vlake: readonly Vlaka[] = citajSpisak(p.polja().vl);
  const dok = dokumentAkcije(ctx, () => vlakeDokument(ctx.odsjek.odjel, ctx.odsjek.gj, vlake), imeFajla("Vlake", ctx));
  const sazetak = h("div", { className: "stack" }), tijelo = h("tbody");

  const osvjezi = (): void => {
    const pros = prosjekVlaka(vlake), upoz = provjeriSpisak(vlake, nZona);
    const stat = (naslov: string, v: string, sub: string): HTMLElement => h("div", { className: "stat" }, h("span", {}, naslov), h("strong", {}, v), h("small", {}, sub));
    const poZonama = nZona > 1 ? nazivi.flatMap((n, i) => (zicaraZone(p.polja(), i + 1) ? [] : [stat(n, prosjekZone(vlake, i + 1, nZona) === null ? "–" : `${prosjekZone(vlake, i + 1, nZona)} m`, "prosjek zone")])) : [];
    sazetak.replaceChildren(h("div", { className: "stats" }, stat("Broj vlaka", String(vlake.length), "u spisku"), stat("Ukupna dužina", kratko(ukupnaDuzina(vlake)), "m"),
      stat("Prosječna dužina", pros === null ? "–" : `${pros} m`, "zaokruženo na 10 m"), ...poZonama),
      ...(upoz.length ? [h("ul", { className: "warn" }, ...upoz.map((x) => h("li", {}, x)))] : []));
    dok.osvjezi();
  };
  const spremi = (nove: readonly Vlaka[]): void => {
    if (nove.length > MAX_VLAKA) ctx.toast(`Spisak prima najviše ${MAX_VLAKA} vlaka; višak nije upisan.`);
    vlake = nove.slice(0, MAX_VLAKA);
    p.postavi("vl", zapisiVlake(vlake));
    osvjezi();
  };
  const zamijeni = (i: number, izmjena: Partial<Vlaka>): void => {
    const nova = i < vlake.length ? vlake : [...vlake, PRAZNA];
    spremi(nova.map((v, j) => (j === i ? { ...v, ...izmjena } : v)));
    if (i === tijelo.children.length - 1 && vlake.length < MAX_VLAKA) tijelo.append(red(i + 1)); // uvijek ostaje jedan prazan red
  };
  const fokus = (i: number, kolona: "broj" | "duz"): void => { const el = document.getElementById(`vl-${kolona}-${i}`); if (el instanceof HTMLInputElement) { el.focus(); el.select(); } };

  function red(i: number): HTMLElement {
    const v = vlake[i] ?? PRAZNA;
    const broj = h("input", { type: "text", id: `vl-broj-${i}`, autocomplete: "off", maxLength: 12, value: v.broj, ariaLabel: `Broj vlake, red ${i + 1}` });
    const duz = h("input", { type: "text", id: `vl-duz-${i}`, inputMode: "decimal", autocomplete: "off", value: v.duzina === null ? "" : kratko(v.duzina), ariaLabel: `Dužina u metrima, red ${i + 1}` });
    broj.onchange = () => { broj.value = broj.value.replace(/[=;\s]/g, ""); zamijeni(i, { broj: broj.value }); };
    duz.onchange = () => {
      const t = duz.value.replace(/\s*m$/i, "").trim(), n = t === "" ? null : parseBroj(t);
      duz.classList.toggle("bad", t !== "" && n === null);
      if (t !== "" && n === null) return ctx.toast(`"${duz.value}" nije dužina (red ${i + 1}).`);
      zamijeni(i, { duzina: n });
    };
    // Enter vodi kroz spisak kao u Excelu: broj → dužina → sljedeća vlaka.
    broj.onkeydown = (e) => { if (e.key === "Enter") fokus(i, "duz"); };
    duz.onkeydown = (e) => { if (e.key === "Enter") { duz.blur(); fokus(i + 1, "broj"); } };
    broj.onpaste = (e) => {
      const nove = vlakeIzTeksta(e.clipboardData?.getData("text/plain") ?? "");
      if (!nove.length) return;
      e.preventDefault();
      spremi([...vlake.slice(0, i), ...nove, ...vlake.slice(i)]);
      crtaj();
      ctx.toast(`Zalijepljeno vlaka: ${nove.length}.`);
    };
    const zona = h("select", { ariaLabel: `Zona, red ${i + 1}` }, h("option", { value: "0" }, "–"), ...nazivi.map((n, z) => h("option", { value: String(z + 1) }, n)));
    zona.value = String(v.zona <= nZona ? v.zona : 0);
    zona.onchange = () => zamijeni(i, { zona: Number(zona.value) });
    const brisi = h("button", { type: "button", className: "ghost", ariaLabel: `Ukloni red ${i + 1}` }, "Ukloni");
    brisi.onclick = () => { if (i < vlake.length) { spremi(vlake.filter((_, j) => j !== i)); crtaj(); } };
    return h("tr", {}, h("th", { scope: "row" }, `${i + 1}.`), h("td", {}, broj), h("td", {}, duz), nZona > 1 && h("td", {}, zona), h("td", {}, brisi));
  }
  function crtaj(): void { tijelo.replaceChildren(...Array.from({ length: Math.min(vlake.length + 1, MAX_VLAKA) }, (_, i) => red(i))); }

  const fajl = h("input", { type: "file", id: "vl-fajl", accept: ".docx,.xlsx" });
  fajl.onchange = async () => {
    const f = fajl.files?.[0];
    if (!f) return;
    try {
      if (f.size > 10_000_000) throw new Error("fajl je prevelik");
      const b = new Uint8Array(await f.arrayBuffer()), nove = vlakeIzTeksta(/\.docx$/i.test(f.name) ? docxTekst(b) : xlsxTekst(b));
      if (!nove.length) throw new Error("nema tabele s brojem i dužinom vlake");
      if (vlake.length && !confirm(`Zamijeniti postojeći spisak (${vlake.length}) spiskom iz fajla (${nove.length})?`)) return;
      spremi(nove); crtaj();
      ctx.toast(`Učitano vlaka: ${vlake.length}.`);
    } catch (e) { ctx.toast(`Spisak nije učitan: ${e instanceof Error ? e.message : "neispravan fajl"}`); }
    finally { fajl.value = ""; }
  };
  const dalje = h("button", { type: "button", className: "ghost" }, "Otvori Kategorizaciju");
  dalje.onclick = () => ctx.idi("Kategorizacija");

  crtaj(); osvjezi();
  return h("div", { className: "stack" },
    h("p", { className: "note" }, `Vlake odjela ${ctx.odsjek.odjel}. Prosjek je zbir dužina podijeljen s brojem vlaka i sam se prenosi u Kategorizaciju kao distanca privlačenja.${nZona > 1 ? " Odjel ima više transportnih zona: izaberi zonu za svaku vlaku da se prosjek računa po zonama." : ""}`),
    sazetak,
    h("div", { className: "vlake" },
      h("section", { className: "block entry" }, h("div", { className: "blockhead" }, h("h3", {}, "Spisak vlaka"), dalje),
        h("p", { className: "note" }, "Možeš zalijepiti kolone iz Excela (broj, dužina) u polje za broj, ili učitati Word/Excel spisak."),
        h("label", { className: "inline" }, "Učitaj spisak: ", fajl),
        h("div", { className: "scroll" }, h("table", { className: "unos" },
          h("thead", {}, h("tr", {}, h("th", {}, "R/B"), h("th", {}, "Broj vlake"), h("th", {}, "Dužina (m)"), nZona > 1 && h("th", {}, "Zona"), h("th"))), tijelo))),
      h("section", { className: "stack" }, h("div", { className: "block blockhead" }, h("h3", {}, "Dužina traktorskih vlaka"), dok.akcije), dok.pregled)));
}
