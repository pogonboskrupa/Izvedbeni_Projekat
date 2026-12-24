// Sadržaj obrasca "Tabelarni pregled doznačene mase", po uzorku tak_a.rtf. Čiste funkcije, bez Worda.
import { klasaZaliha } from "../calc/gazdinskeKlase";
import type { Taksacija, Red } from "../calc/taksacija";
import { jeCetinar, nule, plus, zbir } from "../calc/vals";
import type { Odsjek, Vals } from "../types";

export interface PrintRow { readonly label: string; readonly cells: readonly string[]; readonly kind?: "suma" | "ukupno" }
export interface Sekcija { readonly naslov: string; readonly redovi: readonly PrintRow[] }
export interface Obrazac { readonly info: readonly (readonly [string, string])[]; readonly strane: readonly [readonly Sekcija[], readonly Sekcija[]] }

// Prema ŠGO klase s normalom po starosti imaju skupinaste sječe, ostale visoke šume skupinasto-preborne.
export const sistemZa = (gk: number): string => (klasaZaliha(gk)?.razredi === "starost" ? "Skupinaste sječe" : gk < 2000 ? "Skupinasto-preborni s.g." : "");

const broj = (x: number, dec: number, grupisanje = true): string => {
  const v = Math.abs(x) < 0.5 / 10 ** dec ? 0 : x;
  return v.toLocaleString("de-DE", { minimumFractionDigits: dec, maximumFractionDigits: dec, useGrouping: grupisanje });
};
// Obrazac počinje klasom 6–10, pa se eventualni 0–5 pribraja njoj da bi se zbirovi slagali.
const uKolone = (v: Vals): number[] => [(v[0] ?? 0) + (v[1] ?? 0), ...v.slice(2)];

const STALNE_CET = [["JELA", "JELA"], ["SMRČA", "SMRČA"]] as const;
const STALNE_LIS = [["BUKVA", "BUKVA"], ["PLEMENITI LIŠĆARI", "PLEM.LIŠĆ."], ["OSTALI TVRDI LIŠĆARI", "OST.TVRD.L"], ["OSTALI MEKI LIŠĆARI", "OST.MEK.L"]] as const;

// Stalni redovi obrasca uvijek se ispisuju; ostale vrste samo ako imaju vrijednosti.
function vrsteObrasca(redovi: readonly Red[], cet: boolean): readonly (readonly [string, string])[] {
  const stalne = cet ? STALNE_CET : STALNE_LIS;
  const ima = (r: Red): boolean => [r.a, r.b, r.c, r.nA, r.nDoz].some((v) => v.some((x) => x !== 0));
  const dodatne = redovi.filter((r) => jeCetinar(r.vrsta) === cet && ima(r) && !stalne.some(([k]) => k === r.vrsta));
  return [...stalne, ...dodatne.map((r) => [r.vrsta, r.vrsta] as const)];
}

type Mapa = ReadonlyMap<string, number[]>;
interface Format {
  readonly red: (vals: number[], praznoZaNulu: boolean) => string[];
}
const sekcija = (naslov: string, cet: readonly (readonly [string, string])[], lis: readonly (readonly [string, string])[],
  vals: (vrsta: string) => number[], f: Format, praznoUVrstama = false): Sekcija => {
  const grupa = (g: readonly (readonly [string, string])[]): number[] => g.reduce<number[]>((s, [k]) => plus(s, vals(k)), vals("").map(() => 0));
  const redovi = (g: readonly (readonly [string, string])[]): PrintRow[] => g.map(([k, label]) => ({ label, cells: f.red(vals(k), praznoUVrstama) }));
  return {
    naslov,
    redovi: [
      ...redovi(cet), { label: "SUMA ČET.", cells: f.red(grupa(cet), false), kind: "suma" },
      ...redovi(lis), { label: "SUMA LIŠĆ.", cells: f.red(grupa(lis), false), kind: "suma" },
      { label: "UKUPNO", cells: f.red(grupa([...cet, ...lis]), false), kind: "ukupno" },
    ],
  };
};

export function obrazac(o: Odsjek, t: Taksacija, sistem: string): Obrazac {
  const P = t.povrsina;
  const cet = vrsteObrasca(t.redovi, true), lis = vrsteObrasca(t.redovi, false);
  const mapa = (key: "a" | "b" | "c" | "d" | "nA" | "nDoz" | "nOst"): Mapa => new Map(t.redovi.map((r) => [r.vrsta, uKolone(r[key])]));
  const prazno = uKolone(nule());
  const iz = (m: Mapa) => (k: string): number[] => m.get(k) ?? prazno;

  const saHa = (dec: number, decHa: number, grupisanje = true): Format => ({
    red: (v, blank) => [
      ...v.map((x) => (blank && x === 0 ? "" : broj(x, dec, grupisanje))),
      broj(zbir(v), dec, grupisanje), broj(P > 0 ? zbir(v) / P : 0, decHa),
    ],
  });
  const drvna = (naslov: string, key: "a" | "b" | "d"): Sekcija => sekcija(naslov, cet, lis, iz(mapa(key)), saHa(2, 2));

  // Intenzitet: vektor nosi doznaku i stanje pred sječu spojene, da bi sume bile ponderisane.
  const c = mapa("c"), b = mapa("b");
  const par = (k: string): number[] => [...iz(c)(k), ...iz(b)(k)];
  const procenat = (d: number, s: number): string => `${broj(s > 0 ? (d / s) * 100 : 0, 1)}%`;
  const intenzitet: Format = {
    red: (v) => {
      const n = v.length / 2, doz = v.slice(0, n), st = v.slice(n);
      const ukupno = procenat(zbir(doz), zbir(st));
      return [...doz.map((x, i) => procenat(x, st[i]!)), ukupno, ukupno];
    },
  };

  // Normale: po klasama gdje ih ŠGO daje; za klase starosti samo ukupno i po ha. Vrste van stalnih redova dobijaju svoj red.
  const normale = new Map(Object.entries(t.normaleUkupno ?? {}).map(([k, uk]) => [k, [...uKolone(t.normale?.[k] ?? nule()), uk]]));
  const stalneN = [["BUKVA", "BUKVA"], ["PLEMENITI LIŠĆARI", "PL.LIŠĆ."], ["OSTALI LIŠĆARI", "OST.T.LIŠĆ."]] as const;
  const dodatneN = (cet: boolean, stalne: readonly (readonly [string, string])[]): (readonly [string, string])[] =>
    [...normale.keys()].filter((k) => jeCetinar(k) === cet && !stalne.some(([x]) => x === k)).map((k) => [k, k] as const);
  const nCet = [...STALNE_CET, ...dodatneN(true, STALNE_CET)], nLis = [...stalneN, ...dodatneN(false, stalneN)];
  const praznoN = [...prazno, 0];
  const formatN: Format = { red: (v) => {
    const uk = v[v.length - 1]!;
    return [...v.slice(0, -1).map((x) => (t.normale ? broj(x, 2) : "")), broj(uk, 2), broj(P > 0 ? uk / P : 0, 2)];
  } };
  const normalna = sekcija("e) NORMALNA ZALIHA U SREDINI TURNUSA (KRUPNO DRVO)", nCet, nLis, (k) => normale.get(k) ?? praznoN,
    t.normaleUkupno ? formatN : { red: () => Array<string>(8).fill("") });

  return {
    info: [
      ["ŠUMSKO-GOSPODARSKO PODRUČJE", "Unsko"], ["GOSPODARSKA JEDINICA", o.gj.replace(/ /g, "-")], ["ODJEL", o.odjel],
      ["ODSJEK", String(o.odsjek)], ["POVRŠINA", broj(P, 1)], ["GAZDINSKA KLASA", String(o.gk)], ["SISTEM GOSPODARENJA", sistem],
    ],
    strane: [
      [
        drvna("a) DRVNA MASA U DOBA UREĐIVANJA", "a"), drvna("b) DRVNA MASA PRED SJEČU", "b"),
        sekcija("c) DOZNAČENA DRVNA MASA", cet, lis, iz(c), saHa(2, 2, false), true),
        drvna("d) DRVNA MASA POSLIJE SJEČE", "d"),
      ],
      [
        sekcija("d) INTENZITET ZAHVATA", cet, lis, par, intenzitet), normalna,
        sekcija("a) BROJ STABALA U DOBA UREĐIVANJA", cet, lis, iz(mapa("nA")), saHa(2, 2)),
        sekcija("b) DOZNAČENI BROJ STABALA", cet, lis, iz(mapa("nDoz")), saHa(0, 0), true),
        sekcija("c) OSTAJE POSLIJE SJEČE", cet, lis, iz(mapa("nOst")), saHa(0, 0)),
      ],
    ],
  };
}
