import {
  AlignmentType, BorderStyle, Document, Header, HeightRule, ImageRun, Packer, PageBreak, PageNumber, Paragraph, Table, TableCell,
  LineRuleType, TableLayoutType, TableRow, TextDirection, TextRun, VerticalAlign, WidthType, type ISectionOptions,
} from "docx";
import { A4, glavaDokumenta, runs, type Blok, type Celija, type Dokument, type Par, type Tab, type Tekst } from "./blocks";

const POR = { l: AlignmentType.LEFT, c: AlignmentType.CENTER, r: AlignmentType.RIGHT, j: AlignmentType.JUSTIFIED } as const;
const OSNOVNI_PT = 11;
const crna = (stil: (typeof BorderStyle)[keyof typeof BorderStyle] = BorderStyle.SINGLE) => ({ style: stil, size: 4, color: "000000" });
const nema = { style: BorderStyle.NIL, size: 0, color: "FFFFFF" };

const tekstRun = (r: Tekst, pt: number): TextRun[] => r.t.split("\n").map((text, i) =>
  new TextRun({ text, break: i ? 1 : undefined, bold: r.b, underline: r.u ? {} : undefined, superScript: r.sup, size: Math.round(pt * 2) }));

function odlomak(p: Par): Paragraph {
  const pt = p.pt ?? OSNOVNI_PT;
  return new Paragraph({
    alignment: POR[p.por ?? "l"], indent: { left: p.uvlaka, firstLine: p.prva }, spacing: { after: p.poslije ?? 0 },
    children: p.tekst.length ? p.tekst.flatMap((r) => tekstRun(r, pt)) : [new TextRun({ text: "", size: Math.round(pt * 2) })],
  });
}

interface Kontekst { readonly logo: Uint8Array | null }

function sadrzaj(c: Celija, ptTabele: number, k: Kontekst): Paragraph[] {
  const pt = c.pt ?? ptTabele;
  if (c.logo) {
    return [new Paragraph({ children: k.logo ? [new ImageRun({ type: "png", data: k.logo, transformation: { width: 165, height: 39 } })] : [] })];
  }
  const t = runs(c.t).map((r) => (c.b ? { ...r, b: true } : r));
  if (t.length === 1 && t[0]!.t === "{{stranica}}") {
    const s = Math.round(pt * 2);
    // Kao u uzorku: „Stranica:“ i „N od M“ u dva reda.
    return [
      new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: "Stranica:", size: s })] }),
      new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ children: [PageNumber.CURRENT, " od ", PageNumber.TOTAL_PAGES], size: s })] }),
    ];
  }
  if (t.length === 1 && t[0]!.t === "Revizija: 0") {
    return ["Revizija:", "0"].map((x) => new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: x, size: Math.round(pt * 2) })] }));
  }
  return [new Paragraph({ alignment: POR[c.por ?? "l"], children: t.flatMap((r) => tekstRun(r, pt)) })];
}

function tabela(t: Tab, k: Kontekst): Table {
  const pt = t.pt ?? OSNOVNI_PT;
  let kolona = 0;
  const zauzeto: number[] = t.sirine.map(() => 0); // do kojeg reda kolonu drži ćelija spojena odozgo
  const redovi = t.redovi.map((r, ri) => {
    const vis = t.visine?.[ri] ?? t.visina;
    kolona = 0;
    const celije = r.map((c) => {
      const span = c.span ?? 1;
      while (kolona < zauzeto.length && zauzeto[kolona]! > ri) kolona++;
      if (c.redova) for (let i = kolona; i < kolona + span; i++) zauzeto[i] = ri + c.redova;
      const sirina = t.sirine.slice(kolona, kolona + span).reduce((a, b) => a + b, 0);
      kolona += span;
      const okvir = c.bez || t.bezOkvira ? nema : crna();
      const unutra = t.isprekidano && !c.bez && ri > 0 ? crna(BorderStyle.DOTTED) : okvir;
      return new TableCell({
        columnSpan: span, rowSpan: c.redova, width: { size: sirina, type: WidthType.DXA },
        margins: { left: 60, right: 60, top: 10, bottom: 10 },
        verticalAlign: c.gore ? VerticalAlign.TOP : VerticalAlign.CENTER,
        textDirection: c.okomito ? TextDirection.BOTTOM_TO_TOP_LEFT_TO_RIGHT : undefined,
        borders: { top: unutra, bottom: unutra, left: okvir, right: okvir },
        children: sadrzaj(c, pt, k),
      });
    });
    return new TableRow({ children: celije, cantSplit: true, height: vis ? { value: vis, rule: HeightRule.ATLEAST } : undefined });
  });
  return new Table({ indent: t.uvlaka ? { size: t.uvlaka, type: WidthType.DXA } : undefined, rows: redovi, columnWidths: [...t.sirine], layout: TableLayoutType.FIXED, width: { size: t.sirine.reduce((a, b) => a + b, 0), type: WidthType.DXA } });
}

const blok = (b: Blok, k: Kontekst): Paragraph | Table => (b.vrsta === "par" ? odlomak(b) : tabela(b, k));

export function wordDokument(d: Dokument, logo: Uint8Array | null): Document {
  const k: Kontekst = { logo };
  const djeca = d.strane.flatMap((strana, i) => [
    ...(i > 0 ? [new Paragraph({ children: [new PageBreak()] })] : []),
    ...strana.map((b) => blok(b, k)),
  ]);
  const glava = glavaDokumenta(d, null);
  const odjeljak: ISectionOptions = {
    properties: { page: { size: { width: A4.sirina, height: A4.visina }, margin: { top: A4.gore, right: A4.desno, bottom: A4.dolje, left: A4.lijevo, header: A4.zaglavlje, footer: 0 } } },
    headers: glava ? { default: new Header({ children: [tabela(glava, k), new Paragraph("")] }) } : undefined,
    children: djeca,
  };
  return new Document({
    styles: { default: { document: { run: { font: "Arial", size: OSNOVNI_PT * 2 }, paragraph: { spacing: { before: 0, after: 0, line: 240, lineRule: LineRuleType.AUTO } } } } },
    sections: [odjeljak],
  });
}

export async function wordBlob(d: Dokument): Promise<Blob> {
  let logo: Uint8Array | null = null;
  if (d.zaglavlje || d.glava) {
    try {
      const r = await fetch("logo.png");
      if (r.ok) logo = new Uint8Array(await r.arrayBuffer());
    } catch { /* dokument bez loga */ }
  }
  return Packer.toBlob(wordDokument(d, logo));
}
