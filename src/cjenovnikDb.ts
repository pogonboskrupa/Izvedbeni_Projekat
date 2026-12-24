// Učitani cjenovnik ostaje samo u ovom pregledniku: cijene se ne objavljuju uz aplikaciju.
import type { CjenovnikFajl } from "./calc/cjenovnikFajl";

const KEY = "izvedbeni.cjenovnik";
export function citajSpremljeni(): CjenovnikFajl | null {
  try {
    const x = JSON.parse(localStorage.getItem(KEY) ?? "null") as CjenovnikFajl | null;
    const ok = x && typeof x.naziv === "string" && typeof x.datum === "number" && Array.isArray(x.listovi)
      && x.listovi.every((l) => typeof l.naziv === "string" && Array.isArray(l.redovi) && l.redovi.every((r: unknown) => Array.isArray(r) && r.every((c) => typeof c === "string")));
    return ok ? x : null;
  } catch { return null; }
}
export const spremiCjenovnik = (f: CjenovnikFajl): boolean => { try { localStorage.setItem(KEY, JSON.stringify(f)); return true; } catch { return false; } };
export const ukloniCjenovnik = (): void => { try { localStorage.removeItem(KEY); } catch { /* već uklonjen */ } };
