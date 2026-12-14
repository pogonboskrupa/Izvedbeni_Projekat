// „Tabelarni prikaz elemenata“ (izvoz i iznos) i zapisnik se porede s kategorizacijom uslova rada.
import { broj } from "./omjerUsporedba";
import { granice, kategorije, kategorijaZa, ocekivaniBodovi, rimska, type Vrsta } from "./kategorizacija";
import type { Nalaz } from "./racunskeProvjere";

const bez = (s: string): string => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/đ/g, "d");
const f = (x: number): string => x.toLocaleString("de-DE", { maximumFractionDigits: 2 });
const RIM = ["I", "II", "III", "IV", "V"];
const GRANICE_VOZILO = [180, 230, 280, 330, Infinity];
export interface Dok { readonly dok: string; readonly tekst: string }

interface Dio { vrsta: "izvoz" | "iznos"; elementi: { element: string; vrijednost: string; bodovi: number }[]; ukupno: number | null; kategorija: string | null }
export function citajTabelarni(tekst: string): Dio[] {
  const dijelovi: Dio[] = []; let d: Dio | null = null;
  for (const l of tekst.split("\n")) {
    const k = bez(l);
    if (/^\s*(\|\s*)?(izvoz|iznos) drvnih sortimenata/.test(k)) { d = { vrsta: /izvoz/.test(k) ? "izvoz" : "iznos", elementi: [], ukupno: null, kategorija: null }; dijelovi.push(d); continue; }
    if (!d) continue;
    const c = l.split(/\t| \|(?= |$)/).map((x) => x.trim()).filter((x) => x !== "");
    if (/^ukupno/.test(bez(c[0] ?? ""))) { d.ukupno = broj(c[c.length - 1] ?? ""); continue; }
    if (/^kategori/.test(bez(c[0] ?? ""))) { d.kategorija = c[c.length - 1] ?? null; continue; }
    const i = c.findIndex((x, j) => j > 0 && broj(x) === null && !/^[<>]/.test(x) && /[a-z]/i.test(x) && !/^(rd|elementi|stvarni|bodovi)/i.test(bez(x)));
    if (i < 0 || broj(c[0]!) === null) continue;
    const v = c.slice(i + 1, -1).find((x) => !/^[<>]/.test(x));
    const bod = broj(c[c.length - 1] ?? "");
    if (v !== undefined && bod !== null) d.elementi.push({ element: c[i]!, vrijednost: v, bodovi: bod });
  }
  return dijelovi;
}

export function provjeriTabelarni(dok: string, tekst: string, kat: readonly Dok[]): Nalaz[] {
  const out: Nalaz[] = [], nal = (ozb: Nalaz["ozb"], p: string): void => { out.push({ ozb, dok, poruka: `[tabelarni prikaz] ${p}` }); };
  const dijelovi = citajTabelarni(tekst);
  if (!dijelovi.length) { nal("upozorenje", "Nisu pronađene tabele „Izvoz drvnih sortimenata“ i „Iznos drvnih sortimenata“."); return out; }
  const izKat = kat.flatMap((k) => kategorije(k.tekst));
  for (const d of dijelovi) {
    const ime = d.vrsta === "izvoz" ? "Izvoz" : "Iznos";
    const zbir = d.elementi.reduce((a, x) => a + x.bodovi, 0);
    for (const x of d.elementi) {
      const oc = ocekivaniBodovi(d.vrsta as Vrsta, x.element, x.vrijednost);
      if (oc !== null && !Number.isNaN(oc) && Math.abs(oc - x.bodovi) > (/distanc/i.test(x.element) ? 1.01 : 0.001)) nal("greška", `${ime}: „${x.element}“ (${x.vrijednost}) po tabeli bodovanja daje ${f(Math.round(oc))} bodova, a piše ${f(x.bodovi)}.`);
    }
    if (d.ukupno !== null && Math.abs(d.ukupno - zbir) > 0.5) nal("greška", `${ime}: ukupno piše ${f(d.ukupno)} bodova, a zbir elemenata je ${f(zbir)}.`);
    const pis = d.kategorija ? rimska(d.kategorija) : 0, oc = kategorijaZa(zbir, GRANICE_VOZILO);
    if (pis && pis !== oc) nal("greška", `${ime}: za ${f(zbir)} bodova kategorija je ${RIM[oc - 1]}, a piše „${d.kategorija}“.`);
    const k = izKat.find((x) => x.vrsta === d.vrsta);
    if (k) {
      if (d.ukupno !== null && Math.abs(k.ukupno - d.ukupno) > 0.5) nal("greška", `${ime}: u tabelarnom prikazu je ${f(d.ukupno)} bodova, a u kategorizaciji (${k.naziv}) ${f(k.ukupno)}.`);
      if (pis && pis !== k.kategorija) nal("greška", `${ime}: u tabelarnom prikazu je kategorija ${RIM[pis - 1]}, a u kategorizaciji ${RIM[k.kategorija - 1]}.`);
    } else if (kat.length) nal("upozorenje", `${ime}: u priloženoj kategorizaciji nije pronađen list za ${d.vrsta === "izvoz" ? "izvoz traktorom" : "iznos samaricom"}.`);
  }
  return out;
}

const kategorijeUDijelu = (t: string): number[] => [...t.matchAll(/\b(I{1,3}|IV|V)\s*\(\s*(?:prva|druga|treća|treca|četvrta|cetvrta|peta)/gi)].map((m) => rimska(m[1]!));
// Zapisnik: tačka 5 (sječa) i tačka 6 (izvoz i iznos) moraju sadržavati kategorije iz kategorizacije.
export function provjeriZapisnikKategorije(dok: string, tekst: string, kat: readonly Dok[]): Nalaz[] {
  const out: Nalaz[] = [];
  const d5 = /5\.\s*Uslovi rada\s*[–-]\s*I faza[\s\S]*?(?=\n\s*6\.\s*Uslovi)/i.exec(tekst)?.[0] ?? "";
  const d6 = /6\.\s*Uslovi rada za II fazu[\s\S]*?(?=\n\s*7\.\s*Tehnolo)/i.exec(tekst)?.[0] ?? "";
  const sve = kat.flatMap((k) => kategorije(k.tekst));
  const naz = (a: number[]): string => (a.length ? [...new Set(a)].sort().map((x) => RIM[x - 1]).join(", ") : "nijedna");
  const poredi = (opis: string, dio: string, ocekivano: number[]): void => {
    if (!dio || !ocekivano.length) return;
    const ima = kategorijeUDijelu(dio);
    const nema = [...new Set(ocekivano)].filter((x) => !ima.includes(x));
    if (nema.length) out.push({ ozb: "upozorenje", dok, poruka: `[zapisnik/kategorizacija] ${opis}: kategorizacija daje ${naz(ocekivano)}, a u zapisniku su navedene: ${naz(ima)}.` });
  };
  poredi("Uslovi rada I faza (sječa)", d5, sve.filter((x) => x.vrsta === "sjeca").map((x) => x.kategorija));
  poredi("Uslovi rada II faza (izvoz, iznos)", d6, sve.filter((x) => x.vrsta === "izvoz" || x.vrsta === "iznos" || x.vrsta === "animal").map((x) => x.kategorija));
  return out;
}
