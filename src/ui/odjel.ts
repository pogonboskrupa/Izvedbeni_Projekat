import { zbrojiOdjel, type OdjelZbir } from "../calc/odjel";
import type { Taksacija } from "../calc/taksacija";
import { odsjekId, type Odsjek, type OdsjekState } from "../types";
import { omjerZa, stanje, taksacijaZa, type Ctx } from "./context";
import type { Omjer } from "../calc/omjer";

export interface Stavka { readonly o: Odsjek; readonly s: OdsjekState; readonly t: Taksacija; readonly om: Omjer; readonly id: string }

export const stavkeOdjela = (ctx: Ctx): Stavka[] => ctx.data.odsjeci
  .filter((o) => o.gjBr === ctx.odsjek.gjBr && o.odjel === ctx.odsjek.odjel)
  .sort((a, b) => a.odsjek - b.odsjek)
  .map((o) => {
    const c: Ctx = { ...ctx, odsjek: o };
    return { o, s: stanje(c), t: taksacijaZa(ctx.data, o, stanje(c)), om: omjerZa(c), id: odsjekId(o) };
  });

export const zbirOdjela = (ctx: Ctx, stavke: readonly Stavka[]): OdjelZbir => zbrojiOdjel(stavke, ctx.store.cjenovnik());
export const kljucOdjela = (o: Odsjek): string => `${o.gjBr}_${o.odjel.replace(/\//g, "~")}`;
