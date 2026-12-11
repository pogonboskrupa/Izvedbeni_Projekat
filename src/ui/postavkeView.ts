import { zadano } from "../print/tekstDok";
import type { Ctx } from "./context";
import { h } from "./dom";
import { ucitaj } from "./tekstView";

// Isti ključ kao u tabu Tekstualni dio: opis upisan ovdje ulazi u tekst svakog odjela te gazdinske klase.
const kljuc = (gk: number): string => `t_g_gk_${gk}`;

export function postavkeView(ctx: Ctx): HTMLElement {
  const gkovi = [...new Set(ctx.data.odsjeci.map((o) => o.gk))].sort((a, b) => a - b);
  const broj = (gk: number): number => ctx.data.odsjeci.filter((o) => o.gk === gk).length;
  const opisi = (): Readonly<Record<string, string>> => ctx.store.obrazac("_");
  const lista = h("div", { className: "stack" });
  const traka = h("p", { className: "note" });
  const unesenih = (): number => gkovi.filter((g) => (opisi()[kljuc(g)] ?? "").trim() !== "").length;
  const osvjezi = (): void => { traka.textContent = `Opis je unesen za ${unesenih()} od ${gkovi.length} gazdinskih klasa.`; };

  const crtaj = (zadani: Readonly<Record<string, string>>): void => {
    lista.replaceChildren(...gkovi.map((gk) => {
      const spremljeno = opisi()[kljuc(gk)] ?? "", def = zadani[kljuc(gk)] ?? "";
      const unos = h("textarea", { rows: 3, maxLength: 1500, value: spremljeno || def, placeholder: "Npr. sekundarne šume bukve u pojasu šuma bukve i jele na …" });
      unos.onchange = () => { const v = unos.value.trim(); ctx.store.setObrazac("_", { [kljuc(gk)]: v === def ? "" : v }); osvjezi(); };
      return h("label", { className: "siroko" }, `GK ${gk} (${broj(gk)} odsjeka)`, unos);
    }));
    osvjezi();
  };
  crtaj({});
  // Opisi koji već postoje u uzorku tekstualnog dijela nude se kao početna vrijednost.
  ucitaj().then((s) => crtaj(Object.fromEntries(Object.entries(zadano(s, "5/2", "", gkovi)).filter(([k, v]) => k.startsWith("t_g_gk_") && !v.startsWith("[")))))
    .catch(() => { /* bez uzorka se opisi samo upisuju ručno */ });

  return h("div", { className: "stack" },
    h("p", { className: "note" }, "Postavke se pamte u ovom pregledniku i ulaze u sve odjele (uključene su u sigurnosnu kopiju)."),
    h("section", { className: "block" }, h("h3", {}, "Gazdinske klase"),
      h("p", { className: "note" }, "Upiši opis jednom za svaku gazdinsku klasu (dio rečenice poslije „tj.“). U Tekstualnom dijelu se opis ispisuje sam, prema klasi odsjeka."),
      traka, h("div", { className: "forma" }, lista)));
}
