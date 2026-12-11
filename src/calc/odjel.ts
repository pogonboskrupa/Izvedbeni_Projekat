import { GRUPE, type Cjenovnik, type Grupa, type OdsjekState } from "../types";
import { izracunajOmjer, type Omjer } from "./omjer";
import { doznakaPoGrupi, type Taksacija } from "./taksacija";

export interface OdjelZbir {
  readonly unos: OdsjekState["omjer"];
  readonly doznaka: Record<Grupa, number>;
  readonly omjer: Omjer;
}

// Zbir sortimenata i doznake svih odsjeka odjela: osnova za omjer, zapisnik i prihod na nivou odjela.
export function zbrojiOdjel(stavke: readonly { readonly s: OdsjekState; readonly t: Taksacija }[], cjenovnik: Cjenovnik): OdjelZbir {
  const doznaka: Record<Grupa, number> = { cet: 0, buk: 0, plem: 0, hrast: 0 };
  const unos = { cet: {}, buk: {}, plem: {}, hrast: {} } as Record<Grupa, Record<string, number>>;
  for (const { s, t } of stavke) {
    const d = doznakaPoGrupi(t.redovi);
    for (const g of GRUPE) {
      doznaka[g] += d[g];
      for (const [id, q] of Object.entries(s.omjer[g])) unos[g][id] = (unos[g][id] ?? 0) + q;
    }
  }
  return { unos, doznaka, omjer: izracunajOmjer(unos, doznaka, cjenovnik) };
}
