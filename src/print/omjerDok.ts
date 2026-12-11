// Dokument "Kvalitetni omjer sortimenata" za odjel, po uzorku omjer.docx: omjer po grupama, formiranje prihoda, rekapitulacija troškova.
import { parseBroj } from "../parse";
import { SORTIMENTI, cijenaKljuc, type Kategorija } from "../calc/omjer";
import type { OdjelZbir } from "../calc/odjel";
import { GRUPE, type Cjenovnik, type Grupa } from "../types";
import { par, tab, tx, type Blok, type Celija, type Dokument, type Tab } from "./blocks";
import { km, pr, type Polja } from "./polja";

const NASLOV_GRUPE: Record<Grupa, string> = { cet: "ČETINARI", buk: "LIŠĆARI (BUKVA)", plem: "PLEMENITI LIŠĆARI", hrast: "LIŠĆARI (HRAST)" };
const KATEGORIJE: readonly Kategorija[] = ["Oblovina", "Ostalo tehničko", "Prostorno"];
const ZBIR_KATEGORIJE: Record<Kategorija, string> = { Oblovina: "UKUPNO OBLOVINE =", "Ostalo tehničko": "UKUPNO =", Prostorno: "UKUPNO PROSTORNO =" };
const SIRINE_OMJER = [550, 2700, 1300, 1000, 1800, 800, 1100] as const;
const prazne = (n: number): Celija[] => Array.from({ length: n }, () => ({ t: "" }));

function tabelaOmjera(g: Grupa, z: OdjelZbir): Tab {
  const dz = z.doznaka[g], o = z.omjer.grupe[GRUPE.indexOf(g)]!;
  const udio = (q: number): string => `${pr(dz > 0 ? (q / dz) * 100 : 0, 2)}%`;
  let rb = 0;
  const red = (naziv: string, q: number, ukupno: boolean): Celija[] => [
    { t: String(++rb), por: "c", b: ukupno }, { t: naziv, b: ukupno, por: ukupno ? "r" : "l" }, { t: km(q), por: "r", b: ukupno }, { t: udio(q), por: "r", b: ukupno }, ...prazne(3)];
  const redovi: Celija[][] = [];
  for (const kat of KATEGORIJE) {
    const lista = SORTIMENTI[g].filter((s) => s.kat === kat);
    lista.forEach((s) => redovi.push(red(s.naziv, z.unos[g][s.id] ?? 0, false)));
    redovi.push(red(ZBIR_KATEGORIJE[kat], lista.reduce((a, s) => a + (z.unos[g][s.id] ?? 0), 0), true));
  }
  redovi.push(red("Iskorištenje", o.iskoristenje, false), red("Otpadak", o.otpadak, false), red("UKUPNA DRVNA MASA =", dz, true));
  return tab(SIRINE_OMJER, [
    [{ t: `KVALITETNI OMJER SORTIMENATA: KRUPNO DRVO - ${NASLOV_GRUPE[g]}`, span: 7, por: "c", b: true }],
    [{ t: "RB", b: true, por: "c" }, { t: "ASORTIMAN", b: true, por: "c" }, { t: "KOLIČINA", b: true, por: "c" }, { t: "%", b: true, por: "c" },
      { t: "REALIZACIJA PRI SJEČI", b: true, por: "c" }, { t: "%", b: true, por: "c" }, { t: "RAZLIKA", b: true, por: "c" }],
    ...redovi,
  ], { pt: 10.5, visina: 290 });
}

// Redoslijed i nazivi sortimenata u tabeli prihoda, kao u uzorku.
const PRIHOD: Record<Grupa, readonly (readonly [string, string])[]> = {
  cet: [["F", "fl"], ["PT 1", "pt1"], ["PT 2", "pt2"], ["PT 3", "pt3"], ["ŠIP", "sip"], ["TT", "tt"], ["RD", "rd"], ["Škart", "std"], ["Celuloza u dugom", "dugo"], ["Cijepana celuloza", "cij"]],
  buk: [["FL", "fl"], ["PT 1", "pt1"], ["PT 2", "pt2"], ["PT 3", "pt3"], ["Lišćari u dugom", "dugo"], ["Cijepano drvo", "cij"], ["Gule", "gule"]],
  plem: [["FL", "fl"], ["PT 1", "pt1"], ["PT 2", "pt2"], ["PT 3", "pt3"], ["Lišćari u dugom", "dugo"], ["Cijepano drvo", "cij"], ["Gule", "gule"]],
  hrast: [["FL", "fl"], ["PT 1", "pt1"], ["PT 2", "pt2"], ["PT 3", "pt3"], ["Lišćari u dugom", "dugo"], ["Cijepano drvo", "cij"], ["Gule", "gule"]],
};

// Hrast se u omjeru prikazuje posebno samo ako ga ima u doznaci ili je za njega unesen sortiment.
export const imaHrasta = (z: OdjelZbir): boolean => z.doznaka.hrast > 0 || Object.values(z.unos.hrast).some((q) => q > 0);

export interface Prihod { readonly redovi: readonly Celija[][]; readonly ukupno: Record<Grupa, number> }
function prihodPoGrupama(z: OdjelZbir, cj: Cjenovnik): { cel: Record<Grupa, Celija[][]>; ukupno: Record<Grupa, number> } {
  const cel = { cet: [], buk: [], plem: [], hrast: [] } as Record<Grupa, Celija[][]>;
  const ukupno: Record<Grupa, number> = { cet: 0, buk: 0, plem: 0, hrast: 0 };
  for (const g of GRUPE) {
    if (g === "hrast" && !imaHrasta(z)) continue;
    for (const [naziv, id] of PRIHOD[g]) {
      const q = z.unos[g][id] ?? 0;
      if (g === "plem" && id === "pt3" && q === 0) continue; // uzorak za plemenite lišćare nema PT 3
      const c = cj[cijenaKljuc(g, id)]?.prodaja ?? 0, u = q * c;
      ukupno[g] += u;
      cel[g].push([{ t: naziv }, { t: km(c), por: "r" }, { t: km(q), por: "r" }, { t: km(u), por: "r" }]);
    }
  }
  return { cel, ukupno };
}

function tabelaPrihoda(z: OdjelZbir, cj: Cjenovnik): Tab {
  const { cel, ukupno } = prihodPoGrupama(z, cj);
  const n = (g: Grupa): number => cel[g].length;
  const zbirRed = (naslov: string, v: number): Celija[] => [{ t: naslov, span: 3, por: "r", b: true }, { t: km(v), por: "r", b: true }];
  const blok = (g: Grupa, prve: Celija[]): Celija[][] => [
    [...prve, ...cel[g][0]!], ...cel[g].slice(1), zbirRed(g === "cet" ? "UKUPNO ČETINARI =" : "UKUPNO LIŠĆARI =", ukupno[g])];
  const hrast = imaHrasta(z), lis = ukupno.buk + ukupno.plem + ukupno.hrast;
  const redovi: Celija[][] = [
    [{ t: "FORMIRANJE UKUPNOG PRIHODA", span: 6, por: "c", b: true }],
    [{ t: "VRSTA DRVETA", span: 2, redova: 2, por: "c", b: true }, { t: "VRSTA SORTIMENTA", redova: 2, por: "c", b: true },
      { t: "CIJENA", por: "c", b: true }, { t: "KOLIČINA", por: "c", b: true }, { t: "UKUPNO", por: "c", b: true }],
    [{ t: "KM/m³", por: "c", b: true }, { t: "m³", por: "c", b: true }, { t: "KM", por: "c", b: true }],
    [{ t: "1", span: 2, por: "c", b: true }, ...["2", "3", "4", "5"].map((t): Celija => ({ t, por: "c", b: true }))],
    ...blok("cet", [{ t: "ČETINARI", span: 2, redova: n("cet") + 1, okomito: true, por: "c", b: true }]),
    ...blok("buk", [{ t: "LIŠĆARI", redova: n("buk") + n("plem") + 2 + (hrast ? n("hrast") + 1 : 0), okomito: true, por: "c", b: true }, { t: "BUKVA", redova: n("buk") + 1, okomito: true, por: "c", b: true }]),
    ...blok("plem", [{ t: "PLEMENITI LIŠĆARI", redova: n("plem") + 1, okomito: true, por: "c", b: true }]),
    ...(hrast ? blok("hrast", [{ t: "HRAST", redova: n("hrast") + 1, okomito: true, por: "c", b: true }]) : []),
    [{ t: "", span: 6, bez: true }],
    [{ t: "UKUPNO LIŠĆARI =", span: 5, por: "c", b: true }, { t: km(lis), por: "r", b: true }],
    [{ t: "", span: 6, bez: true }],
    [{ t: "UKUPNO ČETINARI I LIŠĆARI =", span: 5, por: "c", b: true }, { t: km(lis + ukupno.cet), por: "r", b: true }],
  ];
  return tab([550, 550, 1800, 1000, 1200, 1500], redovi, { pt: 10.5, visina: 280 });
}

export const FAZE = ["Izrada projekata", "Rekonstr. trak. tlake", "Sječa i izrada", "Primicanje i privlačenje", "Izvoz animalom", "Dorada na stovarištu",
  "Lifranje", "Utovar", "Rekonstr. kam. puta", "Šumsko-uzgojni radovi", "Rukovođenje i nadzor", "Ostali radovi"] as const;

function tabelaTroskova(z: OdjelZbir, p: Polja): Tab {
  const panj = z.omjer.grupe.reduce((a, g) => a + g.naPanju, 0);
  const iznosi = [...FAZE.map((_, i) => parseBroj(p[`tr${i + 1}`] ?? "") ?? 0), panj * 0.05, panj * 0.04];
  const nazivi = [...FAZE, "Po članu 67. ZOŠ (5%)", "Po članu 67. ZOŠ (4%)"];
  const ukupno = iznosi.reduce((a, b) => a + b, 0);
  const rezija = parseBroj(p.rezija ?? "") ?? 0;
  const zbir = (naslov: string, v: number): Celija[] => [{ t: naslov, span: 4, por: "r", b: true }, { t: km(v), por: "r", b: true }, { t: "" }];
  return tab([500, 2600, 900, 1500, 1300, 1000], [
    [{ t: "REKAPITULACIJA TROŠKOVA", span: 6, por: "c", b: true }],
    [{ t: "R. BR.", redova: 2, okomito: true, por: "c", b: true }, { t: "FAZA RADA", redova: 2, por: "c", b: true }, { t: "BLD", por: "c", b: true },
      { t: "MATERIJALNI TROŠKOVI", por: "c", b: true }, { t: "UKUPNO", por: "c", b: true }, { t: "TREĆA LICA", redova: 2, por: "c", b: true }],
    [{ t: "KM", por: "c", b: true }, { t: "KM", por: "c", b: true }, { t: "KM", por: "c", b: true }],
    ["1", "2", "3", "4", "5", "6"].map((t): Celija => ({ t, por: "c", b: true })),
    ...nazivi.map((n, i): Celija[] => [{ t: String(i + 1), por: "c", b: true }, { t: n, b: true }, { t: "" }, { t: "" }, { t: km(iznosi[i]!), por: "r" }, { t: "" }]),
    zbir("UKUPNO =", ukupno),
    [{ t: "", span: 6, bez: true }],
    zbir("OSTALI REŽIJSKI TROŠKOVI =", rezija),
    [{ t: "", span: 6, bez: true }],
    zbir("UKUPNO =", ukupno + rezija),
  ], { pt: 10.5, visina: 280 });
}

export function omjerDokument(odjel: string, gj: string, z: OdjelZbir, cj: Cjenovnik, p: Polja): Dokument {
  const naslov: Blok[] = [par([tx('ŠPD "UNSKO-SANSKE ŠUME" d.o.o. BOSANSKA KRUPA', { b: true })], { pt: 9 }),
    par([tx(`ODJEL ${odjel} GJ "${gj.replace(/ /g, "-")}"`, { b: true })], { pt: 9, poslije: 200 })];
  return {
    zaglavlje: null,
    strane: [
      [...naslov, tabelaOmjera("cet", z), par("", { pt: 9 }), par("", { pt: 9 }), tabelaOmjera("buk", z)],
      [tabelaOmjera("plem", z), ...(imaHrasta(z) ? [par("", { pt: 9 }), par("", { pt: 9 }), tabelaOmjera("hrast", z)] : [])],
      [tabelaPrihoda(z, cj)],
      [tabelaTroskova(z, p)],
    ],
  };
}
