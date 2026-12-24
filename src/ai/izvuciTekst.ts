import { unesc } from "../xml";
import { strFromU8, unzipSync } from "fflate";
import { docTekst, xlsTekst } from "./stariFormati";

const tekstParagrafa = (p: string): string =>
  unesc(Array.from(p.matchAll(/<w:t(?: [^>]*)?>([^<]*)<\/w:t>|<w:tab\/>/g), (m) => (m[1] ?? "\t")).join("")).trim();

// Word: paragrafi redom, tabele kao redovi s " | " između ćelija.
export function docxTekst(bytes: Uint8Array): string {
  const d = unzipSync(bytes)["word/document.xml"];
  if (!d) throw new Error("Nije Word dokument.");
  const out: string[] = [];
  for (const m of strFromU8(d).matchAll(/<w:tbl>[\s\S]*?<\/w:tbl>|<w:p[ >][\s\S]*?<\/w:p>/g)) {
    if (m[0].startsWith("<w:tbl>")) {
      for (const r of m[0].matchAll(/<w:tr[ >][\s\S]*?<\/w:tr>/g)) {
        const celije = Array.from(r[0].matchAll(/<w:tc>[\s\S]*?<\/w:tc>/g), (c) =>
          Array.from(c[0].matchAll(/<w:p[ >][\s\S]*?<\/w:p>/g), (p) => tekstParagrafa(p[0])).filter(Boolean).join(" "));
        out.push(celije.join(" | "));
      }
    } else {
      const t = tekstParagrafa(m[0]);
      if (t) out.push(t);
    }
  }
  return out.join("\n");
}

const slovo = (ref: string): number => [...ref.replace(/\d+/g, "")].reduce((a, c) => a * 26 + c.charCodeAt(0) - 64, 0);

// Excel: svaki list kao tabela (ćelije razdvojene tabulatorom), najviše 500 redova po listu.
export function xlsxTekst(bytes: Uint8Array): string {
  const z = unzipSync(bytes);
  const citaj = (p: string): string => (z[p] ? strFromU8(z[p]!) : "");
  const dijeljeni = Array.from(citaj("xl/sharedStrings.xml").matchAll(/<si>([\s\S]*?)<\/si>/g), (m) =>
    unesc(Array.from(m[1]!.matchAll(/<t(?: [^>]*)?>([^<]*)<\/t>/g), (t) => t[1] ?? "").join("")));
  // Naziv lista i fajl povezuje relacija (r:id); redoslijed fajlova ne mora pratiti redoslijed listova.
  const ciljevi = new Map(Array.from(citaj("xl/_rels/workbook.xml.rels").matchAll(/<Relationship [^>]*>/g), ([x]) =>
    [/ Id="([^"]*)"/.exec(x)?.[1] ?? "", `xl/${(/ Target="([^"]*)"/.exec(x)?.[1] ?? "").replace(/^\/?(xl\/)?/, "")}`] as const));
  const sviListovi = Array.from(citaj("xl/workbook.xml").matchAll(/<sheet [^>]*>/g), ([x]) =>
    ({ naziv: unesc(/ name="([^"]*)"/.exec(x)?.[1] ?? ""), fajl: ciljevi.get(/ r:id="([^"]*)"/.exec(x)?.[1] ?? "") ?? "" }));
  const veze = sviListovi.filter((v) => z[v.fajl]);
  const fajlovi = Object.keys(z).filter((k) => /^xl\/worksheets\/sheet\d+\.xml$/.test(k)).sort((a, b) => parseInt(a.replace(/\D/g, ""), 10) - parseInt(b.replace(/\D/g, ""), 10));
  const listovi = veze.length ? veze : fajlovi.map((fajl, i) => ({ naziv: sviListovi[i]?.naziv ?? fajl, fajl }));
  if (!listovi.length) throw new Error("Nije Excel dokument.");
  return listovi.map(({ naziv, fajl }) => {
    const redovi: string[] = [];
    for (const r of citaj(fajl).matchAll(/<row[ >][\s\S]*?<\/row>/g)) {
      const polja: string[] = [];
      for (const c of r[0].matchAll(/<c ([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
        const atr = c[1] ?? "", tijelo = c[2] ?? "", ref = /r="([A-Z]+\d+)"/.exec(atr)?.[1] ?? "", tip = /t="(\w+)"/.exec(atr)?.[1];
        const v = /<v>([^<]*)<\/v>/.exec(tijelo)?.[1] ?? "";
        const tekst = tip === "s" ? dijeljeni[Number(v)] ?? "" : tip === "inlineStr" ? unesc(Array.from(tijelo.matchAll(/<t(?: [^>]*)?>([^<]*)<\/t>/g), (t) => t[1] ?? "").join("")) : unesc(v);
        if (ref) polja[slovo(ref) - 1] = tekst;
      }
      if (polja.some((x) => x)) redovi.push(Array.from(polja, (x) => x ?? "").join("\t"));
      if (redovi.length >= 500) break;
    }
    return `## List: ${naziv}\n${redovi.join("\n")}`;
  }).join("\n\n");
}

export const tekstFajla = (ime: string, bytes: Uint8Array): string =>
  /\.docx$/i.test(ime) ? docxTekst(bytes) : /\.xlsx$/i.test(ime) ? xlsxTekst(bytes) : /\.xls$/i.test(ime) ? xlsTekst(bytes) : /\.doc$/i.test(ime) ? docTekst(bytes) : (() => { throw new Error("Podržani su .docx, .xlsx, .xls i .doc."); })();
