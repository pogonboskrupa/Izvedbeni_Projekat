import { KLASE, type Grupa, type Normala, type Odsjek, type OdsjekState, type PoVrstama, type Vals } from "../types";
import { jeCetinar, minus, plus, puta, sortirajVrste, uzmi, zbir, zbirRedova } from "./vals";

export interface Red {
  readonly vrsta: string;
  readonly a: Vals; readonly b: Vals; readonly c: Vals; readonly d: Vals;
  readonly nA: Vals; readonly nDoz: Vals; readonly nOst: Vals;
}
export interface Taksacija {
  readonly povrsina: number;
  readonly redovi: readonly Red[];
  readonly normale: PoVrstama | null; // m³ na površini odsjeka
  readonly normaleUkupno: Readonly<Record<string, number>> | null; // m³ po vrsti na površini odsjeka
  readonly dozvoljeni: Normala["intenzitet"];
  readonly upozorenja: readonly string[];
}

const EPS = 0.005;
const nenegativno = (v: readonly number[]): number[] => v.map((x) => Math.max(0, x));
const fmt = (x: number): string => x.toLocaleString("de-DE", { maximumFractionDigits: 2 });

export const kolona = (redovi: readonly Red[], key: Exclude<keyof Red, "vrsta">): number[] => zbirRedova(redovi.map((r) => r[key]));
export const poGrupi = (redovi: readonly Red[], cetinari: boolean): readonly Red[] => redovi.filter((r) => jeCetinar(r.vrsta) === cetinari);
export const intenzitet = (redovi: readonly Red[]): number | null => {
  const b = zbir(kolona(redovi, "b"));
  return b > 0 ? (zbir(kolona(redovi, "c")) / b) * 100 : null;
};

export const grupaVrste = (vrsta: string): Grupa =>
  jeCetinar(vrsta) ? "cet" : vrsta === "PLEMENITI LIŠĆARI" ? "plem" : vrsta === "HRAST KITNJAK" || vrsta === "HRAST LUŽNJAK" ? "hrast" : "buk";
export const doznakaPoGrupi = (redovi: readonly Red[]): Record<Grupa, number> =>
  redovi.reduce<Record<Grupa, number>>((s, r) => {
    const g = grupaVrste(r.vrsta);
    return { ...s, [g]: s[g] + zbir(r.c) };
  }, { cet: 0, buk: 0, plem: 0, hrast: 0 });

export function izracunaj(
  o: Odsjek, s: OdsjekState, prirast: PoVrstama | undefined, normala: Normala | undefined,
): Taksacija {
  const P = s.povrsina ?? o.povrsina;
  // Ručni unos je po ha, pa se množi površinom isto kao podaci iz elaborata.
  const src = s.izvor === "rucno" ? s.rucno : o;
  const imaZalihu = (v: string): boolean => zbir(uzmi(src.v, v)) > 0;
  const saPrirastom = Object.keys(prirast ?? {}).filter((v) => zbir(uzmi(prirast ?? {}, v)) > 0 && (s.prirastZaSve || imaZalihu(v)));
  const vrste = sortirajVrste([...Object.keys(src.v), ...Object.keys(src.n), ...saPrirastom, ...Object.keys(s.doznaka), ...Object.keys(s.stabla)]);

  const redovi = vrste.map((vrsta): Red => {
    const a = puta(uzmi(src.v, vrsta), P);
    const rast = saPrirastom.includes(vrsta) ? puta(uzmi(prirast ?? {}, vrsta), s.godine * P) : puta(a, 0);
    const b = plus(a, rast);
    const c = uzmi(s.doznaka, vrsta);
    const nA = puta(uzmi(src.n, vrsta), P);
    const nDoz = uzmi(s.stabla, vrsta);
    // Poslije sječe ne može biti manje od 0: višak doznake ostaje upisan, ali se prikazuje 0 (uz upozorenje niže).
    return { vrsta, a, b, c, d: nenegativno(minus(b, c)), nA, nDoz, nOst: nenegativno(minus(nA, nDoz)) };
  });

  const upozorenja: string[] = [];
  if (!prirast) upozorenja.push(`Nema podatka o prirastu za GJ ${o.gjBr}, GK ${o.gk}: stanje pred sječu je bez prirasta.`);
  for (const r of redovi) {
    if (zbir(r.c) > EPS && zbir(r.b) <= EPS) {
      upozorenja.push(`${r.vrsta}: doznačeno ${fmt(zbir(r.c))} m³, a nema je u stanju pred sječu (poslije sječe je 0).`);
      continue;
    }
    KLASE.forEach((klasa, i) => {
      const d = (r.b[i] ?? 0) - (r.c[i] ?? 0), n = (r.nA[i] ?? 0) - (r.nDoz[i] ?? 0);
      if (d < -EPS) upozorenja.push(`${r.vrsta}, klasa ${klasa}: doznaka je veća od stanja pred sječu za ${fmt(-d)} m³.`);
      if (n < -0.5) upozorenja.push(`${r.vrsta}, klasa ${klasa}: doznačeno ${fmt(-n)} stabala više nego što ih ima.`);
    });
  }
  const dozvoljeni = normala?.intenzitet ?? {};
  for (const [oznaka, cet] of [["Č", true], ["L", false]] as const) {
    const i = intenzitet(poGrupi(redovi, cet)), max = dozvoljeni[oznaka];
    if (i !== null && max !== undefined && i > max + EPS)
      upozorenja.push(`${cet ? "Četinari" : "Lišćari"}: intenzitet sječe ${fmt(i)} % prelazi dozvoljenih ${fmt(max)} %.`);
  }
  const poKlasama = Object.entries(normala?.vrste ?? {});
  const normale = poKlasama.length ? Object.fromEntries(poKlasama.map(([v, vals]) => [v, puta(vals, P)])) : null;
  const normaleUkupno = normala?.ukupno ? Object.fromEntries(Object.entries(normala.ukupno).map(([v, x]) => [v, x * P]))
    : normale && Object.fromEntries(Object.entries(normale).map(([v, vals]) => [v, zbir(vals)]));
  return { povrsina: P, redovi, normale, normaleUkupno, dozvoljeni, upozorenja };
}
