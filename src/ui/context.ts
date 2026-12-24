import { normalaGk } from "../calc/gazdinskeKlase";
import { izracunajOmjer, type Omjer } from "../calc/omjer";
import { doznakaPoGrupi, izracunaj, type Taksacija } from "../calc/taksacija";
import type { Store } from "../store";
import type { Cjenovnik, Elaborat, Odsjek, OdsjekState } from "../types";
import { odsjekId } from "../types";

export interface Ctx {
  readonly data: Elaborat;
  readonly store: Store;
  readonly odsjek: Odsjek;
  readonly toast: (msg: string) => void;
  readonly rerender: () => void;
  readonly idi: (tab: string) => void; // otvara karticu po nazivu
}

export const taksacijaZa = (data: Elaborat, o: Odsjek, s: OdsjekState): Taksacija =>
  izracunaj(o, s, data.prirast[`${o.gjBr}|${o.gk}`], data.normale[String(o.gk)] ?? normalaGk(o.gk));

export const omjerZa = (ctx: Ctx): Omjer => {
  const s = ctx.store.get(odsjekId(ctx.odsjek));
  return izracunajOmjer(s.omjer, doznakaPoGrupi(taksacijaZa(ctx.data, ctx.odsjek, s).redovi), cijeneOdjela(ctx));
};
export const kljucOdjela = (o: Odsjek): string => `${o.gjBr}_${o.odjel.replace(/\//g, "~")}`;
export const godinaOdjela = (ctx: Ctx): string => ctx.store.godinaCjenovnika(kljucOdjela(ctx.odsjek));
export const cijeneOdjela = (ctx: Ctx): Cjenovnik => ctx.store.cjenovnik(godinaOdjela(ctx));
export const stanje = (ctx: Ctx): OdsjekState => ctx.store.get(odsjekId(ctx.odsjek));
export const izmijeni = (ctx: Ctx, f: (s: OdsjekState) => OdsjekState): void =>
  ctx.store.set(odsjekId(ctx.odsjek), f(stanje(ctx)));

export const upozorenja = (list: readonly string[]): HTMLElement => {
  const box = document.createElement("ul");
  box.className = list.length ? "warn" : "warn ok";
  for (const msg of list.length ? list : ["Kontrole su prošle."]) box.appendChild(document.createElement("li")).textContent = msg;
  return box;
};
