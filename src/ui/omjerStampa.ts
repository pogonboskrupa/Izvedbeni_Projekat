import { omjerDokument, FAZE } from "../print/omjerDok";
import { cijeneOdjela, type Ctx } from "./context";
import { dokumentAkcije, formaPolja, imeFajla, poljaObrasca, type PoljeOpis } from "./dokument";
import { h } from "./dom";
import { odjelUpozorenja, stavkeOdjela, zbirOdjela } from "./odjel";

const POLJA: readonly PoljeOpis[] = [
  ...FAZE.map((naziv, i): PoljeOpis => ({ ime: `tr${i + 1}`, naslov: `${i + 1}. ${naziv} (KM)`, pomoc: "0,00" })),
  { ime: "rezija", naslov: "Ostali režijski troškovi (KM)", pomoc: "0,00" },
];

// Štampa omjera sortimenata za cijeli odjel: omjer po grupama, formiranje prihoda i rekapitulacija troškova (uzorak omjer.docx).
export function omjerStampa(ctx: Ctx): HTMLElement {
  const p = poljaObrasca(ctx);
  const napravi = () => {
    const stavke = stavkeOdjela(ctx);
    return omjerDokument(ctx.odsjek.odjel, ctx.odsjek.gj, zbirOdjela(ctx, stavke), cijeneOdjela(ctx), p.polja());
  };
  const dok = dokumentAkcije(ctx, napravi, imeFajla("Omjer sortimenata", ctx));
  return h("details", { className: "block", open: true },
    h("summary", {}, h("h3", {}, "Štampa omjera sortimenata za odjel"), h("small", {}, `odjel ${ctx.odsjek.odjel}, svi odsjeci`)),
    h("p", { className: "note" }, "Štampa zbraja sve odsjeke odjela. Troškovi se upisuju ručno; stavke po čl. 67 ZOŠ (4 % i 5 %) se računaju iz vrijednosti na panju."),
    odjelUpozorenja(stavkeOdjela(ctx), true),
    dok.akcije,
    h("div", { className: "forma" }, ...formaPolja(POLJA, p, dok.osvjezi)),
    dok.pregled);
}
