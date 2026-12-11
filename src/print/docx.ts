import { AlignmentType, BorderStyle, Document, HeightRule, Packer, Paragraph, ShadingType, Table, TableCell, TableLayoutType, TableRow, TextRun, VerticalAlign, WidthType } from "docx";
import type { Obrazac, PrintRow, Sekcija } from "./model";

const W = [1500, 900, 900, 900, 900, 900, 900, 900, 900] as const;
const ZELENA = "C4D79B", SVIJETLA = "EBF1DE", TAMNIJA = "D8E4BC";
const KLASE = ["6-10", "11-20", "21-30", "31-50", "51-80", "81 i..."];

type Ivica = "crna" | "siva" | "nema";
const ivica = (i: Ivica) => (i === "nema" ? { style: BorderStyle.NIL, size: 0, color: "FFFFFF" }
  : { style: BorderStyle.SINGLE, size: i === "crna" ? 6 : 2, color: i === "crna" ? "000000" : "D9D9D9" });

interface Opcije {
  readonly span?: number; readonly bold?: boolean; readonly fill?: string; readonly align?: (typeof AlignmentType)[keyof typeof AlignmentType];
  readonly top?: Ivica; readonly bottom?: Ivica; readonly left?: Ivica; readonly right?: Ivica;
}
const celija = (col: number, text: string, o: Opcije = {}): TableCell => {
  const span = o.span ?? 1;
  return new TableCell({
    columnSpan: span,
    width: { size: W.slice(col, col + span).reduce((a, b) => a + b, 0), type: WidthType.DXA },
    margins: { left: 40, right: 40, top: 0, bottom: 0 },
    verticalAlign: VerticalAlign.CENTER,
    shading: o.fill ? { fill: o.fill, type: ShadingType.CLEAR, color: "auto" } : undefined,
    borders: { top: ivica(o.top ?? "crna"), bottom: ivica(o.bottom ?? "crna"), left: ivica(o.left ?? "crna"), right: ivica(o.right ?? "crna") },
    children: [new Paragraph({ alignment: o.align ?? AlignmentType.LEFT, children: [new TextRun({ text, bold: o.bold })] })],
  });
};
const red = (children: TableCell[]): TableRow => new TableRow({ children, cantSplit: true, height: { value: 205, rule: HeightRule.EXACT } });
const BEZ: Opcije = { top: "nema", bottom: "nema", left: "nema", right: "nema" };
const prazan = (): TableRow => red([celija(0, "", { ...BEZ, span: 9 })]);

const zaglavlje = (): TableRow[] => {
  const c = AlignmentType.CENTER, b = { bold: true, align: c };
  return [
    red([celija(0, "VRSTA", { ...b, bottom: "nema" }), celija(1, "D E B LJ I N S K E   K L A S E", { ...b, span: 6 }), celija(7, "", { bottom: "nema" }), celija(8, "", { bottom: "nema" })]),
    red([celija(0, "DRVETA", { ...b, top: "nema", bottom: "nema" }), ...KLASE.map((k, i) => celija(i + 1, k, b)), celija(7, "UKUPNO", { ...b, top: "nema", bottom: "nema" }), celija(8, "1/ha", { ...b, top: "nema", bottom: "nema" })]),
    red([celija(0, "", { top: "nema" }), celija(1, "m³ NA CIJELOJ POVRŠINI", { ...b, span: 6 }), celija(7, "", { top: "nema" }), celija(8, "", { top: "nema" })]),
    red(W.map((_, i) => celija(i, String(i + 1), b))),
  ];
};

const redPodataka = (r: PrintRow): TableRow => {
  const fill = r.kind === "suma" ? ZELENA : undefined;
  return red([
    celija(0, r.label, { bold: true, fill }),
    ...r.cells.map((v, i) => celija(i + 1, v, { fill, align: AlignmentType.RIGHT, bold: r.kind === "ukupno" || i >= 6 })),
  ]);
};
const redoviSekcije = (s: Sekcija): TableRow[] => [
  prazan(),
  red([celija(0, "", BEZ), celija(1, s.naslov, { ...BEZ, top: "crna", span: 5, bold: true }), celija(6, "", { ...BEZ, span: 3 })]),
  ...s.redovi.map(redPodataka),
];

const redoviInfo = (info: Obrazac["info"]): TableRow[] => {
  const siva: Opcije = { top: "siva", bottom: "siva", left: "siva", right: "siva" };
  return info.map(([label, value], i) => red([
    celija(0, label, { ...siva, span: 5, bold: true }),
    celija(5, value, { ...siva, span: 3, bold: true, fill: i === 1 || i === 2 ? TAMNIJA : SVIJETLA, align: i < 2 ? AlignmentType.LEFT : AlignmentType.CENTER }),
    celija(8, "", siva),
  ]));
};
const naslov = (text: string): TableRow => red([celija(0, text, { ...BEZ, span: 9, bold: true, align: AlignmentType.CENTER })]);

const tabela = (rows: TableRow[]): Table => new Table({ rows, columnWidths: [...W], layout: TableLayoutType.FIXED, alignment: AlignmentType.CENTER, width: { size: W.reduce((a, b) => a + b, 0), type: WidthType.DXA } });

export function napraviDokument(o: Obrazac): Document {
  const [prva, druga] = o.strane;
  const page = { size: { width: 12240, height: 15840 }, margin: { top: 1000, bottom: 800, left: 1440, right: 1440 } };
  return new Document({
    styles: { default: { document: { run: { font: "Arial", size: 14 }, paragraph: { spacing: { before: 0, after: 0, line: 240 } } } } },
    sections: [
      { properties: { page }, children: [tabela([...redoviInfo(o.info), prazan(), naslov("TABELARNI PREGLED"), naslov("DOZNAČENE MASE I OSTALIH TAKSACIONIH ELEMENATA"), ...zaglavlje(), ...prva.flatMap(redoviSekcije)])] },
      { properties: { page }, children: [tabela([...zaglavlje(), ...druga.flatMap(redoviSekcije).slice(1)])] },
    ],
  });
}
export const wordBlob = (o: Obrazac): Promise<Blob> => Packer.toBlob(napraviDokument(o));
