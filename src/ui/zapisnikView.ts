import { zapisnikDokument } from "../print/zapisnikDok";
import type { Ctx } from "./context";
import { dokumentAkcije, formaPolja, imeFajla, poljaObrasca, type PoljeOpis } from "./dokument";
import { h } from "./dom";
import { odjelUpozorenja, stavkeOdjela, zbirOdjela } from "./odjel";

const POLJA: readonly PoljeOpis[] = [
  { ime: "broj", naslov: "Broj" }, { ime: "dana", naslov: "Dana (zaglavlje)" }, { ime: "datumPregleda", naslov: "Datum pregleda doznake" },
  { ime: "odluka", naslov: "Odluka o imenovanju komisije", pomoc: "011-2726-1/24 od 1.10.2024. godine" },
  { ime: "clan1", naslov: "Komisija: 1. (predsjednik)" }, { ime: "clan2", naslov: "Komisija: 2." }, { ime: "clan3", naslov: "Komisija: 3." },
  { ime: "prisutan", naslov: "U prisustvu" },
  { ime: "putevi", naslov: "Tehnološki putevi (km)" }, { ime: "rok", naslov: "Rok završetka (I i II faza)", pomoc: "2027./2028. godina" },
  { ime: "pos_ha", naslov: "Pošumljavanje (ha)" }, { ime: "pos_vrsta", naslov: "Vrsta sadnica (kom.)" },
  { ime: "njega_ha", naslov: "Njega (ha)" }, { ime: "njega_vrsta", naslov: "Vrsta prorjede" },
];
const USLOVI = [["uf", "5. Uslovi rada, I faza (sječa)", ["Gravitaciona zona", "Kategorija"]],
  ["uo", "6a) Obla građa", ["Gravitaciona zona", "Uslovi rada – kategorija", "Srednja udaljenost (m)"]],
  ["up", "6b) Prostorno drvo", ["Gravitaciona zona", "Uslovi rada – kategorija", "Sred. udaljenost (m)"]]] as const;

export function zapisnikView(ctx: Ctx): HTMLElement {
  const p = poljaObrasca(ctx);
  const stavke = stavkeOdjela(ctx), z = zbirOdjela(ctx, stavke);
  const napravi = () => zapisnikDokument(ctx.odsjek.odjel, ctx.odsjek.gj, stavke.flatMap((x) => x.t.redovi), z, p.polja());
  const dok = dokumentAkcije(ctx, napravi, imeFajla("Zapisnik", ctx));
  const tabeleUslova = USLOVI.map(([prefiks, naslov, kolone]) => h("details", { className: "block" }, h("summary", {}, h("h3", {}, naslov)),
    h("div", { className: "scroll" }, h("table", { className: "unos" },
      h("thead", {}, h("tr", {}, ...kolone.map((k) => h("th", {}, k)))),
      h("tbody", {}, ...[1, 2, 3, 4].map((r) => h("tr", {}, ...kolone.map((k, j) => {
        const ime = `${prefiks}${r}_${j + 1}`;
        const unos = h("input", { type: "text", maxLength: 60, value: p.polja()[ime] ?? "", ariaLabel: `${naslov}, red ${r}, ${k}` });
        unos.onchange = () => { p.postavi(ime, unos.value); dok.osvjezi(); };
        return h("td", {}, unos);
      }))))))));
  return h("div", { className: "stack" },
    h("p", { className: "note" }, `Zapisnik o pregledu odjela ${ctx.odsjek.odjel}: doznačena masa i sortimenti se zbrajaju za sve odsjeke odjela (iz kartica Taksacioni podaci i Omjer sortimenata). Imena komisije i ostali stalni tekstovi se pamte za sve odjele.`),
    odjelUpozorenja(stavke, true),
    h("section", { className: "block entry" }, h("div", { className: "blockhead" }, h("h3", {}, "Podaci za zapisnik"), dok.akcije),
      h("div", { className: "forma" }, ...formaPolja(POLJA, p, dok.osvjezi))),
    ...tabeleUslova, dok.pregled);
}
