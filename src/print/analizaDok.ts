// Word izvještaj analize provjere: Arial 12, bez boja (kao ostali dokumenti).
import { AlignmentType, BorderStyle, Document, Packer, Paragraph, Table, TableCell, TableRow, TextRun, WidthType } from "docx";
import type { Nalaz } from "../ai/racunskeProvjere";
import { KOMPLET, nazivVrste, type Vrsta } from "../ai/vrsta";

const FONT = "Arial", VEL = 24; // 12 pt
export interface AnalizaUlaz {
  readonly odjel: string; readonly gj: string; readonly datum: string;
  readonly fajlovi: readonly { naziv: string; vrsta: Vrsta }[];
  readonly nalazi: readonly Nalaz[] | null; readonly ai: string; readonly samoAi?: boolean;
}

const tr = (t: string, o: { b?: boolean; i?: boolean } = {}): TextRun => new TextRun({ text: t, font: FONT, size: VEL, bold: o.b, italics: o.i });
const par = (t: string, o: { b?: boolean; i?: boolean; poslije?: number; uvlaka?: number } = {}): Paragraph =>
  new Paragraph({ children: [tr(t, o)], spacing: { after: o.poslije ?? 120 }, indent: o.uvlaka ? { left: o.uvlaka, hanging: 284 } : undefined });
const naslov = (t: string): Paragraph => new Paragraph({ children: [tr(t, { b: true })], spacing: { before: 240, after: 120 }, keepNext: true });

const okvir = { style: BorderStyle.SINGLE, size: 4, color: "000000" };
const celija = (t: string, w: number, b = false): TableCell => new TableCell({ width: { size: w, type: WidthType.DXA }, borders: { top: okvir, bottom: okvir, left: okvir, right: okvir }, margins: { left: 80, right: 80, top: 40, bottom: 40 }, children: [par(t, { b, poslije: 0 })] });

// Preporuke se izvode iz vrste nalaza; svaka se navodi jednom.
export function preporuke(n: readonly Nalaz[], nedostaje: readonly string[]): string[] {
  const out = new Set<string>();
  for (const x of n) {
    const p = x.poruka;
    if (/Nedostaju stalni|Nedostaje/.test(p)) out.add("Dopuniti dokument stalnim dijelovima i tekstovima iz uzorka (naslovi, napomene, potpisi).");
    if (/Broj tabela|kolona|redova|Tabela \d/.test(p)) out.add("Uskladiti strukturu tabela (broj tabela, kolona i redova) s uzorkom.");
    if (/zaglavlj/i.test(p)) out.add("Uskladiti zaglavlje dokumenta (logo, naziv obrasca, revizija, broj stranice, oznaka) s uzorkom.");
    if (/redovi iznad daju|zbir|ne slaže|razlik/i.test(p)) out.add("Provjeriti zbrojeve i preračunati ukupne vrijednosti; ispraviti pogrešne zbirove.");
    if (/\[vlake\]/.test(p)) out.add("Provjeriti spisak vlaka: dužine, broj vlaka i prosječnu dužinu (zbir dužina u metrima / broj vlaka).");
    if (/\[kategorizacija\]|\[tabelarni prikaz\]|\[zapisnik\/kategorizacija\]/.test(p)) out.add("Provjeriti kategorizaciju uslova rada: bodove po elementima, zbir bodova i kategoriju (I–V) te uskladiti kategorije u tabelarnom prikazu i zapisniku.");
    if (/\[odluka\]/.test(p)) out.add("Provjeriti odluku: odjel, gospodarsku jedinicu, datum i neispunjena polja.");
    if (/odsjek|površin|gazdinsk/i.test(p) && !/oblik/.test(p)) out.add("Uskladiti podatke o odsjecima (površine, gazdinske klase) s podacima u aplikaciji.");
    if (/Tekst kojeg nema u uzorku/.test(p)) out.add("Provjeriti tekstove koji nisu u uzorku: promjenjivi podaci su očekivani, ostalo ukloniti ili uskladiti.");
  }
  if (nedostaje.length) out.add(`Dodati dokumente koji nedostaju u kompletu: ${nedostaje.join(", ")}.`);
  if (n.some((x) => x.ozb === "greška")) out.add("Prije predaje ispraviti sve greške, a zatim ponoviti provjeru.");
  return [...out];
}

export function analizaDocx(u: AnalizaUlaz): Document {
  if (u.samoAi) return aiDocx(u);
  const n = u.nalazi ?? [];
  const g = n.filter((x) => x.ozb === "greška"), up = n.filter((x) => x.ozb === "upozorenje");
  const nedostaje = KOMPLET.filter(([id]) => !u.fajlovi.some((f) => f.vrsta === id)).map(([, naziv]) => naziv);
  const djeca: (Paragraph | Table)[] = [
    new Paragraph({ children: [tr("ANALIZA PROVJERE DOKUMENTACIJE", { b: true })], alignment: AlignmentType.CENTER, spacing: { after: 120 } }),
    par(`Odjel ${u.odjel}, G.J. „${u.gj}“`, { poslije: 40 }), par(`Datum provjere: ${u.datum}`),
    naslov("1. Sažetak"),
    par(u.nalazi ? `Provjereno fajlova: ${u.fajlovi.length}. Grešaka: ${g.length}. Upozorenja: ${up.length}.` : "Računske provjere nisu pokrenute."),
    naslov("2. Komplet dokumentacije"),
    new Table({ width: { size: 9000, type: WidthType.DXA }, columnWidths: [3000, 1500, 4500], rows: [
      new TableRow({ children: [celija("Dokument", 3000, true), celija("Stanje", 1500, true), celija("Fajl", 4500, true)] }),
      ...KOMPLET.map(([id, naziv]) => { const f = u.fajlovi.filter((x) => x.vrsta === id); return new TableRow({ children: [celija(naziv, 3000), celija(f.length ? "dodan" : "nedostaje", 1500), celija(f.map((x) => x.naziv).join(", "), 4500)] }); }),
    ] }),
    naslov("3. Greške"),
    ...(g.length ? g.map((x, i) => par(`${i + 1}. ${x.dok}: ${x.poruka}`, { uvlaka: 284 })) : [par("Nema grešaka.")]),
    naslov("4. Upozorenja"),
    ...(up.length ? up.map((x, i) => par(`${i + 1}. ${x.dok}: ${x.poruka}`, { uvlaka: 284 })) : [par("Nema upozorenja.")]),
    naslov("5. Preporuke"),
    ...(() => { const p = preporuke(n, nedostaje); return p.length ? p.map((x, i) => par(`${i + 1}. ${x}`, { uvlaka: 284 })) : [par("Nema preporuka.")]; })(),
  ];
  if (u.ai.trim()) {
    djeca.push(naslov("6. AI analiza"));
    for (const l of u.ai.split("\n")) djeca.push(par(l.replace(/^#+\s*/, "").replace(/\*\*/g, ""), { b: /^#+\s/.test(l), poslije: 60 }));
  }
  djeca.push(par(""), par(`Napomena: analiza je pomoćno sredstvo (računske provjere i AI); konačnu ocjenu daje projektant.`, { i: true }));
  return new Document({
    styles: { default: { document: { run: { font: FONT, size: VEL } } } },
    sections: [{ properties: { page: { size: { width: 11906, height: 16838 }, margin: { top: 1134, bottom: 1134, left: 1418, right: 1134 } } }, children: djeca }],
  });
}

export const analizaBlob = (u: AnalizaUlaz): Promise<Blob> => Packer.toBlob(analizaDocx(u));

// Samo AI rezultat: naslov, popis fajlova i tekst odgovora.
function aiDocx(u: AnalizaUlaz): Document {
  const djeca: Paragraph[] = [
    new Paragraph({ children: [tr("AI PROVJERA DOKUMENTACIJE", { b: true })], alignment: AlignmentType.CENTER, spacing: { after: 120 } }),
    par(`Odjel ${u.odjel}, G.J. „${u.gj}“`, { poslije: 40 }), par(`Datum provjere: ${u.datum}`),
    naslov("Provjereni fajlovi"), ...u.fajlovi.map((f, i) => par(`${i + 1}. ${f.naziv} (${nazivVrste(f.vrsta)})`, { uvlaka: 284, poslije: 40 })),
    naslov("Rezultat"),
    ...u.ai.split("\n").map((l) => par(l.replace(/^#+\s*/, "").replace(/\*\*/g, ""), { b: /^#+\s/.test(l), poslije: 60 })),
    par(""), par("Napomena: AI rezultat je pomoćno sredstvo; konačnu ocjenu daje projektant.", { i: true }),
  ];
  return new Document({ styles: { default: { document: { run: { font: FONT, size: VEL } } } }, sections: [{ properties: { page: { size: { width: 11906, height: 16838 }, margin: { top: 1134, bottom: 1134, left: 1418, right: 1134 } } }, children: djeca }] });
}
