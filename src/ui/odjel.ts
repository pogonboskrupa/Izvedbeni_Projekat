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

// Prije štampe: odsjek koji ima zalihu u elaboratu, a nema unos, ne ulazi u zbir odjela – to treba biti vidljivo.
export function odjelUpozorenja(stavke: readonly Stavka[], uzmiOmjer: boolean): HTMLElement {
  const poruke = stavke.flatMap(({ o, t, s }) => {
    const ime = stavke.length === 1 ? "Odjel" : `Odsjek ${String(o.odsjek).padStart(2, "0")}`;
    const zaliha = t.redovi.reduce((a, r) => a + r.b.reduce((x, y) => x + y, 0), 0);
    const doznaka = t.redovi.reduce((a, r) => a + r.c.reduce((x, y) => x + y, 0), 0);
    const omjer = Object.values(s.omjer).reduce((a, g) => a + Object.values(g).reduce((x, y) => x + y, 0), 0);
    if (zaliha <= 0) return [];
    if (doznaka <= 0) return [`${ime}: nema unesene doznake (Taksacioni podaci), ne ulazi u zbir odjela.`];
    return uzmiOmjer && omjer <= 0 ? [`${ime}: nema unesenog omjera sortimenata.`] : [];
  });
  const ul = document.createElement("ul");
  ul.className = "warn";
  ul.hidden = poruke.length === 0;
  for (const m of poruke) ul.appendChild(document.createElement("li")).textContent = m;
  return ul;
}
