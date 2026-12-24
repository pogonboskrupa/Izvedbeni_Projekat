// Cjenovnik iz Excel fajla (Jedinstveni minimalni cjenovnik): objavljen uz aplikaciju ili učitan u pregledniku, cijene nisu u kodu.
import type { Cijena, Cjenovnik } from "../types";

export interface List { readonly naziv: string; readonly redovi: readonly (readonly string[])[] }
export interface CjenovnikFajl { readonly naziv: string; readonly godina?: number; readonly datum: number; readonly listovi: readonly List[] }

const bez = (s: string): string => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/đ/g, "d").replace(/[–—]/g, "-").replace(/\s+/g, " ").trim();
const cijena = (s: string | undefined): number | null => {
  const n = Number((s ?? "").trim().replace(",", "."));
  return (s ?? "").trim() !== "" && Number.isFinite(n) && n >= 0 ? n : null;
};

export function citajCjenovnik(naziv: string, tekst: string, datum: number): CjenovnikFajl {
  const listovi = tekst.split(/^## List: /m).slice(1).map((blok): List => {
    const [ime = "", ...redovi] = blok.split("\n");
    return { naziv: ime.trim(), redovi: redovi.filter((l) => l.trim() !== "").map((l) => l.split("\t").map((c) => c.trim())) };
  });
  const f = { naziv, datum, listovi };
  if (!list(f, "sortimenti") || !list(f, "sjeca i izvoz")) throw new Error("Fajl nema listove „Sortimenti“ i „Sječa i izvoz“.");
  return f;
}
export const list = (f: CjenovnikFajl, naziv: string): List | undefined => f.listovi.find((l) => bez(l.naziv) === naziv);

// Sortiment aplikacije → [grupa u cjenovniku, vrsta drveta, klasa/dimenzija].
type Pravilo = readonly [grupa: RegExp, vrsta: RegExp, klasa?: RegExp];
const trupci = (vrsta: RegExp): Record<string, Pravilo> => ({
  pt1: [/trupci za rezanje/, vrsta, /^i klasa/], pt2: [/trupci za rezanje/, vrsta, /^ii klasa/], pt3: [/trupci za rezanje/, vrsta, /^iii klasa/] });
const LISCARI: Record<string, Pravilo> = {
  gule: [/ogrijevno/, /^gule/], dugo: [/ogrijevno/, /^tvrdi liscari (u dugom )?\(bukva/, /u dugom|^$/], cij: [/ogrijevno/, /^tvrdi liscari \(bukva/, /i-ii klasa/] };
const PRAVILA: Record<string, Record<string, Pravilo>> = {
  cet: { fl: [/furnir/, /^jela/], ...trupci(/^jela($| \()/), sip: [/^s ?i ?p ?o ?v ?i/, /^jela/], tt: [/stubovi/, /^jela/, /do 8/], rd: [/rudno/, /^jela/], jam: [/rudno/, /^jela/],
    std: [/celuloz/, /^(cetinari|skart)/, /skart|^$/], dugo: [/celuloz/, /^(jela|cetinarska celuloza u dugom jela)/, /u dugom|^$/], cij: [/celuloz/, /^(jela|cetinarska celuloza jela)/, /1-2|^$/] },
  buk: { fl: [/furnir/, /^bukva/], ...trupci(/^bukva($| \()/), ...LISCARI },
  plem: { fl: [/furnir/, /^javor/], ...trupci(/^javor/), ...LISCARI },
  hrast: { fl: [/furnir/, /^hrast/, /^i klasa/], ...trupci(/^hrast($| \()/), ...LISCARI, cij: [/ogrijevno/, /^tvrdi lis(cari|c\.) ?\(hrast/, /i-ii klasa/] },
};

// Prodajna = međustovarište bez PDV (kolona H), na panju = bez PDV (kolona D), kao u dosadašnjem cjenovniku.
export function cijeneSortimenata(f: CjenovnikFajl): Cjenovnik {
  let grupa = "";
  const redovi = (list(f, "sortimenti")?.redovi ?? []).flatMap((r) => {
    if ((r[0] ?? "") !== "" && r.slice(1).every((c) => c === "")) { grupa = bez(r[0]!); return []; }
    const panj = cijena(r[3]), prodaja = cijena(r[7]);
    return panj === null && prodaja === null ? [] : [{ grupa, vrsta: bez(r[0] ?? ""), klasa: bez(r[1] ?? ""), c: { panj, prodaja } satisfies Cijena }];
  });
  return Object.fromEntries(Object.entries(PRAVILA).flatMap(([g, pravila]) => Object.entries(pravila).flatMap(([id, [gr, vr, kl]]) => {
    const n = redovi.find((r) => gr.test(r.grupa) && vr.test(r.vrsta) && (!kl || kl.test(r.klasa)));
    return n ? [[`${g}.${id}`, n.c] as const] : [];
  })));
}

export type Faza = "sjeca" | "izvoz" | "iznos" | "prerada";
export type Usluge = Readonly<Record<string, Readonly<Partial<Record<Faza, readonly (number | null)[]>>>>>; // ključ „cetinari|trupci“; po kategorijama, bez PDV
export function usluge(f: CjenovnikFajl, zicara: boolean): Usluge {
  const out: Record<string, Partial<Record<Faza, readonly (number | null)[]>>> = {};
  let kljuc = "";
  for (const r of list(f, zicara ? "zicara" : "sjeca i izvoz")?.redovi ?? []) {
    const n = bez(r[0] ?? ""), m = /^(cetinari|liscari) - (.+)$/.exec(n);
    if (m) { kljuc = `${m[1]}|${m[2]}`; out[kljuc] = {}; continue; }
    const faza = (/^(sjeca|izvoz|iznos|prerada)/.exec(n)?.[1] ?? null) as Faza | null;
    if (faza && kljuc) out[kljuc] = { ...out[kljuc], [faza]: Array.from({ length: zicara ? 3 : 5 }, (_, i) => cijena(r[1 + 2 * i])) };
  }
  return out;
}
