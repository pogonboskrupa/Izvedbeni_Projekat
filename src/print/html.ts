// Isti obrazac kao u docx.ts, za direktnu štampu iz preglednika.
import { h } from "../ui/dom";
import type { Obrazac, PrintRow, Sekcija } from "./model";

const KLASE = ["6-10", "11-20", "21-30", "31-50", "51-80", "81 i..."];
const td = (text: string, className = "", colSpan = 1): HTMLTableCellElement => h("td", { className, colSpan }, text);
const tr = (...cells: HTMLTableCellElement[]): HTMLTableRowElement => h("tr", {}, ...cells);
const prazan = (): HTMLTableRowElement => tr(td("", "bez", 9));

const zaglavlje = (): HTMLTableRowElement[] => [
  tr(td("VRSTA", "b c nb"), td("D E B LJ I N S K E \u00a0\u00a0 K L A S E", "b c", 6), td("", "nb"), td("", "nb")),
  tr(td("DRVETA", "b c nt nb"), ...KLASE.map((k) => td(k, "b c")), td("UKUPNO", "b c nt nb"), td("1/ha", "b c nt nb")),
  tr(td("", "nt"), td("m³ NA CIJELOJ POVRŠINI", "b c", 6), td("", "nt"), td("", "nt")),
  tr(...Array.from({ length: 9 }, (_, i) => td(String(i + 1), "b c"))),
];
const redPodataka = (r: PrintRow): HTMLTableRowElement => {
  const suma = r.kind === "suma" ? " suma" : "";
  return tr(td(r.label, `b${suma}`), ...r.cells.map((v, i) => td(v, `r${suma}${r.kind === "ukupno" || i >= 6 ? " b" : ""}`)));
};
const sekcija = (s: Sekcija): HTMLTableRowElement[] =>
  [prazan(), tr(td("", "bez"), td(s.naslov, "b naslov", 5), td("", "bez", 3)), ...s.redovi.map(redPodataka)];

const tabela = (rows: HTMLTableRowElement[]): HTMLTableElement => h("table", {},
  h("colgroup", {}, ...Array.from({ length: 9 }, (_, i) => h("col", { className: i === 0 ? "prva" : "ostale" }))),
  h("tbody", {}, ...rows));

export function htmlObrazac(o: Obrazac): HTMLElement[] {
  const [prva, druga] = o.strane;
  const info = o.info.map(([label, value], i) => tr(
    td(label, "b siva", 5), td(value, `b siva ${i === 1 || i === 2 ? "tamnija" : "svijetla"}${i < 2 ? "" : " c"}`, 3), td("", "siva")));
  return [
    h("section", { className: "strana" }, tabela([...info, prazan(), tr(td("TABELARNI PREGLED", "bez b c", 9)),
      tr(td("DOZNAČENE MASE I OSTALIH TAKSACIONIH ELEMENATA", "bez b c", 9)), ...zaglavlje(), ...prva.flatMap(sekcija)])),
    h("section", { className: "strana" }, tabela([...zaglavlje(), ...druga.flatMap(sekcija).slice(1)])),
  ];
}
