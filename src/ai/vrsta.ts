import type { Nalaz } from "./racunskeProvjere";

export type Vrsta = "naslovnica" | "rjesenje" | "odluka" | "prijava" | "zapisnik" | "tekstualni" | "omjer" | "vlake" | "kategorizacija" | "tabelarni" | "taksacija" | "nepoznato";
// Komplet dokumentacije odjela; naslovnica, rješenje i odluka su dio kompleta, ali se samo lagano provjeravaju.
export const LAGANI: readonly Vrsta[] = ["naslovnica", "rjesenje", "odluka"];
export const KOMPLET: readonly (readonly [Exclude<Vrsta, "nepoznato">, string])[] = [
  ["naslovnica", "Naslovnica"], ["rjesenje", "Rješenje"], ["odluka", "Odluka"], ["tekstualni", "Tekstualni dio"], ["taksacija", "Taksacioni podaci"], ["omjer", "Omjer sortimenata"], ["vlake", "Vlake"], ["kategorizacija", "Kategorizacija"], ["tabelarni", "Tabelarni prikaz elemenata"], ["prijava", "Prijava sječe"], ["zapisnik", "Zapisnik"],
];
export const nazivVrste = (v: Vrsta): string => KOMPLET.find(([id]) => id === v)?.[1] ?? "Nepoznat dokument";

const bez = (s: string): string => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/đ/g, "d");

// Prepoznavanje po nazivu fajla i početku teksta. Nazivi variraju („Omjer“, „Omjer sort.“, „Omjer sortimenata“,
// „taks.“, „Taksacioni podaci“…), zato se interpunkcija briše, a poredi se po korijenu riječi.
export function prepoznajVrstu(naziv: string, tekst: string): Vrsta {
  const ime = bez(naziv).replace(/\.(docx|xlsx)$/, "").replace(/[^a-z0-9]+/g, " "), glava = bez(tekst.slice(0, 1500)), sve = bez(tekst);
  if (/\bnaslovn/.test(ime)) return "naslovnica";
  if (/tabelarn/.test(ime) || /tabelarni prikaz elemenata/.test(glava)) return "tabelarni";
  if (/\bkateg/.test(ime) || /kategorizacija uslova rada/.test(glava)) return "kategorizacija";
  if (/\brjesen/.test(ime) || /^\s*rjesenje\b/.test(glava)) return "rjesenje";
  if (/\bodluk/.test(ime) || /^\s*(o\s?d\s?l\s?u\s?k\s?a)\b/.test(glava)) return "odluka";
  if (/\bvlak/.test(ime) || /^.{0,200}(spisak|popis|pregled)\s+(svih\s+)?(traktorskih\s+)?vlaka/s.test(glava)) return "vlake";
  if (/zapisnik/.test(ime) || /zapisnik o pregledu/.test(glava)) return "zapisnik";
  if (/prijav/.test(ime) || /prijava sjece/.test(glava)) return "prijava";
  if (/\bomjer|\bsortim|\bsort\b/.test(ime) || /kvalitetni omjer/.test(sve)) return "omjer";
  if (/\btaks|normale/.test(ime) || /taksacion/.test(glava)) return "taksacija";
  if (/tekstual/.test(ime) || /prisutnost divljaci|opis odjela|opis odsjeka/.test(sve)) return "tekstualni";
  if (tekst.trim().length < 1500 && /izvedbeni projekat|projekat za izvodjenje/.test(glava)) return "naslovnica";
  return "nepoznato";
}

// Lagani dokumenti (odluka, rješenje, naslovnica): provjerava se samo da se odnose na pravi odjel i da nema praznih polja.
export function provjeriOdluku(dok: string, tekst: string, odjel: string, gj: string, oznaka = "odluka"): Nalaz[] {
  const t = bez(tekst), out: Nalaz[] = [];
  const upoz = (poruka: string): void => { out.push({ ozb: "upozorenje", dok, poruka: `[${oznaka}] ${poruka}` }); };
  if (tekst.trim().length < 80) { upoz("Dokument je gotovo prazan ili se tekst ne može pročitati."); return out; }
  const odjelRe = new RegExp(`(?<![\\d/])${bez(odjel).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![\\d/])`);
  if (!odjelRe.test(t)) upoz(`Ne spominje se odjel ${odjel} iz aplikacije.`);
  const g = bez(gj).replace(/[^a-z0-9]+/g, " ").trim();
  if (g && !t.replace(/[^a-z0-9]+/g, " ").includes(g)) upoz(`Ne spominje se gospodarska jedinica „${gj}“.`);
  if (/_{3,}/.test(tekst)) upoz("Ostala su neispunjena polja (______).");
  if (!/\d{1,2}\.\s?\d{1,2}\.\s?\d{4}|\b(20\d\d)\b/.test(tekst)) upoz("Nije pronađen datum ni godina.");
  return out;
}
