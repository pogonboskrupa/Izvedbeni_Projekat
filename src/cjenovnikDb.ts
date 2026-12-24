// Objavljeni cjenovnik vrijedi za sve; fajl koji korisnik učita ostaje samo u njegovom pregledniku i ima prednost.
import type { CjenovnikFajl } from "./calc/cjenovnikFajl";

const KEY = "izvedbeni.cjenovnik";
function provjeri(json: string): CjenovnikFajl | null {
  const x = JSON.parse(json) as CjenovnikFajl | null;
  const ok = x && typeof x.naziv === "string" && typeof x.datum === "number" && Array.isArray(x.listovi)
    && x.listovi.every((l) => typeof l.naziv === "string" && Array.isArray(l.redovi) && l.redovi.every((r: unknown) => Array.isArray(r) && r.every((c) => typeof c === "string")));
  return ok ? x : null;
}
export function citajSpremljeni(): CjenovnikFajl | null { try { return provjeri(localStorage.getItem(KEY) ?? "null"); } catch { return null; } }

let objavljeni: CjenovnikFajl | null = null;
export async function ucitajObjavljeni(): Promise<CjenovnikFajl | null> {
  try {
    const r = await fetch("cjenovnik.json", { cache: "no-cache" });
    if (r.ok) objavljeni = provjeri(await r.text());
  } catch { /* bez objavljenog cjenovnika ostaju cijene iz elaborata */ }
  return objavljeni;
}
export const objavljeniCjenovnik = (): CjenovnikFajl | null => objavljeni;
export const aktivniCjenovnik = (): CjenovnikFajl | null => citajSpremljeni() ?? objavljeni;
export const spremiCjenovnik = (f: CjenovnikFajl): boolean => { try { localStorage.setItem(KEY, JSON.stringify(f)); return true; } catch { return false; } };
export const ukloniCjenovnik = (): void => { try { localStorage.removeItem(KEY); } catch { /* već uklonjen */ } };
