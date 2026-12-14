import type { Nalaz } from "./racunskeProvjere";
import type { Vrsta } from "./vrsta";

export interface Projekat { readonly odjel: string; readonly gj: string; readonly izvor: "dokumenti" | "aplikacija" }
export interface Zapis {
  readonly vrijeme: string; readonly iso: string; readonly projekat: Projekat;
  readonly nacin: "računske" | "AI" | "računske + AI"; readonly model: string;
  readonly fajlovi: readonly { naziv: string; vrsta: Vrsta }[];
  readonly greske: number; readonly upozorenja: number; readonly nalazi: readonly Nalaz[]; readonly ai: string;
}
export const MAX_ZAPISA = 25;

const glasaj = (m: Map<string, number>, k: string): void => { m.set(k, (m.get(k) ?? 0) + 1); };
const najcesci = (m: Map<string, number>): string | null => [...m.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;

// Projekat se prepoznaje iz sadržaja dokumenata (odjel i gospodarska jedinica koji se najčešće spominju);
// ako ih nema, uzima se odjel odabran u aplikaciji.
export function prepoznajProjekat(tekstovi: readonly string[], app: { odjel: string; gj: string }): Projekat {
  const odjeli = new Map<string, number>(), gjovi = new Map<string, number>();
  for (const t of tekstovi) {
    for (const m of t.matchAll(/\bodjel(?:u|a|om)?\s+(\d{1,3}(?:\s*\/\s*\d{1,2})?)\b/gi)) glasaj(odjeli, m[1]!.replace(/\s+/g, ""));
    for (const m of t.matchAll(/\b(\d{1,3}\/\d{1,2})\s*-\s*\d{2}\b/g)) glasaj(odjeli, m[1]!); // „44/1-00“ u tabelama
    for (const m of t.matchAll(/G\.?\s?J\.?\s*[“"„]([^”"“\n]{3,40})[”"“]/g)) glasaj(gjovi, m[1]!.trim().toUpperCase().replace(/\s+/g, "-"));
    for (const m of t.matchAll(/gospodarska jedinica:?\s*([A-ZČĆŠŽĐ][A-ZČĆŠŽĐ\- ]{2,40})/g)) glasaj(gjovi, m[1]!.trim().replace(/\s+/g, "-"));
  }
  const o = najcesci(odjeli), g = najcesci(gjovi);
  if (!o && !g) return { odjel: app.odjel, gj: app.gj, izvor: "aplikacija" };
  return { odjel: o ?? app.odjel, gj: g ?? app.gj, izvor: "dokumenti" };
}

export function citajZapise(raw: string): Zapis[] {
  try {
    const p = JSON.parse(raw || "[]") as unknown;
    if (!Array.isArray(p)) return [];
    return p.flatMap((x): Zapis[] => {
      const z = x as Partial<Zapis> & { fajlovi?: unknown; tekst?: string };
      if (z && typeof z.vrijeme === "string" && z.projekat && Array.isArray(z.fajlovi)) return [z as Zapis];
      // stariji zapis (prije v1.17): samo vrijeme, popis fajlova i AI tekst
      if (z && typeof z.vrijeme === "string" && typeof z.tekst === "string") return [{ vrijeme: z.vrijeme, iso: "", projekat: { odjel: "?", gj: "nepoznato", izvor: "aplikacija" }, nacin: "AI", model: "", fajlovi: String(z.fajlovi ?? "").split(", ").filter(Boolean).map((naziv) => ({ naziv, vrsta: "nepoznato" as Vrsta })), greske: 0, upozorenja: 0, nalazi: [], ai: z.tekst }];
      return [];
    });
  } catch { return []; }
}

export const dodajZapis = (raw: string, z: Zapis): string => JSON.stringify([z, ...citajZapise(raw)].slice(0, MAX_ZAPISA));
