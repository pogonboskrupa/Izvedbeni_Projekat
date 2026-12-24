import { NAZIV_GRUPE, SORTIMENTI, cijenaKljuc } from "../calc/omjer";
import { cijeneSortimenata, citajCjenovnik, type CjenovnikFajl } from "../calc/cjenovnikFajl";
import { xlsxTekst } from "../ai/izvuciTekst";
import { izJsona } from "../calc/cjenovnikJson";
import { citajSpremljeni, cjenovnikZa, godinaFajla, godineCjenovnika, objavljeniCjenovnik, spremiCjenovnik, ukloniCjenovnik } from "../cjenovnikDb";
import { parseBroj } from "../parse";
import { GRUPE, type Cijena } from "../types";
import { POLJE_GODINE } from "../store";
import { cijeneOdjela, godinaOdjela, kljucOdjela, type Ctx } from "./context";
import { fmt, h } from "./dom";

const prikaz = { list: 0, trazi: "" };
const cij = (x: number | null | undefined): string => (x == null ? "–" : fmt(x));

export function cijeneView(ctx: Ctx): HTMLElement {
  const godina = godinaOdjela(ctx);
  const polje = (key: string, field: keyof Cijena, label: string): HTMLElement => {
    const v = cijeneOdjela(ctx)[key]?.[field];
    const input = h("input", { id: `c-${key}-${field}`, inputMode: "decimal", value: v == null ? "" : fmt(v), ariaLabel: label });
    input.onchange = () => {
      const n = input.value.trim() === "" ? null : parseBroj(input.value);
      const neispravno = input.value.trim() !== "" && n === null;
      input.classList.toggle("bad", neispravno);
      if (neispravno) return ctx.toast(`"${input.value}" nije cijena.`);
      const cj = cijeneOdjela(ctx);
      ctx.store.setCjenovnik(godina, { ...cj, [key]: { ...cj[key]!, [field]: n } });
    };
    return h("td", {}, input);
  };
  const reset = h("button", { type: "button", className: "ghost" }, "Vrati početne cijene");
  reset.onclick = () => {
    if (reset.dataset.potvrda !== "1") { reset.dataset.potvrda = "1"; reset.textContent = "Klikni još jednom za vraćanje"; return; }
    ctx.store.setCjenovnik(godina, ctx.store.pocetniCjenovnik(godina));
    ctx.rerender();
  };

  const vlastiti = citajSpremljeni(), objavljeni = objavljeniCjenovnik(godina), fajl = cjenovnikZa(godina), koristiSe = vlastiti !== null && fajl !== null && godinaFajla(vlastiti) === godina;
  const izbor = h("input", { type: "file", id: "cjenovnik-fajl", accept: ".xlsx,.json" });
  izbor.onchange = async () => {
    const f = izbor.files?.[0];
    if (!f) return;
    try {
      if (f.size > 5_000_000) throw new Error("fajl je prevelik");
      const novi = /\.json$/i.test(f.name) ? izJsona(JSON.parse(await f.text()), Date.now()) : citajCjenovnik(f.name, xlsxTekst(new Uint8Array(await f.arrayBuffer())), Date.now());
      if (!spremiCjenovnik(novi)) throw new Error("preglednik ne dozvoljava spremanje");
      ctx.toast(godinaFajla(novi) === godina ? `Učitan cjenovnik ${godina}.` : `Učitan cjenovnik ${godinaFajla(novi)}. Odjel ostaje na ${godina || "starom"} dok ga ne promijeniš.`);
      ctx.rerender();
    } catch (e) {
      ctx.toast(`Cjenovnik nije učitan: ${e instanceof Error ? e.message : "neispravan fajl"}`);
      izbor.value = "";
    }
  };

  // Razlike se prvo pokažu: učitavanje fajla samo po sebi ne mijenja cijene u projektu.
  const razlike = (f: CjenovnikFajl): HTMLElement => {
    const nove = cijeneSortimenata(f), sad = cijeneOdjela(ctx);
    const lista = GRUPE.flatMap((g) => SORTIMENTI[g].flatMap((s) => {
      const k = cijenaKljuc(g, s.id), n = nove[k], c = sad[k];
      return n && (n.prodaja !== (c?.prodaja ?? null) || n.panj !== (c?.panj ?? null)) ? [{ k, naziv: `${NAZIV_GRUPE[g]}: ${s.naziv}`, c, n }] : [];
    }));
    if (!lista.length) return h("p", { className: "warn ok" }, `Cijene u projektu odgovaraju: ${f.naziv}.`);
    const primijeni = h("button", { type: "button", className: "primary" }, `Primijeni (${lista.length})`);
    primijeni.onclick = () => { ctx.store.setCjenovnik(godina, { ...sad, ...Object.fromEntries(lista.map((x) => [x.k, x.n])) }); ctx.toast("Cijene su primijenjene."); ctx.rerender(); };
    return h("section", { className: "block" }, h("div", { className: "blockhead" }, h("h3", {}, `Razlike: cijene u projektu i ${f.naziv}`), primijeni),
      h("div", { className: "scroll" }, h("table", {},
        h("thead", {}, h("tr", {}, ...["Sortiment", "Prodajna sada", "Prodajna nova", "Na panju sada", "Na panju nova"].map((t) => h("th", {}, t)))),
        h("tbody", {}, ...lista.map((x) => h("tr", {}, h("th", { scope: "row" }, x.naziv), ...[x.c?.prodaja, x.n.prodaja, x.c?.panj, x.n.panj].map((v) => h("td", {}, cij(v)))))))));
  };

  const pregled = (f: CjenovnikFajl): HTMLElement => {
    const listovi = f.listovi.filter((l) => !/^sadr/i.test(l.naziv));
    prikaz.list = Math.min(prikaz.list, listovi.length - 1);
    const okvir = h("div", { className: "scroll cjenovnik-list" }), nav = h("nav", { className: "pod" });
    const crtaj = (): void => {
      const q = prikaz.trazi.trim().toLowerCase(), l = listovi[prikaz.list]!;
      nav.replaceChildren(...listovi.map((x, i) => {
        const b = h("button", { type: "button", role: "tab" }, x.naziv);
        b.setAttribute("aria-selected", String(i === prikaz.list));
        b.onclick = () => { prikaz.list = i; crtaj(); };
        return b;
      }));
      const kolona = Math.max(...l.redovi.map((r) => r.length));
      const jeNaslov = (r: readonly string[]): boolean => r.slice(1).every((c) => c === "");
      // Uz pogodak ostaje i naslov njegove grupe, inače se ne vidi kojoj cijeni red pripada.
      let grupa: readonly string[] | null = null;
      const redovi = l.redovi.filter((r) => !/^← /.test(r[0] ?? "")).flatMap((r) => {
        if (q === "") return [r];
        if (jeNaslov(r)) { grupa = r; return r.join(" ").toLowerCase().includes(q) ? [r] : []; }
        if (!r.join(" ").toLowerCase().includes(q)) return [];
        const g = grupa; grupa = null;
        return g ? [g, r] : [r];
      });
      okvir.replaceChildren(redovi.length ? h("table", { className: "sifarnik" }, h("tbody", {}, ...redovi.map((r) => (jeNaslov(r)
        ? h("tr", { className: "sum" }, h("td", { colSpan: kolona, className: "tekst" }, r[0] ?? ""))
        : h("tr", {}, ...Array.from({ length: kolona }, (_, i) => {
          const c = r[i] ?? "", n = c !== "" && /^\d+(\.\d+)?$/.test(c);
          return h("td", { className: n ? "" : "tekst" }, n ? fmt(Number(c)).replace(/,00$/, i === 0 ? "" : ",00") : c);
        })))))) : h("p", { className: "note" }, "Nema reda za ovu pretragu."));
    };
    const trazi = h("input", { type: "search", placeholder: "Traži u listu (npr. hrast)", value: prikaz.trazi, ariaLabel: "Traži u cjenovniku" });
    trazi.oninput = () => { prikaz.trazi = trazi.value; crtaj(); };
    crtaj();
    return h("section", { className: "block" }, h("div", { className: "blockhead" }, h("h3", {}, "Cijeli cjenovnik"), trazi), nav, okvir);
  };

  const ukloni = h("button", { type: "button", className: "ghost" }, "Ukloni učitani fajl");
  ukloni.onclick = () => { ukloniCjenovnik(); ctx.rerender(); };
  const godine = godineCjenovnika(), izbor2 = h("select", { id: "cj-godina" }, ...[...new Set([...godine, godina])].sort().map((g) => h("option", { value: g }, g || "iz elaborata")));
  izbor2.value = godina;
  izbor2.onchange = () => { ctx.store.setObrazac(kljucOdjela(ctx.odsjek), { [POLJE_GODINE]: izbor2.value }); ctx.rerender(); };
  return h("div", { className: "stack" },
    h("section", { className: "block" }, h("div", { className: "blockhead" }, h("h3", {}, fajl ? fajl.naziv : "Cjenovnik"),
        h("label", { className: "inline" }, `Cjenovnik za odjel ${ctx.odsjek.odjel}: `, izbor2)),
      godina !== "" && !fajl && h("p", { className: "warn" }, `Cjenovnik ${godina} nije učitan u ovom pregledniku, pa cijene nisu pouzdane. Učitaj ga ili izaberi drugi.`),
      h("p", { className: "note" }, "Odjel ostaje na cjenovniku s kojim je započet; novi cjenovnik vrijedi za odjele u koje još ništa nije uneseno."),
      h("p", { className: "note" }, `${koristiSe ? "Koristi se fajl učitan samo u ovom pregledniku." : objavljeni ? "Objavljen uz aplikaciju, vrijedi za sve korisnike." : "Cjenovnik nije objavljen uz aplikaciju."} Iz njega se uzimaju cijene sortimenata (međustovarište i na panju, bez PDV) i usluga sječe i izvoza po kategorijama. Drugi cjenovnik (Excel ili JSON) možeš učitati samo za sebe.`),
      h("div", { className: "alati" }, h("label", { className: "inline" }, "Učitaj drugi: ", izbor), vlastiti && h("span", { className: "cip" }, `učitan ${godinaFajla(vlastiti)}: ${new Date(vlastiti.datum).toLocaleDateString("bs-BA")}`), vlastiti && ukloni)),
    fajl && razlike(fajl),
    h("section", { className: "block" }, h("div", { className: "blockhead" }, h("h3", {}, `Cijene ${godina} (KM/m³)`), reset),
      h("p", { className: "note" }, "Ove cijene ulaze u prihod i član 67 za sve odjele na ovom cjenovniku. Prazno polje znači da cijena nije poznata."),
      h("div", { className: "cards" }, ...GRUPE.map((g) => h("div", {}, h("h3", {}, NAZIV_GRUPE[g]),
        h("div", { className: "scroll" }, h("table", { className: "unos omjer" },
          h("thead", {}, h("tr", {}, h("th", {}, "Sortiment"), h("th", {}, "Prodajna"), h("th", {}, "Na panju"))),
          h("tbody", {}, ...SORTIMENTI[g].map((s) => {
            const key = cijenaKljuc(g, s.id);
            return h("tr", {}, h("th", { scope: "row" }, s.naziv), polje(key, "prodaja", `${s.naziv} prodajna`), polje(key, "panj", `${s.naziv} na panju`));
          })))))))),
    fajl && pregled(fajl));
}
