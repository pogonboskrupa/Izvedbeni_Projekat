// Objavljeni cjenovnici (jedan po godini) vrijede za sve; fajl koji korisnik učita ostaje u njegovom pregledniku i ima prednost za svoju godinu.
import type { CjenovnikFajl } from "./calc/cjenovnikFajl";

const KEY = "izvedbeni.cjenovnik";
function provjeri(x: unknown): CjenovnikFajl | null {
  const f = x as CjenovnikFajl | null;
  const ok = f && typeof f.naziv === "string" && typeof f.datum === "number" && Array.isArray(f.listovi)
    && f.listovi.every((l) => typeof l.naziv === "string" && Array.isArray(l.redovi) && l.redovi.every((r: unknown) => Array.isArray(r) && r.every((c) => typeof c === "string")));
  return ok ? f : null;
}
export function citajSpremljeni(): CjenovnikFajl | null { try { return provjeri(JSON.parse(localStorage.getItem(KEY) ?? "null")); } catch { return null; } }
export const spremiCjenovnik = (f: CjenovnikFajl): boolean => { try { localStorage.setItem(KEY, JSON.stringify(f)); return true; } catch { return false; } };
export const ukloniCjenovnik = (): void => { try { localStorage.removeItem(KEY); } catch { /* već uklonjen */ } };

// Excel nema godinu u sadržaju, pa se uzima iz imena fajla, a bez nje godina učitavanja.
export const godinaFajla = (f: CjenovnikFajl): string => String(f.godina ?? /(?<!\d)20\d\d(?!\d)/.exec(f.naziv)?.[0] ?? new Date(f.datum).getFullYear());

let objavljeni: ReadonlyMap<string, CjenovnikFajl> = new Map();
export async function ucitajObjavljene(): Promise<void> {
  try {
    const r = await fetch("cjenovnici.json", { cache: "no-cache" });
    const x: unknown = r.ok ? await r.json() : [];
    if (Array.isArray(x)) objavljeni = new Map(x.map(provjeri).filter((f) => f !== null).map((f) => [godinaFajla(f), f]));
  } catch { /* bez objavljenog cjenovnika ostaju cijene iz elaborata */ }
}
export const objavljeniCjenovnik = (godina: string): CjenovnikFajl | null => objavljeni.get(godina) ?? null;
export function cjenovnikZa(godina: string): CjenovnikFajl | null {
  const v = citajSpremljeni();
  return v && godinaFajla(v) === godina ? v : objavljeniCjenovnik(godina);
}
export function godineCjenovnika(): string[] {
  const v = citajSpremljeni();
  return [...new Set([...objavljeni.keys(), ...(v ? [godinaFajla(v)] : [])])].sort();
}
// „prva“ vrijedi za projekte rađene prije nego što se godina pamtila, zato se gledaju samo objavljeni.
export const rasponGodina = (): { prva: string; zadnja: string } => ({ prva: [...objavljeni.keys()].sort()[0] ?? "", zadnja: godineCjenovnika().at(-1) ?? "" });
