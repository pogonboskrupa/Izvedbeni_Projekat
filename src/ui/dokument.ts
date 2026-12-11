import { preuzmi } from "../download";
import type { Dokument } from "../print/blocks";
import { htmlDokument } from "../print/blokHtml";
import { wordBlob } from "../print/blokDocx";
import type { Polja } from "../print/polja";
import { h } from "./dom";
import type { Ctx } from "./context";
import { kljucOdjela } from "./odjel";

const GLOBALNA = new Set(["clan1", "clan2", "clan3", "prisutan", "odluka", "obnova", "mjere", "izvlacenje", "projektant", "direktor", "mjesto", "doznacio1", "doznacio2"]);

// Polja obrasca se čuvaju po odjelu; lični i stalni podaci (komisija, direktor, tekst mjera) jednom za sve odjele.
export function poljaObrasca(ctx: Ctx): { polja: () => Polja; postavi: (ime: string, v: string) => void } {
  const kljuc = kljucOdjela(ctx.odsjek);
  return {
    polja: () => ({ ...ctx.store.obrazac("_"), ...ctx.store.obrazac(kljuc) }),
    postavi: (ime, v) => ctx.store.setObrazac(GLOBALNA.has(ime) || ime.startsWith("t_g_") ? "_" : kljuc, { [ime]: v }),
  };
}

export interface PoljeOpis { readonly ime: string; readonly naslov: string; readonly tip?: "tekst" | "dugo" | "izbor"; readonly opcije?: readonly string[]; readonly pomoc?: string }

export function formaPolja(opisi: readonly PoljeOpis[], p: ReturnType<typeof poljaObrasca>, osvjezi: () => void): HTMLElement[] {
  return opisi.map((o) => {
    const trenutno = p.polja()[o.ime] ?? "";
    const unos: HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement = o.tip === "izbor"
      ? Object.assign(h("select", { id: `p-${o.ime}` }, ...(o.opcije ?? []).map((x) => h("option", { value: x }, x))), { value: trenutno || o.opcije?.[0] || "" })
      : o.tip === "dugo" ? h("textarea", { id: `p-${o.ime}`, rows: 3, value: trenutno, maxLength: 600 })
        : h("input", { id: `p-${o.ime}`, type: "text", value: trenutno, maxLength: 200, placeholder: o.pomoc ?? "" });
    unos.onchange = () => { p.postavi(o.ime, unos.value); osvjezi(); };
    const l = h("label", { className: o.tip === "dugo" ? "siroko" : "" }, o.naslov, unos);
    return l;
  });
}

const stampajDokument = (d: Dokument): void => {
  document.getElementById("print")!.replaceChildren(...htmlDokument(d));
  document.body.classList.add("printing");
  addEventListener("afterprint", () => document.body.classList.remove("printing"), { once: true });
  print();
};

// Dugmad Štampaj/Word i živi pregled istog dokumenta (isti model se crta za ekran, štampu i Word).
export function dokumentAkcije(ctx: Ctx, napravi: () => Dokument, nazivFajla: string): { akcije: HTMLElement; pregled: HTMLElement; osvjezi: () => void } {
  const pregled = h("div", { className: "dok-pregled" });
  const osvjezi = (): void => {
    try { pregled.replaceChildren(...htmlDokument(napravi())); } catch (e) { pregled.replaceChildren(h("p", { className: "note" }, `Pregled nije uspio: ${e instanceof Error ? e.message : String(e)}`)); }
  };
  const stampaj = h("button", { type: "button", className: "primary" }, "Štampaj");
  stampaj.onclick = () => { try { stampajDokument(napravi()); } catch { ctx.toast("Štampa nije uspjela."); } };
  const word = h("button", { type: "button", className: "ghost" }, "Preuzmi Word");
  word.onclick = async () => {
    word.disabled = true;
    try { preuzmi(nazivFajla, await wordBlob(napravi())); } catch { ctx.toast("Word fajl nije napravljen. Pokušaj ponovo."); } finally { word.disabled = false; }
  };
  osvjezi();
  return { akcije: h("span", {}, word, " ", stampaj), pregled, osvjezi };
}

export const imeFajla = (vrsta: string, ctx: Ctx): string => `${vrsta} GJ${ctx.odsjek.gjBr} odjel ${ctx.odsjek.odjel.replace(/\//g, "-")}.docx`;
