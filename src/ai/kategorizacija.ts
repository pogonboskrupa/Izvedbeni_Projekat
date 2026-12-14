// Kategorizacija uslova rada (sječa, izvoz traktorom, iznos samaricom, izvoz animalom): bodovi po elementima,
// zbir bodova i kategorija (I–V). Provjerava se da li su bodovi i kategorija u fajlu u skladu s tabelama bodovanja.
import { broj } from "./omjerUsporedba";
import type { Nalaz } from "./racunskeProvjere";

const bez = (s: string): string => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/đ/g, "d");
const f = (x: number): string => x.toLocaleString("de-DE", { maximumFractionDigits: 2 });

export type Vrsta = "sjeca" | "izvoz" | "iznos" | "animal" | "zicara" | "nepoznato";
const RIM = ["I", "II", "III", "IV", "V"] as const;
export const rimska = (s: string): number => RIM.indexOf(/^\s*(I{1,3}|IV|V)\b/i.exec(s.replace(/\(.*/, ""))?.[1]?.toUpperCase() as (typeof RIM)[number]) + 1;

// Tabele bodovanja: [gornja granica uključivo, bodovi]; zadnja granica je Infinity.
const T = (...p: [number, number][]): [number, number][] => p;
const SKALE = {
  sjeca: {
    nagib: T([15, 5], [30, 15], [45, 25], [60, 35], [75, 55], [100, 75]),
    kamenitost: T([15, 5], [25, 10], [50, 20], [75, 35], [Infinity, 55]),
    doznaka: T([20, 100], [40, 80], [60, 60], [80, 40], [100, 20], [Infinity, 10]),
    stablo: T([0.3, 100], [0.6, 80], [1.2, 60], [1.8, 40], [2.5, 20], [Infinity, 10]),
    cetinari: T([30, 0], [40, 40], [50, 30], [60, 20], [65, 15], [70, 10], [Infinity, 5]),
    liscari: T([15, 0], [25, 40], [35, 30], [45, 20], [50, 15], [55, 10], [Infinity, 5]),
  },
  vozilo: {
    nagib: T([10, 10], [20, 30], [30, 40], [Infinity, 50]),
    kamenitost: T([15, 10], [25, 20], [50, 30], [75, 40], [Infinity, 50]),
    kamenitostAnimal: T([15, 5], [25, 10], [50, 20], [75, 35], [Infinity, 50]),
    komad: T([0.5, 25], [1, 20], [1.5, 15], [2, 10], [2.5, 5], [Infinity, 0]),
    trupci: T([20, 50], [30, 40], [40, 30], [50, 20], [60, 10], [Infinity, 0]),
    ogrjev: T([20, 50], [30, 40], [40, 30], [50, 20], [60, 10], [Infinity, 0]),
  },
};
const DISTANCA: [number, number][] = [[100, 105], [200, 115], [300, 137], [400, 152], [500, 170], [600, 185], [700, 202], [800, 217], [900, 232], [1000, 250]];
const PODLOGA: Record<string, number> = { "suha do vlazna": 5, mokra: 20, "zamrznuta snjezna": 15, "zamrznuta-snjezna": 15, movarna: 25, mocvarna: 25 };
const SMJER: [RegExp, number][] = [[/100\s*%?\s*(u\s*)?pad/, 0], [/80\s*[-/]?\s*20|80\s*%\s*pad/, 10], [/60\s*[-/]?\s*40|60\s*%\s*pad/, 20], [/40\s*[-/]?\s*60|40\s*%\s*pad/, 30], [/20\s*[-/]?\s*80|20\s*%\s*pad/, 40], [/100\s*%?\s*uspon/, 50]];
const PODMLADAK: Record<number, number> = { 1: 0, 2: 5, 3: 10, 4: 15, 5: 20, 6: 25 };

const trazi = (skala: [number, number][], x: number): number => skala.find(([g]) => x <= g)![1];
function distanca(m: number): number {
  if (m >= 1000) return 250;
  if (m < 100) return NaN;
  const i = DISTANCA.findIndex(([d]) => d > m) - 1, [d0, b0] = DISTANCA[i]!, [d1, b1] = DISTANCA[i + 1]!;
  return b0 + ((m - d0) / (d1 - d0)) * (b1 - b0); // među stupnjevima se bodovi interpoliraju
}
const postotak = (x: number): number => (x <= 1 ? x * 100 : x);

// Očekivani bodovi za element; null kad se element ne poznaje (tada se provjerava samo zbir).
export function ocekivaniBodovi(vrsta: Vrsta, element: string, vrijednost: string, vrijednost2?: string): number | null {
  const e = bez(element), n = broj(vrijednost), t = bez(vrijednost);
  const s = vrsta === "sjeca" ? SKALE.sjeca : SKALE.vozilo;
  if (/distanc/.test(e)) return n === null ? null : distanca(n);
  if (/nagib/.test(e)) return n === null ? null : trazi(s.nagib, postotak(n));
  if (/kamenit/.test(e)) return n === null ? null : trazi(vrsta === "animal" ? SKALE.vozilo.kamenitostAnimal : s.kamenitost, postotak(n));
  if (/podmlad|podmalt/.test(e)) return n === null ? null : (PODMLADAK[n] ?? null);
  if (/gustina doznake/.test(e)) return n === null ? null : trazi(SKALE.sjeca.doznaka, n);
  if (/zapremina/.test(e)) return n === null ? null : trazi(SKALE.sjeca.stablo, n);
  if (/ucesce trupaca/.test(e)) { const a = n === null ? null : trazi(SKALE.sjeca.cetinari, postotak(n)), b = broj(vrijednost2 ?? ""); return a === null ? null : a + (b === null ? 0 : trazi(SKALE.sjeca.liscari, postotak(b))); }
  if (/masa srednjeg/.test(e)) return n === null ? null : trazi(SKALE.vozilo.komad, n);
  if (/kolicina trupaca/.test(e)) return n === null ? null : trazi(SKALE.vozilo.trupci, n);
  if (/kolicina ogrjeva/.test(e)) return n === null ? null : trazi(SKALE.vozilo.ogrjev, n);
  if (/stanje podloge/.test(e)) return PODLOGA[t.trim()] ?? null;
  if (/smjer voznje/.test(e)) return SMJER.find(([re]) => re.test(t))?.[1] ?? null;
  return null;
}

export interface List { readonly naziv: string; readonly vrsta: Vrsta; readonly redovi: string[][] }
export function listovi(tekst: string): List[] {
  return tekst.split(/^## List: /m).slice(1).map((blok) => {
    const l = blok.split("\n"), naziv = l[0]!.trim(), k = bez(naziv + " " + (l[1] ?? ""));
    const vrsta: Vrsta = /zicar/.test(k) ? "zicara" : /animal/.test(k) ? "animal" : /traktor/.test(k) ? "izvoz" : /iznos|samaric/.test(k) ? "iznos" : /sjec/.test(k) ? "sjeca" : "nepoznato";
    return { naziv, vrsta, redovi: l.slice(1).map((r) => r.split("\t").map((c) => c.trim())) };
  });
}

// Granice kategorija iz same tabele „KATEG. / Br. Bodova“: pet raspona I–V redom čitanja.
export function granice(redovi: string[][]): number[] | null {
  const i = redovi.findIndex((r) => r.some((c) => /^kateg\.?$/i.test(c)));
  if (i < 0) return null;
  const gornje: number[] = [];
  for (const r of redovi.slice(i, i + 4)) for (const c of r) {
    const m = /^(?:do|od|iznad|preko)?\s*(\d+)(?:\s*-\s*(\d+))?$/i.exec(c.trim());
    if (m && !/^kateg|^br/i.test(c)) gornje.push(m[2] ? Number(m[2]) : /^(iznad|preko)/i.test(c) ? Infinity : Number(m[1]));
  }
  return gornje.length >= 3 ? gornje : null;
}
export const kategorijaZa = (bodovi: number, g: number[]): number => g.findIndex((x) => bodovi <= x) + 1 || g.length;

export interface Stavka { readonly element: string; readonly vrijednost: string; readonly vrijednost2?: string; readonly bodovi: number | null }
// Elementi i zbir: kolona „Bodovi“ i „Stvarni elementi“ se određuju iz zaglavlja tabele.
export function stavke(redovi: string[][]): { stavke: Stavka[]; ukupno: number | null; kategorija: string | null } {
  const zag = redovi.findIndex((r) => r.some((c) => /^bodovi$/i.test(c)) && r.some((c) => /rd\.?\s*br/i.test(c)));
  if (zag < 0) return { stavke: [], ukupno: null, kategorija: null };
  const bk = redovi[zag]!.findIndex((c) => /^bodovi$/i.test(c)), out: Stavka[] = [];
  let ukupno: number | null = null, kategorija: string | null = null;
  for (let i = zag + 1; i < redovi.length; i++) {
    const r = redovi[i]!, lijevo = r.slice(0, bk + 1);
    const txt = lijevo.map(bez).join(" ");
    if (/\bukupno\b/.test(txt)) { ukupno = broj(lijevo[bk] ?? "") ?? broj(lijevo[bk - 1] ?? ""); continue; }
    if (/kategori/.test(txt)) { kategorija = lijevo.slice().reverse().find((c) => c && !/kategori/i.test(c)) ?? null; break; }
    const imeIdx = lijevo.findIndex((c, j) => j > 0 && c && broj(c) === null && !/^[<>]/.test(c));
    if (imeIdx < 0) {
      // nastavak prethodnog reda: „>500“ ili drugi red učešća trupaca (lišćari)
      continue;
    }
    const naziv = lijevo[imeIdx]!;
    if (/^(cetinari|liscari|lisicari)$/.test(bez(naziv))) {
      const prethodni = out[out.length - 1];
      const v = lijevo.slice(imeIdx + 1, bk).find((c) => broj(c) !== null);
      if (prethodni && /ucesce/.test(bez(prethodni.element)) && v !== undefined) out[out.length - 1] = { ...prethodni, vrijednost2: v };
      else if (v !== undefined) out.push({ element: `Učešće trupaca (${naziv})`, vrijednost: v, bodovi: broj(lijevo[bk] ?? "") });
      continue;
    }
    const vrijednost = lijevo.slice(imeIdx + 1, bk).find((c) => c !== "" && !/^[<>]=?\s*\d*$/.test(c) && !/^(cetinari|liscari|lisicari)$/.test(bez(c)) && (broj(c) !== null || /[a-z]/i.test(c))) ?? "";
    out.push({ element: naziv, vrijednost, bodovi: broj(lijevo[bk] ?? "") });
  }
  return { stavke: out, ukupno, kategorija };
}

export function provjeriKategorizaciju(dok: string, tekst: string): Nalaz[] {
  const out: Nalaz[] = [];
  const nal = (ozb: Nalaz["ozb"], poruka: string): void => { out.push({ ozb, dok, poruka: `[kategorizacija] ${poruka}` }); };
  const ls = listovi(tekst);
  if (!ls.length) { nal("upozorenje", "Nije pronađen nijedan list kategorizacije."); return out; }
  for (const l of ls) {
    const { stavke: s, ukupno, kategorija } = stavke(l.redovi);
    if (!s.length) continue;
    const iskoristen = s.some((x) => (x.bodovi ?? 0) > 0) || (ukupno ?? 0) > 0;
    if (!iskoristen) continue; // prazan list (npr. izvoz animalom kad se ne koristi)
    const ime = `List „${l.naziv}“`;
    let zbir = 0;
    for (const x of s) {
      zbir += x.bodovi ?? 0;
      if (x.bodovi === null || x.element === "") continue;
      const oc = l.vrsta === "zicara" ? null : ocekivaniBodovi(l.vrsta, x.element, x.vrijednost, x.vrijednost2);
      if (oc !== null && !Number.isNaN(oc) && Math.abs(oc - x.bodovi) > (/distanc/i.test(bez(x.element)) ? 1.01 : 0.001))
        nal("greška", `${ime}: „${x.element}“ (${x.vrijednost}${x.vrijednost2 ? `, ${x.vrijednost2}` : ""}) po tabeli bodovanja daje ${f(Math.round(oc))} bodova, u fajlu piše ${f(x.bodovi)}.`);
    }
    if (ukupno !== null && Math.abs(ukupno - zbir) > 0.5) nal("greška", `${ime}: ukupno piše ${f(ukupno)} bodova, a zbir bodova elemenata je ${f(zbir)}.`);
    const g = granice(l.redovi);
    if (kategorija !== null && g) {
      const oc = kategorijaZa(zbir, g), pis = rimska(kategorija);
      if (pis && pis !== oc) nal("greška", `${ime}: za ${f(zbir)} bodova kategorija je ${RIM[oc - 1]}, a u fajlu piše „${kategorija}“.`);
      if (ukupno !== null && Math.abs(ukupno - zbir) > 0.5 && pis && kategorijaZa(ukupno, g) !== oc) nal("upozorenje", `${ime}: kategorija ovisi o tome koji je zbir tačan (${f(ukupno)} ili ${f(zbir)} bodova).`);
    }
  }
  return out;
}

// Kategorije iz kategorizacije po vrsti rada, za poređenje sa zapisnikom i tabelarnim prikazom.
export function kategorije(tekst: string): { vrsta: Vrsta; naziv: string; ukupno: number; kategorija: number }[] {
  return listovi(tekst).flatMap((l) => {
    const r = stavke(l.redovi);
    if (!r.stavke.length || !(r.stavke.some((x) => (x.bodovi ?? 0) > 0))) return [];
    const kat = r.kategorija ? rimska(r.kategorija) : 0;
    return kat ? [{ vrsta: l.vrsta, naziv: l.naziv, ukupno: r.ukupno ?? r.stavke.reduce((a, x) => a + (x.bodovi ?? 0), 0), kategorija: kat }] : [];
  });
}
