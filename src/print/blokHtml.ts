import { h } from "../ui/dom";
import { glavaDokumenta, stilovani, type Blok, type Celija, type Dokument, type Par, type Tab, type Tekst } from "./blocks";

const PORAVNANJE = { l: "left", c: "center", r: "right", j: "justify" } as const;
const pt = (tw: number): string => `${tw / 20}pt`;

const tekstovi = (t: readonly Tekst[]): Node[] => t.flatMap((r): Node[] => {
  const el = h(r.sup ? "sup" : "span", {}, ...r.t.split("\n").flatMap((red, i) => (i ? [h("br"), red] : [red])));
  if (r.b) el.style.fontWeight = "700";
  if (r.i) el.style.fontStyle = "italic";
  if (r.serif) el.style.fontFamily = '"Times New Roman", Times, serif';
  if (r.u) el.style.textDecoration = "underline";
  return [el];
});

function odlomak(p: Par): HTMLElement {
  const el = h("p", {}, ...tekstovi(p.tekst));
  if (!p.tekst.length || p.tekst.every((t) => t.t === "")) el.append(h("br"));
  el.style.textAlign = PORAVNANJE[p.por ?? "l"];
  if (p.uvlaka) el.style.marginLeft = pt(p.uvlaka);
  if (p.prva) el.style.textIndent = pt(p.prva);
  if (p.poslije) el.style.marginBottom = pt(p.poslije);
  if (p.pt) el.style.fontSize = `${p.pt}pt`;
  return el;
}

function celija(c: Celija): HTMLTableCellElement {
  const td = h("td", { colSpan: c.span ?? 1, rowSpan: c.redova ?? 1 });
  if (c.logo) td.append(h("img", { src: "logo.png", alt: "", className: "logo" }));
  else {
    const sadrzaj = tekstovi(stilovani(c));
    td.append(...(c.okomito ? [h("div", { className: "ok" }, ...sadrzaj)] : sadrzaj));
  }
  td.style.textAlign = PORAVNANJE[c.por ?? "l"];
  if (c.bez) td.classList.add("bez");
  if (c.gore) td.style.verticalAlign = "top";
  if (c.dno) td.style.verticalAlign = "bottom";
  for (const s of c.dvostruko ?? "") td.style.setProperty(`border-${{ g: "top", d: "bottom", l: "left", r: "right" }[s]!}`, "1.5pt double #000");
  if (c.pt) td.style.fontSize = `${c.pt}pt`;
  return td;
}

function tabela(t: Tab): HTMLElement {
  const el = h("table", {}, h("colgroup", {}, ...t.sirine.map((w) => { const c = h("col"); c.style.width = pt(w); return c; })),
    h("tbody", {}, ...t.redovi.map((r, i) => {
      const tr = h("tr", {}, ...r.map(celija));
      const vis = t.visine?.[i] ?? t.visina;
      if (vis) tr.style.height = pt(vis);
      return tr;
    })));
  el.style.width = pt(t.sirine.reduce((a, b) => a + b, 0));
  if (t.pt) el.style.fontSize = `${t.pt}pt`;
  if (t.uvlaka) el.style.marginLeft = pt(t.uvlaka);
  if (t.isprekidano) el.classList.add("isprekidano");
  if (t.bezOkvira) el.classList.add("bezokvira");
  return el;
}

export const blok = (b: Blok): HTMLElement => (b.vrsta === "par" ? odlomak(b) : tabela(b));

// Svaka strana je poseban odjeljak (prelom strane na štampi); zaglavlje se ponavlja na svakoj.
export function htmlDokument(d: Dokument): HTMLElement[] {
  return d.strane.map((strana, i) => {
    const glava = glavaDokumenta(d, [{ t: `Stranica: ${i + 1} od ${d.strane.length}` }]);
    return h("section", { className: "dok-str" }, ...(glava ? [tabela(glava), h("p", {}, h("br"))] : []), ...strana.map(blok));
  });
}
