import { unesc } from "../xml";
import { strFromU8, unzipSync } from "fflate";
import type { Nalaz } from "./racunskeProvjere";

// Zaglavlje se poredi samo do riječi ODJEL (iza nje su promjenjivi podaci: broj odjela, GJ) i bez brojeva: Word nekad sačuva broj stranice u polju, nekad ne.
// Poređenje oblika Word dokumenta s dokumentom koji pravi aplikacija (štampaj/Word verzija): stranica, zaglavlje, tabele, oznake, font, boje.
// Promjenjivi podaci (brojevi, imena) se ne porede: cifre se normalizuju, a poredi se samo stalni tekst (naslovi, oznake kolona).
interface El { readonly t: "p" | "tbl"; readonly tekst: string; readonly kolone: readonly number[]; readonly redova: number; readonly celije: readonly string[] }
export interface Struktura {
  readonly stranica: { w: number; h: number; top: number; right: number; bottom: number; left: number } | null;
  readonly zaglavlje: string; readonly slika: number;
  readonly elementi: readonly El[];
  readonly font: string; readonly velicina: string; readonly fontovi: readonly string[]; readonly velicine: readonly string[]; readonly boje: readonly string[];
}

const tekstXml = (x: string): string => unesc(Array.from(x.matchAll(/<w:t(?: [^>]*)?>([^<]*)<\/w:t>/g), (m) => m[1] ?? "").join(""));
export const norm = (t: string): string => t.replace(/\d+(?:[.,]\d+)*/g, "#").replace(/\s+/g, " ").trim().toLowerCase();
const najcesce = (m: Map<string, number>): string => [...m].sort((a, b) => b[1] - a[1])[0]?.[0] ?? "";
// Po tekstu (run), ne po atributu: tekst bez vlastite oznake nosi font i veličinu iz stila dokumenta.
const brojiTekst = (doc: string, re: RegExp, osnovno: string): Map<string, number> => {
  const m = new Map<string, number>();
  for (const [r] of doc.matchAll(/<w:r[ >](?:(?!<\/w:r>)[\s\S])*<w:t[ >][\s\S]*?<\/w:r>/g)) { const v = re.exec(r)?.[1] ?? osnovno; if (v) m.set(v, (m.get(v) ?? 0) + 1); }
  return m;
};
const FONT = /<w:rFonts [^>]*w:ascii="([^"]+)"/, VELICINA = /<w:sz w:val="(\d+)"/;

export function opisiStrukturu(bytes: Uint8Array): Struktura {
  const z = unzipSync(bytes), citaj = (p: string): string => (z[p] ? strFromU8(z[p]!) : "");
  const doc = citaj("word/document.xml");
  const sect = /<w:sectPr[\s\S]*?<\/w:sectPr>/.exec(doc.slice(doc.lastIndexOf("<w:sectPr") === -1 ? 0 : doc.lastIndexOf("<w:sectPr")))?.[0] ?? "";
  const num = (re: RegExp): number => Number(re.exec(sect)?.[1] ?? NaN);
  const stranica = sect ? { w: num(/<w:pgSz [^>]*w:w="(\d+)"/), h: num(/<w:pgSz [^>]*w:h="(\d+)"/), top: num(/<w:pgMar [^>]*w:top="(-?\d+)"/), right: num(/<w:pgMar [^>]*w:right="(-?\d+)"/), bottom: num(/<w:pgMar [^>]*w:bottom="(-?\d+)"/), left: num(/<w:pgMar [^>]*w:left="(-?\d+)"/) } : null;
  const zaglavlja = Object.keys(z).filter((k) => /^word\/header\d*\.xml$/.test(k)).map((k) => citaj(k));
  const elementi: El[] = [];
  for (const m of doc.matchAll(/<w:tbl>[\s\S]*?<\/w:tbl>|<w:p[ >][\s\S]*?<\/w:p>/g)) {
    if (m[0].startsWith("<w:tbl>")) {
      const kolone = Array.from(m[0].matchAll(/<w:gridCol w:w="(\d+)"/g), (g) => Number(g[1]));
      const redovi = [...m[0].matchAll(/<w:tr[ >][\s\S]*?<\/w:tr>/g)];
      elementi.push({ t: "tbl", tekst: "", kolone, redova: redovi.length, celije: Array.from(m[0].matchAll(/<w:tc>[\s\S]*?<\/w:tc>/g), (c) => norm(tekstXml(c[0]))) });
    } else elementi.push({ t: "p", tekst: norm(tekstXml(m[0])), kolone: [], redova: 0, celije: [] });
  }
  const stilovi = citaj("word/styles.xml"), normal = Array.from(stilovi.matchAll(/<w:style [\s\S]*?<\/w:style>/g), (m) => m[0]).find((s) => /w:type="paragraph"/.test(s) && /w:default="1"/.test(s)) ?? "";
  const zadano = /<w:docDefaults>[\s\S]*?<\/w:docDefaults>/.exec(stilovi)?.[0] ?? "", osnovno = (re: RegExp): string => re.exec(normal)?.[1] ?? re.exec(zadano)?.[1] ?? "";
  const sve = doc + zaglavlja.join("");
  const boje = [...new Set([...Array.from(sve.matchAll(/<w:shd [^>]*w:fill="([0-9A-Fa-f]{6})"/g), (m) => `pozadina #${m[1]!.toUpperCase()}`), ...Array.from(sve.matchAll(/<w:color w:val="([0-9A-Fa-f]{6})"/g), (m) => `tekst #${m[1]!.toUpperCase()}`)])]
    .filter((b) => !/#(FFFFFF|000000)$/.test(b));
  const fontovi = brojiTekst(doc, FONT, osnovno(FONT)), velicine = brojiTekst(doc, VELICINA, osnovno(VELICINA));
  return {
    stranica, zaglavlje: (norm(zaglavlja.map(tekstXml).join(" ")).split(" odjel ")[0] ?? "").replace(/#/g, "").replace(/\s+/g, " ").trim(), slika: (sve.match(/<w:drawing>/g) ?? []).length,
    elementi, font: najcesce(fontovi), velicina: najcesce(velicine), fontovi: [...fontovi.keys()], velicine: [...velicine.keys()], boje,
  };
}

const oznake = (s: Struktura): string[] => {
  const sve = s.elementi.flatMap((e) => (e.t === "p" ? [e.tekst] : e.celije));
  return sve.filter((t) => t.length > 0 && t.length <= 80 && /\p{L}{2}/u.test(t));
};
const mm = (tw: number): string => `${Math.round((tw / 1440) * 254) / 10} mm`;

export function ocjenaPodudarnosti(ref: Struktura, up: Struktura): number {
  const r = new Set(oznake(ref)), u = new Set(oznake(up));
  return r.size ? [...r].filter((x) => u.has(x)).length / r.size : 0;
}

export function uporediStrukturu(dok: string, naziv: string, ref: Struktura, up: Struktura): Nalaz[] {
  const out: Nalaz[] = [];
  const dodaj = (ozb: Nalaz["ozb"], poruka: string): void => { out.push({ ozb, dok, poruka: `[oblik: ${naziv}] ${poruka}` }); };
  if (ref.stranica && up.stranica) {
    const a = ref.stranica, b = up.stranica;
    if (Math.abs(a.w - b.w) > 40 || Math.abs(a.h - b.h) > 40) dodaj("greška", `Format stranice je ${mm(b.w)} × ${mm(b.h)}, očekivano ${mm(a.w)} × ${mm(a.h)}.`);
    for (const [k, ime] of [["top", "gornja"], ["right", "desna"], ["bottom", "donja"], ["left", "lijeva"]] as const)
      if (Math.abs(a[k] - b[k]) > 60) dodaj("upozorenje", `Margina ${ime}: ${mm(b[k])}, očekivano ${mm(a[k])}.`);
  }
  if (ref.zaglavlje !== up.zaglavlje) dodaj("upozorenje", `Tekst zaglavlja se razlikuje. Očekivano: „${ref.zaglavlje.slice(0, 80) || "(prazno)"}“, u dokumentu: „${up.zaglavlje.slice(0, 80) || "(prazno)"}“.`);
  if (ref.slika !== up.slika) dodaj("upozorenje", `Broj slika (logo): ${up.slika}, očekivano ${ref.slika}.`);
  // Najčešći font zavisi od broja redova u tabelama, pa je razlika samo ako ga u dokumentu uopšte nema.
  if (ref.font && up.font && !up.fontovi.includes(ref.font)) dodaj("upozorenje", `Glavni font je ${up.font}, očekivano ${ref.font}.`);
  if (ref.velicina && up.velicina && !up.velicine.includes(ref.velicina)) dodaj("upozorenje", `Najčešća veličina slova je ${Number(up.velicina) / 2} pt, očekivano ${Number(ref.velicina) / 2} pt.`);
  if (up.boje.length) dodaj("greška", `Dokument ima boje (${up.boje.slice(0, 4).join(", ")}); štampa mora biti bez boja.`);

  const tr = ref.elementi.filter((e) => e.t === "tbl"), tu = up.elementi.filter((e) => e.t === "tbl");
  if (tr.length !== tu.length) dodaj("greška", `Broj tabela je ${tu.length}, očekivano ${tr.length}.`);
  tr.forEach((a, i) => {
    const b = tu[i];
    if (!b) return;
    if (a.kolone.length !== b.kolone.length) { dodaj("greška", `Tabela ${i + 1}: ${b.kolone.length} kolona, očekivano ${a.kolone.length}.`); return; }
    const sa = a.kolone.reduce((s, x) => s + x, 0), sb = b.kolone.reduce((s, x) => s + x, 0);
    a.kolone.forEach((w, k) => { if (sa > 0 && sb > 0 && Math.abs(w / sa - (b.kolone[k]! / sb)) > 0.06) dodaj("upozorenje", `Tabela ${i + 1}, kolona ${k + 1}: širina ${Math.round((b.kolone[k]! / sb) * 100)} %, očekivano ${Math.round((w / sa) * 100)} %.`); });
  });

  const R = oznake(ref), U = oznake(up), us = new Set(U), rs = new Set(R);
  const fale = [...new Set(R)].filter((x) => !us.has(x));
  if (fale.length) dodaj("greška", `Nedostaju stalni tekstovi/oznake (${fale.length}): ${fale.slice(0, 12).map((x) => `„${x}“`).join(", ")}${fale.length > 12 ? " …" : ""}.`);
  const visak = [...new Set(U)].filter((x) => !rs.has(x));
  if (visak.length) dodaj("upozorenje", `Tekst kojeg nema u uzorku (${visak.length}; može biti promjenjiv podatak): ${visak.slice(0, 8).map((x) => `„${x.slice(0, 40)}“`).join(", ")}${visak.length > 8 ? " …" : ""}.`);
  const poz = [...new Set(R)].map((x) => U.indexOf(x)).filter((i) => i >= 0);
  const obrnuto = poz.findIndex((p, i) => i > 0 && p < poz[i - 1]!);
  if (obrnuto > 0) dodaj("upozorenje", `Redoslijed stalnih tekstova se razlikuje od uzorka (npr. kod „${[...new Set(R)].filter((x) => U.indexOf(x) >= 0)[obrnuto]!.slice(0, 50)}“).`);
  return out;
}
