import { prijavaDokument } from "../print/prijavaDok";
import { zbir } from "../calc/vals";
import { kolona } from "../calc/taksacija";
import type { Ctx } from "./context";
import { dokumentAkcije, formaPolja, imeFajla, poljaObrasca, type PoljeOpis } from "./dokument";
import { h } from "./dom";
import { odjelUpozorenja, stavkeOdjela } from "./odjel";

const POLJA: readonly PoljeOpis[] = [
  { ime: "rok", naslov: "Planirani rok za sječu", pomoc: "u 2027./2028. godini" },
  { ime: "vrsta", naslov: "Vrsta sječe", tip: "izbor", opcije: ["Redovna", "Sanitarna"] },
  { ime: "obrazlozenje", naslov: "Obrazloženje za sanitarnu sječu", tip: "dugo" },
  { ime: "obnova", naslov: "Način obnove šuma", tip: "dugo" },
  { ime: "mjere", naslov: "Šumsko-uzgojne i zaštitne mjere poslije sječe", tip: "dugo" },
  { ime: "izvlacenje", naslov: "Način izvlačenja sortimenata" },
  { ime: "doznacio1", naslov: "Doznaku izvršili (1)" }, { ime: "doznacio2", naslov: "Doznaku izvršili (2)" },
  { ime: "projektant", naslov: "Projekat izradio" }, { ime: "direktor", naslov: "Direktor" },
  { ime: "mjesto", naslov: "Mjesto", pomoc: "Bosanska Krupa" }, { ime: "datum", naslov: "Datum", pomoc: "novembar, 2026. godine" },
];

export function prijavaView(ctx: Ctx): HTMLElement {
  const p = poljaObrasca(ctx);
  const sve = stavkeOdjela(ctx), stavke = sve.filter((x) => zbir(kolona(x.t.redovi, "c")) > 0);
  const napravi = () => prijavaDokument(ctx.odsjek, stavke, p.polja());
  const dok = dokumentAkcije(ctx, napravi, imeFajla("Prijava sječe", ctx));
  return h("div", { className: "stack" },
    h("p", { className: "note" }, `Prijava sječe za odjel ${ctx.odsjek.odjel}: u tabeli su odsjeci ovog odjela s unesenom doznakom (${stavke.length}). Tekstovi se pamte i važe za sve odjele, osim roka, vrste sječe i datuma.`),
    odjelUpozorenja(sve, false),
    h("section", { className: "block entry" }, h("div", { className: "blockhead" }, h("h3", {}, "Podaci za prijavu"), dok.akcije),
      h("div", { className: "forma" }, ...formaPolja(POLJA, p, dok.osvjezi))),
    dok.pregled);
}
