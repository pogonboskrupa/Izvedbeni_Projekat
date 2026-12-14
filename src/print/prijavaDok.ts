// Prijava sječe po uzorku Prijava_sječe.docx: podaci o odjelu, tabela po odsjecima, mjere i potpisi.
import { zbir } from "../calc/vals";
import { kolona, poGrupi, type Taksacija } from "../calc/taksacija";
import type { Odsjek } from "../types";
import { linija, par, prazanPar, tab, tx, SIRINA_TEKSTA, type Celija, type Dokument, type Tab, type Tekst } from "./blocks";
import { pr, type Polja } from "./polja";

export interface PrijavaStavka { readonly o: Odsjek; readonly t: Taksacija }

const SIRINE_RAW = [738, 683, 750, 926, 926, 926, 906, 896, 906, 638, 664, 637, 664];
const FAKTOR = (SIRINA_TEKSTA + 200) / SIRINE_RAW.reduce((a, b) => a + b, 0);
const SIRINE = SIRINE_RAW.map((w) => Math.round(w * FAKTOR));

const grupe = (t: Taksacija, key: "b" | "c"): [number, number] =>
  [zbir(kolona(poGrupi(t.redovi, true), key)), zbir(kolona(poGrupi(t.redovi, false), key))];
const postotak = (c: number, b: number): string => (b > 0 && c > 0 ? `${pr((c / b) * 100, 1)}%` : "");

function red(s: PrijavaStavka): Celija[] {
  const [bC, bL] = grupe(s.t, "b"), [cC, cL] = grupe(s.t, "c");
  const dozv = (x: number | undefined): string => (x === undefined ? "" : `${pr(x, 1)}%`);
  const polja = [`${s.o.odjel}-${String(s.o.odsjek).padStart(2, "0")}`, pr(s.t.povrsina, 1), String(s.o.gk),
    pr(bC, 2, false), pr(bL, 2, false), pr(bC + bL, 2, false), pr(cC, 2, false), pr(cL, 2, false), pr(cC + cL, 2, false),
    dozv(s.t.dozvoljeni.Č), dozv(s.t.dozvoljeni.L), postotak(cC, bC), postotak(cL, bL)];
  return polja.map((t) => ({ t, por: "c" as const }));
}

function tabela(stavke: readonly PrijavaStavka[]): Tab {
  const z = (t: string, o: Partial<Celija> = {}): Celija => ({ t, por: "c", ...o });
  const prazan = (): Celija[] => SIRINE.map(() => ({ t: "" }));
  return tab(SIRINE, [
    [z("Odjel Ods.", { b: true, redova: 2 }), z("Povr. ha", { b: true, redova: 2 }), z("Gazd. klasa", { b: true, redova: 2 }),
      z("Drvna masa pred sječu", { b: true, span: 3 }), z("Drvna masa doznake", { b: true, span: 3 }),
      z("Intenzitet po ŠGO %", { b: true, span: 2 }), z("Ostvareni %", { b: true, span: 2 })],
    [...["Četinari", "Lišćari", "Ukupno", "Četinari", "Lišćari", "Ukupno", "Čet.", "Liš.", "Čet.", "Liš."].map((t) => z(t, { b: true }))],
    Array.from({ length: 13 }, (_, i) => z(`${i + 1}.`, { b: true })),
    ...stavke.map(red), ...Array.from({ length: Math.max(1, 5 - stavke.length) }, prazan), // uzorak: ukupno 5 redova
  ], { pt: 8.5, visina: 360 });
}

const podvuci = (naziv: string, izabrano: boolean): Tekst => tx(naziv, { u: izabrano });

export function prijavaDokument(odsjek: Odsjek, stavke: readonly PrijavaStavka[], p: Polja): Dokument {
  const sanitarna = p.vrsta === "Sanitarna";
  const obrazlozenje = (p.obrazlozenje ?? "").trim();
  const potpis = tab([5000, 4900], [
    [{ t: "Doznaku izvršili:", bez: true }, { t: [tx("Projekat izradio: "), tx(p.projektant ?? "")], bez: true }],
    [{ t: linija(p.doznacio1 ?? "", 28), bez: true }, { t: linija("", 24), bez: true, por: "c" }],
    [{ t: linija(p.doznacio2 ?? "", 28), bez: true }, { t: "", bez: true }],
  ], { bezOkvira: true, visina: 300 });
  const mjesto = tab([5000, 4900], [
    [{ t: `Mjesto: ${p.mjesto || "Bosanska Krupa"}`, bez: true }, { t: [tx("D I R E K T O R:")], por: "c", bez: true }],
    [{ t: "", bez: true }, { t: linija("", 24), por: "c", bez: true }],
    [{ t: `Datum: ${p.datum ?? ""}`, bez: true }, { t: p.direktor ?? "", por: "c", bez: true }],
  ], { bezOkvira: true, visina: 300 });
  return {
    zaglavlje: "Prijava sječe",
    strane: [[
      par([tx('KANTON: "UNSKO-SANSKI"', { b: true })]),
      par([tx('Šumsko-privredno društvo: "UNSKO-SANSKE ŠUME" d.o.o.', { b: true })]),
      par([tx("Sjedište: Bosanska Krupa", { b: true })]),
      prazanPar(), par([tx("PRIJAVA SJEČE", { b: true })], { por: "c", pt: 14 }), prazanPar(),
      par("Šumsko-gospodarsko područje:   UNSKO"),
      par(`Gospodarska jedinica: ${odsjek.gj.replace(/ /g, "-")}`),
      prazanPar(),
      par(`Planirani rok za sječu: ${p.rok ? p.rok : "________________"}`),
      prazanPar(),
      par([tx("Vrsta sječe:   "), podvuci("Redovna", !sanitarna), tx("      "), podvuci("Sanitarna", sanitarna), tx("      (podvući)")]),
      par(`Obrazloženje za sanitarnu sječu: ${sanitarna && obrazlozenje ? obrazlozenje : "_".repeat(45)}`),
      ...(sanitarna && obrazlozenje ? [] : [par("_".repeat(76))]),
      prazanPar(),
      par([tx("m"), tx("3", { sup: true }), tx(" krupno drvo preko 7 cm")], { por: "r", pt: 8 }),
      tabela(stavke),
      prazanPar(),
      par(`Način obnove šuma. ${p.obnova ?? ""}`, { por: "j" }), prazanPar(),
      par(`Šumsko-uzgojne i zaštitne mjere poslije sječe. ${p.mjere ?? ""}`, { por: "j" }), prazanPar(),
      par(`Način izvlačenja šumskih drvnih sortimenata: ${p.izvlacenje ?? ""}`, { por: "j" }), prazanPar(),
      par("_".repeat(76)), potpis,
      prazanPar(), par("Prilog: Projekat za izvođenje"), prazanPar(), mjesto,
    ]],
  };
}
