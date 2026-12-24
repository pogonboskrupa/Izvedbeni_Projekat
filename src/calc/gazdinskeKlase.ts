import { INTENZITETI, KLASE_ZALIHA, NAZIVI_GK, type GazdinskaKlasa } from "../data/gazdinskeKlase";
import type { Normala, PoVrstama } from "../types";

export const RAZREDI_DEBLJINE = ["5–10", "11–20", "21–30", "31–50", "51–80"] as const;
export const RAZREDI_STAROSTI = ["21–40 god.", "41–60 god.", "61–80 god.", "81–100 god.", "101–120 god."] as const;

export const klasaZaliha = (gk: number): GazdinskaKlasa | null => KLASE_ZALIHA.find((k) => k.gk === gk) ?? null;
export const nazivGk = (gk: number): string => NAZIVI_GK[gk] ?? "";

// Opis za rečenicu „… gazdinskoj klasi tj. …“; nazivi koji su u šifarniku skraćeni (…) nisu upotrebljivi u dokumentu.
export const opisGk = (gk: number): string => {
  const n = nazivGk(gk);
  return n === "" || n.endsWith("…") ? "" : n.charAt(0).toLowerCase() + n.slice(1);
};

// Normala u obliku koji koristi taksacija (7 debljinskih klasa aplikacije: prva 0–5 i zadnja >80 u ŠGO ne postoje).
// Klase starosti se ne mogu prevesti u debljinske, pa se za njih daje samo ukupna zaliha po vrsti.
export function normalaGk(gk: number): Normala | undefined {
  const k = klasaZaliha(gk), intenzitet = INTENZITETI[gk];
  if (!k) return intenzitet && { vrste: {}, intenzitet };
  const vrste: PoVrstama = k.razredi === "debljina" ? Object.fromEntries(Object.entries(k.vrste).map(([v, x]) => [v, [0, ...x, 0]])) : {};
  return { vrste, ukupno: k.ukupno, intenzitet: intenzitet ?? {} };
}
