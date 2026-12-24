import type { Cjenovnik, Obrasci, Obrazac, OdsjekState } from "./types";
import { defaultState } from "./types";
import { ID_RE, parseCjenovnik, parseObrasci, parseState } from "./validate";

export interface Store {
  get(id: string): OdsjekState;
  set(id: string, s: OdsjekState): void;
  cjenovnik(): Cjenovnik;
  setCjenovnik(c: Cjenovnik): void;
  pocetniCjenovnik(): Cjenovnik;
  obrazac(kljuc: string): Obrazac;
  postavke(): Obrazac; // zajedničke postavke (t_g_*) za objavu u data/postavke.json
  setObrazac(kljuc: string, patch: Obrazac): void;
  naIzmjenu(f: () => void): void; // poziva se nakon svakog spremanja
  backup(): string;
  restore(projekti: Record<string, OdsjekState>, cjenovnik: Cjenovnik | null, obrasci?: Obrasci): void;
}
interface Snapshot { readonly projekti: Readonly<Record<string, OdsjekState>>; readonly cjenovnik: Cjenovnik | null; readonly obrasci: Obrasci }

const LS = "izvedbeni.v1";

function read(base: Cjenovnik): Snapshot {
  try {
    const raw = JSON.parse(localStorage.getItem(LS) ?? "{}") as { projekti?: Record<string, unknown>; cjenovnik?: unknown; obrasci?: unknown };
    return {
      projekti: Object.fromEntries(Object.entries(raw.projekti ?? {}).filter(([k]) => ID_RE.test(k)).map(([k, v]) => [k, parseState(v)])),
      cjenovnik: raw.cjenovnik ? parseCjenovnik(raw.cjenovnik, base) : null,
      obrasci: parseObrasci(raw.obrasci),
    };
  } catch {
    return { projekti: {}, cjenovnik: null, obrasci: {} };
  }
}

export function createStore(base: Cjenovnik, onStatus: (msg: string) => void, objavljeno: Obrazac = {}): Store {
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
  const set = (id: string, s: OdsjekState): void => {
    snap = { ...snap, projekti: { ...snap.projekti, [id]: { ...s, updatedAt: Date.now() } } };
    save();
  };
  const lokalno = (kljuc: string): Obrazac => snap.obrasci[kljuc] ?? {};
  // Objavljene postavke (postavke.json uz aplikaciju) vrijede za sve; ono što je upisano u ovom pregledniku ima prednost.
  const obrazac = (kljuc: string): Obrazac => (kljuc === "_"
    ? { ...objavljeno, ...Object.fromEntries(Object.entries(lokalno("_")).filter(([, v]) => v !== "")) }
    : lokalno(kljuc));
  const setObrazac = (kljuc: string, patch: Obrazac): void => {
    snap = { ...snap, obrasci: { ...snap.obrasci, [kljuc]: Object.fromEntries(Object.entries({ ...lokalno(kljuc), ...patch }).filter(([, v]) => v !== "")) } };
    save();
  };
  const setCjenovnik = (c: Cjenovnik): void => { snap = { ...snap, cjenovnik: c }; save(); };
  const cjenovnik = (): Cjenovnik => snap.cjenovnik ?? base;
  onStatus("Unos se sprema u ovom pregledniku");
  return {
    get: (id) => snap.projekti[id] ?? defaultState(),
    set, setCjenovnik, cjenovnik, obrazac, setObrazac,
    postavke: () => Object.fromEntries(Object.entries(obrazac("_")).filter(([k, v]) => k.startsWith("t_g_") && v !== "")),
    naIzmjenu: (f) => { javi = f; },
    pocetniCjenovnik: () => base,
    backup: () => JSON.stringify({ version: 1, projekti: snap.projekti, cjenovnik: cjenovnik(), obrasci: snap.obrasci }, null, 1),
    restore: (projekti, cj, obrasci = {}) => {
      Object.entries(projekti).forEach(([id, s]) => set(id, s));
      Object.entries(obrasci).forEach(([k, o]) => setObrazac(k, o));
      if (cj) setCjenovnik(cj);
    },
  };
}
