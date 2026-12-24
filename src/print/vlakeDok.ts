// „Dužina traktorskih vlaka“ po uzorku Vlake.docx: isti raspored i fontovi, bez sivih polja (štampa je bez boja).
import { prosjekVlaka, ukupnaDuzina, type Vlaka } from "../calc/vlake";
import { par, tab, tx, type Blok, type Celija, type Dokument, type Tab, type Tekst } from "./blocks";

const PRVA_STRANA = 44, OSTALE = 47, KRAJ = 3; // redova koji stanu na stranu; kraj = UKUPNO, razmak i rečenica
const c = (t: string, o: Partial<Celija> = {}): Celija => ({ t, por: "c", ...o });
const broj = (x: number): string => String(Math.round(x * 100) / 100).replace(".", ",");

const glava = (odjel: string, gj: string) => (stranica: readonly Tekst[] | null): Tab => tab([2700, 3600, 720, 720, 1080, 1080], [
  [{ logo: true }, c("Projekat za izvođenje", { b: true, pt: 14, serif: true }), { t: "", span: 2 }, c("Revizija:\n0", { serif: true }),
    { t: stranica ? stranica.map((s) => ({ ...s, t: s.t.replace(": ", ":\n") })) : "{{stranica}}", por: "c", serif: true }],
  [c(`ŠGP "UNSKO" ODJEL ${odjel} G.J. "${gj.replace(/ /g, "-")}"`, { span: 3, serif: true }), { t: "\u00a0\u00a0\u00a0\u00a0\u00a0Oznaka:", span: 3, pt: 12, serif: true }],
], { pt: 10, visine: [806, 402] });

function strane(n: number): number[] {
  const out: number[] = [];
  for (let ostalo = n; ostalo > 0 || !out.length;) {
    const stane = out.length ? OSTALE : PRVA_STRANA;
    // Zbir i prosjek ne ostaju sami na strani: ako ne stanu, s njima prelaze i zadnji redovi.
    const uzmi = ostalo <= stane - KRAJ ? ostalo : Math.min(stane, ostalo - 1);
    out.push(uzmi);
    ostalo -= uzmi;
  }
  return out;
}

export function vlakeDokument(odjel: string, gj: string, vlake: readonly Vlaka[]): Dokument {
  const prosjek = prosjekVlaka(vlake), SVE = "gdlr";
  const zaglavlje: Celija[] = [c("R/B", { b: true, i: true, pt: 9, dno: true, dvostruko: SVE }), c("BROJ VLAKE", { b: true, pt: 9, dvostruko: SVE }), c("DUŽINA\n( m )", { b: true, pt: 9, dvostruko: SVE })];
  const red = (v: Vlaka, i: number): Celija[] => {
    const okvir = { dvostruko: i === 0 ? "glr" : "lr" };
    return [c(`${i + 1}.`, okvir), c(v.broj, { ...okvir, serif: true }), c(v.duzina === null ? "" : broj(v.duzina), { ...okvir, serif: true })];
  };
  const zbir: Celija[] = [c("UKUPNO:", { b: true, span: 2, dvostruko: SVE }), c(broj(ukupnaDuzina(vlake)), { dvostruko: SVE })];
  const tabela = (od: number, doReda: number): Tab => tab([828, 1080, 1620],
    [...(od === 0 ? [zaglavlje] : []), ...vlake.slice(od, doReda).map((v, i) => red(v, od + i)), ...(doReda >= vlake.length ? [zbir] : [])],
    { pt: 12, visina: 286, visine: od === 0 ? [540] : undefined, uvlaka: (9900 - 3528) / 2, zbijeno: true });
  const naslov = par([tx("DUŽINA TRAKTORSKIH VLAKA", { b: true })], { por: "c", pt: 12 });
  const kraj: Blok[] = [par("", { pt: 10 }), par([tx(`Prosječna dužina vlaka iznosi: ${prosjek ?? "____"} metara.`, { b: true })], { por: "c", pt: 12 })];
  const broj1 = strane(vlake.length);
  let od = 0;
  return {
    zaglavlje: null, glava: glava(odjel, gj),
    strane: broj1.map((n, i) => {
      const t = tabela(od, od + n);
      od += n;
      return [...(i === 0 ? [naslov] : []), t, ...(i === broj1.length - 1 ? kraj : [])];
    }),
    // Word sam prelama tabelu preko strana, kao u uzorku.
    tok: [naslov, tabela(0, vlake.length), ...kraj],
  };
}
