import { NAZIV_GRUPE, SORTIMENTI, cijenaKljuc } from "../calc/omjer";
import { parseBroj } from "../parse";
import { GRUPE, type Cijena } from "../types";
import type { Ctx } from "./context";
import { fmt, h } from "./dom";

export function cijeneView(ctx: Ctx): HTMLElement {
  const polje = (key: string, field: keyof Cijena, label: string): HTMLElement => {
    const v = ctx.store.cjenovnik()[key]?.[field];
    const input = h("input", { id: `c-${key}-${field}`, inputMode: "decimal", value: v == null ? "" : fmt(v), ariaLabel: label });
    input.onchange = () => {
      const n = input.value.trim() === "" ? null : parseBroj(input.value);
      const neispravno = input.value.trim() !== "" && n === null;
      input.classList.toggle("bad", neispravno);
      if (neispravno) return ctx.toast(`"${input.value}" nije cijena.`);
      const cj = ctx.store.cjenovnik();
      ctx.store.setCjenovnik({ ...cj, [key]: { ...cj[key]!, [field]: n } });
    };
    return h("td", {}, input);
  };
  const reset = h("button", { type: "button", className: "ghost" }, "Vrati početne cijene");
  reset.onclick = () => {
    if (reset.dataset.potvrda !== "1") { reset.dataset.potvrda = "1"; reset.textContent = "Klikni još jednom za vraćanje"; return; }
    ctx.store.setCjenovnik(ctx.store.pocetniCjenovnik());
    ctx.rerender();
  };
  return h("div", { className: "stack" },
    h("p", { className: "note" }, "Cijene u KM/m³, iz fajla s elaboratom. Prazno polje znači da cijena nije poznata."), reset,
    h("div", { className: "cards" }, ...GRUPE.map((g) => h("section", { className: "block" }, h("h3", {}, NAZIV_GRUPE[g]),
      h("div", { className: "scroll" }, h("table", { className: "unos omjer" },
        h("thead", {}, h("tr", {}, h("th", {}, "Sortiment"), h("th", {}, "Prodajna"), h("th", {}, "Na panju"))),
        h("tbody", {}, ...SORTIMENTI[g].map((s) => {
          const key = cijenaKljuc(g, s.id);
          return h("tr", {}, h("th", { scope: "row" }, s.naziv), polje(key, "prodaja", `${s.naziv} prodajna`), polje(key, "panj", `${s.naziv} na panju`));
        }))))))));
}
