import { sistemi, sistemUzorak, zadano, type Sistem } from "../print/tekstDok";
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

  const sviSistemi = (): Sistem[] => sistemi(opisi());
  const spremiSisteme = (lista: readonly Sistem[]): void => {
    const patch: Record<string, string> = { t_g_sistemi: lista.map((x) => x.naziv.replace(/\|/g, "/")).join("|") };
    for (let i = 0; i < Math.max(lista.length, sviSistemi().length); i++) { patch[`t_g_sis${i}_teh`] = lista[i]?.teh ?? ""; patch[`t_g_sis${i}_pri`] = lista[i]?.pri ?? ""; }
    ctx.store.setObrazac("_", patch);
    ctx.rerender();
  };

  const crtaj = (zadani: Readonly<Record<string, string>>): void => {
    lista.replaceChildren(...gkovi.map((gk) => {
      const spremljeno = opisi()[kljuc(gk)] ?? "", def = zadani[kljuc(gk)] ?? "";
      const unos = h("textarea", { rows: 3, maxLength: 1500, value: spremljeno || def, placeholder: "Npr. sekundarne šume bukve u pojasu šuma bukve i jele na …" });
      unos.onchange = () => { const v = unos.value.trim(); ctx.store.setObrazac("_", { [kljuc(gk)]: v === def ? "" : v }); osvjezi(); };
      const sis = h("select", { ariaLabel: `Sistem gazdovanja za GK ${gk}` }, h("option", { value: "" }, "– sistem nije odabran –"), ...sviSistemi().map((x) => h("option", { value: x.naziv }, x.naziv)));
      sis.value = opisi()[`t_g_gksis_${gk}`] ?? "";
      sis.onchange = () => ctx.store.setObrazac("_", { [`t_g_gksis_${gk}`]: sis.value });
      return h("div", { className: "siroko" }, h("label", { className: "siroko" }, `GK ${gk} (${broj(gk)} odsjeka)`, unos), h("label", {}, "Sistem gazdovanja ", sis));
    }));
    osvjezi();
  };
  crtaj({});
  const sistemiEl = h("div", { className: "stack" });
  const crtajSisteme = (): void => {
    const lista = sviSistemi();
    sistemiEl.replaceChildren(...lista.map((sis, i) => {
      const sa = (p: Partial<Sistem>): void => spremiSisteme(lista.map((x, j) => (j === i ? { ...x, ...p } : x)));
      const naziv = h("input", { type: "text", maxLength: 60, value: sis.naziv });
      naziv.onchange = () => { if (naziv.value.trim()) sa({ naziv: naziv.value.trim() }); };
      const teh = h("textarea", { rows: 4, maxLength: 3000, value: sis.teh }), pri = h("textarea", { rows: 8, maxLength: 3900, value: sis.pri });
      teh.onchange = () => sa({ teh: teh.value.trim() });
      pri.onchange = () => sa({ pri: pri.value.trim() });
      const ukloni = h("button", { type: "button", className: "ghost" }, "Ukloni sistem");
      ukloni.onclick = () => spremiSisteme(lista.filter((_, j) => j !== i));
      return h("div", { className: "block stack" }, h("label", {}, "Naziv sistema ", naziv),
        h("label", { className: "siroko" }, "Sistem i tehnika gazdovanja (opis)", teh),
        h("label", { className: "siroko" }, "Princip provedene doznake (paragrafi odvojeni praznim redom)", pri), ukloni);
    }));
  };
  crtajSisteme();
  const dodaj = h("button", { type: "button", className: "primary" }, "Dodaj sistem");
  dodaj.onclick = () => spremiSisteme([...sviSistemi(), { naziv: `Sistem ${sviSistemi().length + 1}`, teh: "", pri: "" }]);
  // Opisi koji već postoje u uzorku tekstualnog dijela nude se kao početna vrijednost.
  ucitaj().then((s) => { if (!sviSistemi().length) { spremiSisteme([sistemUzorak(s)]); ctx.store.setObrazac("_", { t_g_gksis_1116: sistemUzorak(s).naziv }); } return s; })
    .then((s) => crtaj(Object.fromEntries(Object.entries(zadano(s, "5/2", "", gkovi)).filter(([k, v]) => k.startsWith("t_g_gk_") && !v.startsWith("[")))))
    .catch(() => { /* bez uzorka se opisi samo upisuju ručno */ });

  return h("div", { className: "stack" },
    h("p", { className: "note" }, "Postavke se pamte u ovom pregledniku i ulaze u sve odjele (uključene su u sigurnosnu kopiju)."),
    h("section", { className: "block" }, h("h3", {}, "Gazdinske klase"),
      h("p", { className: "note" }, "Upiši opis jednom za svaku gazdinsku klasu (dio rečenice poslije „tj.“). U Tekstualnom dijelu se opis ispisuje sam, prema klasi odsjeka."),
      traka, h("div", { className: "forma" }, lista)),
    h("section", { className: "block" }, h("h3", {}, "Sistemi gazdovanja"),
      h("p", { className: "note" }, "Opis sistema i princip doznake upiši jednom. Sistem se veže za gazdinsku klasu (gore) i sam ulazi u Tekstualni dio: „Sistem gospodarenja“, „Sistem i tehnika gazdovanja“ i „Princip provedene doznake“."),
      sistemiEl, dodaj));
}
