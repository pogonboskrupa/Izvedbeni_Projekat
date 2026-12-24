import type { Cjenovnik, Obrasci, Obrazac, OdsjekState } from "./types";
import { defaultState } from "./types";
import { ID_RE, parseCjenovnici, parseObrasci, parseState } from "./validate";

export interface Store {
  get(id: string): OdsjekState;
  set(id: string, s: OdsjekState): void;
  cjenovnik(godina: string): Cjenovnik;
  setCjenovnik(godina: string, c: Cjenovnik): void;
  pocetniCjenovnik(godina: string): Cjenovnik;
  godinaCjenovnika(kljuc: string): string; // cjenovnik po kojem se radi odjel
  obrazac(kljuc: string): Obrazac;
  postavke(): Obrazac; // zajedničke postavke (t_g_*) za objavu u data/postavke.json
  setObrazac(kljuc: string, patch: Obrazac): void;
  naIzmjenu(f: () => void): void; // poziva se nakon svakog spremanja
  backup(): string;
  restore(k: Kopija): void;
}
// Cijene mijenjane u aplikaciji, po godini cjenovnika. Ključ "" je unos iz vremena kad je postojao samo jedan cjenovnik (vrijedi za najstariju godinu).
type Cjenovnici = Readonly<Record<string, Cjenovnik>>;
export interface Kopija { readonly projekti: Readonly<Record<string, OdsjekState>>; readonly cjenovnici: Cjenovnici; readonly obrasci: Obrasci }
export interface IzvorCijena { readonly raspon: () => { readonly prva: string; readonly zadnja: string }; readonly osnovne: (godina: string) => Cjenovnik }
export const POLJE_GODINE = "cj_god";

const odjelOd = (id: string): string => id.split("_").slice(0, 2).join("_");
const imaUnos = (s: OdsjekState): boolean => [...Object.values(s.doznaka).flat(), ...Object.values(s.omjer).flatMap((g) => Object.values(g))].some((x) => x > 0);

const LS = "izvedbeni.v1";

function read(base: Cjenovnik): Kopija {
  try {
    const raw = JSON.parse(localStorage.getItem(LS) ?? "{}") as { projekti?: Record<string, unknown>; cjenovnik?: unknown; cjenovnici?: unknown; obrasci?: unknown };
    return {
      projekti: Object.fromEntries(Object.entries(raw.projekti ?? {}).filter(([k]) => ID_RE.test(k)).map(([k, v]) => [k, parseState(v)])),
      cjenovnici: parseCjenovnici(raw, base),
      obrasci: parseObrasci(raw.obrasci),
    };
  } catch {
    return { projekti: {}, cjenovnici: {}, obrasci: {} };
  }
}

export function createStore(base: Cjenovnik, onStatus: (msg: string) => void, objavljeno: Obrazac = {},
  cijene: IzvorCijena = { raspon: () => ({ prva: "", zadnja: "" }), osnovne: () => base }): Store {
  let snap = read(base);
  let javi: () => void = () => {};
  const save = (): void => {
    javi();
    try {
      localStorage.setItem(LS, JSON.stringify(snap));
      onStatus("Spremljeno u ovom pregledniku");
    } catch {
      onStatus("Preglednik ne dozvoljava spremanje. Preuzmi kopiju.");
    }
  };
  const odjelImaUnos = (kljuc: string): boolean => Object.entries(snap.projekti).some(([id, s]) => odjelOd(id) === kljuc && imaUnos(s));
  const godinaCjenovnika = (kljuc: string): string => {
    const { prva, zadnja } = cijene.raspon();
    return snap.obrasci[kljuc]?.[POLJE_GODINE] ?? (odjelImaUnos(kljuc) ? prva : zadnja);
  };
  const upisiPolja = (kljuc: string, patch: Obrazac): void => {
    snap = { ...snap, obrasci: { ...snap.obrasci, [kljuc]: Object.fromEntries(Object.entries({ ...snap.obrasci[kljuc], ...patch }).filter(([, v]) => v !== "")) } };
  };
  const set = (id: string, s: OdsjekState): void => {
    const kljuc = odjelOd(id), prije = odjelImaUnos(kljuc), godina = godinaCjenovnika(kljuc);
    snap = { ...snap, projekti: { ...snap.projekti, [id]: { ...s, updatedAt: Date.now() } } };
    // Godina se veže za odjel prvim unosom, da kasniji cjenovnik ne promijeni iznose gotovog projekta; prazan odjel je opet slobodan.
    if (odjelImaUnos(kljuc) && godina) upisiPolja(kljuc, { [POLJE_GODINE]: godina });
    else if (prije) upisiPolja(kljuc, { [POLJE_GODINE]: "" });
    save();
  };
  const lokalno = (kljuc: string): Obrazac => snap.obrasci[kljuc] ?? {};
  // Objavljene postavke (postavke.json uz aplikaciju) vrijede za sve; ono što je upisano u ovom pregledniku ima prednost.
  const obrazac = (kljuc: string): Obrazac => (kljuc === "_"
    ? { ...objavljeno, ...Object.fromEntries(Object.entries(lokalno("_")).filter(([, v]) => v !== "")) }
    : lokalno(kljuc));
  const setObrazac = (kljuc: string, patch: Obrazac): void => {
    upisiPolja(kljuc, patch);
    save();
  };
  const cjenovnik = (godina: string): Cjenovnik => snap.cjenovnici[godina] ?? (godina === cijene.raspon().prva ? snap.cjenovnici[""] : undefined) ?? cijene.osnovne(godina);
  const setCjenovnik = (godina: string, c: Cjenovnik): void => {
    const osnovne = cijene.osnovne(godina), isto = Object.keys(osnovne).every((k) => osnovne[k]!.prodaja === c[k]?.prodaja && osnovne[k]!.panj === c[k]?.panj);
    // Cijene iste kao objavljene se ne čuvaju: inače kasnija ispravka cjenovnika ne bi stigla do njih.
    snap = { ...snap, cjenovnici: { ...Object.fromEntries(Object.entries(snap.cjenovnici).filter(([g]) => g !== godina && !(g === "" && godina === cijene.raspon().prva))), ...(isto ? {} : { [godina]: c }) } };
    save();
  };
  onStatus("Unos se sprema u ovom pregledniku");
  return {
    get: (id) => snap.projekti[id] ?? defaultState(),
    set, setCjenovnik, cjenovnik, godinaCjenovnika, obrazac, setObrazac,
    postavke: () => Object.fromEntries(Object.entries(obrazac("_")).filter(([k, v]) => k.startsWith("t_g_") && v !== "")),
    naIzmjenu: (f) => { javi = f; },
    pocetniCjenovnik: cijene.osnovne,
    backup: () => JSON.stringify({ version: 1, ...snap }, null, 1),
    restore: (k) => {
      const { prva } = cijene.raspon();
      // Kopija bez godine je iz vremena najstarijeg cjenovnika.
      const godine = prva ? Object.fromEntries(Object.entries(k.projekti).filter(([, s]) => imaUnos(s)).map(([id]) => [odjelOd(id), { [POLJE_GODINE]: prva }])) : {};
      snap = { ...snap, projekti: { ...snap.projekti, ...k.projekti } };
      for (const izvor of [godine, k.obrasci]) Object.entries(izvor).forEach(([kljuc, o]) => upisiPolja(kljuc, o));
      Object.entries(k.cjenovnici).forEach(([g, c]) => setCjenovnik(g || prva, c));
      save();
    },
  };
}
