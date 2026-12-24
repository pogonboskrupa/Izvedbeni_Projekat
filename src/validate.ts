import { SVE_VRSTE, nule } from "./calc/vals";
import { SORTIMENTI, cijenaKljuc, prazanCjenovnik } from "./calc/omjer";
import { GRUPE, defaultState, type Cjenovnik, type Elaborat, type Obrasci, type OdsjekState, type PoVrstama } from "./types";

// Uvezeni JSON i podaci iz baze su nepouzdani: preuzimaju se samo poznati ključevi i konačni nenegativni brojevi.
const obj = (x: unknown): Record<string, unknown> =>
  typeof x === "object" && x !== null && !Array.isArray(x) ? (x as Record<string, unknown>) : {};
const broj = (x: unknown): number | null => (typeof x === "number" && Number.isFinite(x) && x >= 0 ? x : null);

const poVrstama = (x: unknown): PoVrstama => {
  const m = obj(x);
  return Object.fromEntries(SVE_VRSTE.filter((v) => Array.isArray(m[v])).map((v) => {
    const arr = m[v] as unknown[];
    return [v, nule().map((_, i) => broj(arr[i]) ?? 0)];
  }));
};

export function parseState(x: unknown): OdsjekState {
  const m = obj(x), d = defaultState(), om = obj(m.omjer);
  const omjer = { ...d.omjer };
  for (const g of GRUPE) {
    const src = obj(om[g]);
    omjer[g] = Object.fromEntries(SORTIMENTI[g].flatMap((s) => {
      const q = broj(src[s.id]);
      return q === null ? [] : [[s.id, q] as const];
    }));
  }
  return {
    povrsina: ((p) => (p !== null && p > 0 ? p : null))(broj(m.povrsina)), godine: Math.min(30, Math.round(broj(m.godine) ?? d.godine)),
    prirastZaSve: typeof m.prirastZaSve === "boolean" ? m.prirastZaSve : d.prirastZaSve,
    doznaka: poVrstama(m.doznaka), stabla: poVrstama(m.stabla), omjer, updatedAt: broj(m.updatedAt) ?? 0,
    izvor: m.izvor === "rucno" ? "rucno" : "elaborat", rucno: { v: poVrstama(obj(m.rucno).v), n: poVrstama(obj(m.rucno).n) },
    sistem: typeof m.sistem === "string" ? m.sistem.slice(0, 60) : null,
  };
}

export function parseCjenovnik(x: unknown, base: Cjenovnik = prazanCjenovnik()): Cjenovnik {
  const m = obj(x);
  return Object.fromEntries(GRUPE.flatMap((g) => SORTIMENTI[g].map((s) => {
    const k = cijenaKljuc(g, s.id), c = m[k];
    return [k, c === undefined ? base[k]! : { prodaja: broj(obj(c).prodaja), panj: broj(obj(c).panj) }] as const;
  })));
}

// Stari zapis ima jedan cjenovnik (čuva se pod ključem ""), novi po godinama.
export function parseCjenovnici(x: unknown, base?: Cjenovnik): Record<string, Cjenovnik> {
  const m = obj(x), poGodini = Object.entries(obj(m.cjenovnici)).filter(([g]) => /^(20\d\d)?$/.test(g));
  return Object.fromEntries([...(m.cjenovnik ? [["", m.cjenovnik] as const] : []), ...poGodini].map(([g, c]) => [g, parseCjenovnik(c, base)]));
}

const klase = (x: unknown): boolean => Array.isArray(x) && x.length === 7 && x.every((v) => typeof v === "number" && Number.isFinite(v));
const mapaKlasa = (x: unknown): boolean => Object.values(obj(x)).every(klase);

// Fajl s elaboratom bira korisnik; provjerava se oblik da pogrešan fajl ne sruši račun.
export function parseElaborat(text: string): Elaborat {
  const m = obj(JSON.parse(text));
  const ok = Array.isArray(m.odsjeci) && m.odsjeci.length > 0 && m.odsjeci.every((x) => {
    const o = obj(x);
    return [o.gjBr, o.odsjek, o.povrsina, o.gk].every((v) => typeof v === "number") && typeof o.gj === "string" && typeof o.odjel === "string" && mapaKlasa(o.v) && mapaKlasa(o.n);
  }) && Object.values(obj(m.prirast)).every(mapaKlasa) && Object.values(obj(m.normale)).every((n) => mapaKlasa(obj(n).vrste));
  if (!ok) throw new Error("Ovo nije fajl s elaboratom (elaborat.json).");
  return { ...(m as unknown as Elaborat), cjenovnik: parseCjenovnik(m.cjenovnik) };
}

const OBRAZAC_KLJUC = /^(_|\d+_[\d~A-Za-z-]+)$/, POLJE_KLJUC = /^[a-zA-Z0-9_]{1,32}$/;
export function parseObrasci(x: unknown): Obrasci {
  return Object.fromEntries(Object.entries(obj(x)).filter(([k]) => OBRAZAC_KLJUC.test(k)).slice(0, 5000).map(([k, o]) => [k,
    Object.fromEntries(Object.entries(obj(o)).filter(([f, v]) => POLJE_KLJUC.test(f) && typeof v === "string").slice(0, 400).map(([f, v]) => [f, (v as string).slice(0, 4000)]))]));
}

export const ID_RE = /^\d+_[\d~A-Za-z-]+_\d+_[\d.]+$/;
export function parseBackup(text: string): { projekti: Record<string, OdsjekState>; cjenovnici: Record<string, Cjenovnik>; obrasci: Obrasci } {
  const m = obj(JSON.parse(text));
  if (m.version !== 1) throw new Error("Fajl nije kopija iz ove aplikacije.");
  const projekti = Object.fromEntries(Object.entries(obj(m.projekti)).filter(([k]) => ID_RE.test(k)).map(([k, v]) => [k, parseState(v)]));
  return { projekti, cjenovnici: parseCjenovnici(m), obrasci: parseObrasci(m.obrasci) };
}
