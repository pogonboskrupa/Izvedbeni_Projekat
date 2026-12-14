import type { Nalaz } from "./racunskeProvjere";

export type Vrsta = "odluka" | "prijava" | "zapisnik" | "tekstualni" | "omjer" | "taksacija" | "nepoznato";
// Komplet dokumentacije odjela; odluka je dio kompleta, ali se skoro ne provjerava.
export const KOMPLET: readonly (readonly [Exclude<Vrsta, "nepoznato">, string])[] = [
  ["odluka", "Odluka"], ["tekstualni", "Tekstualni dio"], ["taksacija", "Taksacioni podaci"], ["omjer", "Omjer sortimenata"], ["prijava", "Prijava sječe"], ["zapisnik", "Zapisnik"],
];
export const nazivVrste = (v: Vrsta): string => KOMPLET.find(([id]) => id === v)?.[1] ?? "Nepoznat dokument";

const bez = (s: string): string => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/đ/g, "d");

// Prepoznavanje po nazivu fajla i početku teksta (naslov); dovoljno za razvrstavanje, ne za provjeru.
export function prepoznajVrstu(naziv: string, tekst: string): Vrsta {
  const ime = bez(naziv), glava = bez(tekst.slice(0, 1500)), sve = bez(tekst);
  if (/odluk/.test(ime) || /^\s*(o\s?d\s?l\s?u\s?k\s?a)\b/.test(glava)) return "odluka";
  if (/zapisnik/.test(ime) || /zapisnik o pregledu/.test(glava)) return "zapisnik";
  if (/prijava/.test(ime) || /prijava sjece/.test(glava)) return "prijava";
  if (/omjer|sortiment/.test(ime) || /kvalitetni omjer/.test(sve)) return "omjer";
  if (/taksac|normale/.test(ime) || /taksacion/.test(glava)) return "taksacija";
  if (/tekstual/.test(ime) || /prisutnost divljaci|opis odjela|opis odsjeka/.test(sve)) return "tekstualni";
  return "nepoznato";
}

// Odluka se ne računa: provjerava se samo da se odnosi na pravi odjel i da nije ostala prazna polja.
export function provjeriOdluku(dok: string, tekst: string, odjel: string, gj: string): Nalaz[] {
  const t = bez(tekst), out: Nalaz[] = [];
  const upoz = (poruka: string): void => { out.push({ ozb: "upozorenje", dok, poruka: `[odluka] ${poruka}` }); };
  if (tekst.trim().length < 80) { upoz("Odluka je gotovo prazna ili se tekst ne može pročitati."); return out; }
  const odjelRe = new RegExp(`(?<![\\d/])${bez(odjel).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![\\d/])`);
  if (!odjelRe.test(t)) upoz(`Ne spominje se odjel ${odjel} iz aplikacije.`);
  const g = bez(gj).replace(/[^a-z0-9]+/g, " ").trim();
  if (g && !t.replace(/[^a-z0-9]+/g, " ").includes(g)) upoz(`Ne spominje se gospodarska jedinica „${gj}“.`);
  if (/_{3,}/.test(tekst)) upoz("Ostala su neispunjena polja (______).");
  if (!/\d{1,2}\.\s?\d{1,2}\.\s?\d{4}|\b(20\d\d)\b/.test(tekst)) upoz("Nije pronađen datum ni godina.");
  return out;
}
