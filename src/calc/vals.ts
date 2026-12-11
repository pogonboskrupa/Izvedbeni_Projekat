import { KLASE, type PoVrstama, type Vals } from "../types";

export const nule = (): number[] => KLASE.map(() => 0);
export const zbir = (v: Vals): number => v.reduce((s, x) => s + x, 0);
export const plus = (a: Vals, b: Vals): number[] => a.map((x, i) => x + (b[i] ?? 0));
export const minus = (a: Vals, b: Vals): number[] => a.map((x, i) => x - (b[i] ?? 0));
export const puta = (a: Vals, k: number): number[] => a.map((x) => x * k);
export const zbirRedova = (rows: readonly Vals[]): number[] => rows.reduce<number[]>((s, r) => plus(s, r), nule());
export const uzmi = (m: PoVrstama, key: string): Vals => m[key] ?? nule();

const CETINARI = new Set(["ARIŠ", "BIJELI BOR", "BOROVAC", "CRNI BOR", "DUGLAZIJA", "JELA", "SMRČA", "OSTALI ČETINARI"]);
export const jeCetinar = (vrsta: string): boolean => CETINARI.has(vrsta);

const REDOSLIJED = ["JELA", "SMRČA", "BIJELI BOR", "CRNI BOR", "ARIŠ", "DUGLAZIJA", "BOROVAC", "OSTALI ČETINARI",
  "BUKVA", "HRAST KITNJAK", "HRAST LUŽNJAK", "PITOMI KESTEN", "PLEMENITI LIŠĆARI", "OSTALI TVRDI LIŠĆARI", "OSTALI MEKI LIŠĆARI", "VOĆKARICE"];
export const SVE_VRSTE: readonly string[] = REDOSLIJED;
export const sortirajVrste = (vrste: Iterable<string>): string[] =>
  [...new Set(vrste)].sort((a, b) => REDOSLIJED.indexOf(a) - REDOSLIJED.indexOf(b));
