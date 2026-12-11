import { fmt, h, kopiraj } from "./dom";

export interface Row { readonly label: string; readonly cells: readonly (number | string)[]; readonly kind?: "sum" | "total" }

const celija = (v: number | string, dec: number): string => (typeof v === "string" ? v : fmt(v, dec));

export function tabela(naslov: string, glave: readonly string[], rows: readonly Row[], dec = 2): HTMLElement {
  const copy = h("button", { type: "button", className: "ghost" }, "Kopiraj");
  copy.onclick = () => void kopiraj(
    [glave, ...rows.map((r) => [r.label, ...r.cells.map((v) => celija(v, dec))])].map((l) => l.join("\t")).join("\n"), copy);
  const body = rows.map((r) => h("tr", { className: r.kind ?? "" },
    h("th", { scope: "row" }, r.label),
    ...r.cells.map((v) => {
      const neg = typeof v === "number" && v < -0.005;
      return h("td", { className: neg ? "neg" : typeof v === "number" && Math.abs(v) < 0.005 ? "zero" : "" }, celija(v, dec));
    })));
  return h("section", { className: "block" },
    h("div", { className: "blockhead" }, h("h3", {}, naslov), copy),
    h("div", { className: "scroll" }, h("table", {},
      h("thead", {}, h("tr", {}, ...glave.map((g) => h("th", { scope: "col" }, g)))),
      h("tbody", {}, ...body))));
}
