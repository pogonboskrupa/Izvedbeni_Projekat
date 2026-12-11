import type { Cjenovnik, OdsjekState } from "./types";
import { defaultState } from "./types";
import { ID_RE, parseCjenovnik, parseState } from "./validate";

export interface Store {
  get(id: string): OdsjekState;
  set(id: string, s: OdsjekState): void;
  cjenovnik(): Cjenovnik;
  setCjenovnik(c: Cjenovnik): void;
  pocetniCjenovnik(): Cjenovnik;
  backup(): string;
  restore(projekti: Record<string, OdsjekState>, cjenovnik: Cjenovnik | null): void;
}
interface Snapshot { readonly projekti: Readonly<Record<string, OdsjekState>>; readonly cjenovnik: Cjenovnik | null }

const LS = "izvedbeni.v1";

function read(base: Cjenovnik): Snapshot {
  try {
    const raw = JSON.parse(localStorage.getItem(LS) ?? "{}") as { projekti?: Record<string, unknown>; cjenovnik?: unknown };
    return {
      projekti: Object.fromEntries(Object.entries(raw.projekti ?? {}).filter(([k]) => ID_RE.test(k)).map(([k, v]) => [k, parseState(v)])),
      cjenovnik: raw.cjenovnik ? parseCjenovnik(raw.cjenovnik, base) : null,
    };
  } catch {
    return { projekti: {}, cjenovnik: null };
  }
}

export function createStore(base: Cjenovnik, onStatus: (msg: string) => void): Store {
  let snap = read(base);
  const save = (): void => {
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
  const setCjenovnik = (c: Cjenovnik): void => { snap = { ...snap, cjenovnik: c }; save(); };
  const cjenovnik = (): Cjenovnik => snap.cjenovnik ?? base;
  onStatus("Unos se sprema u ovom pregledniku");
  return {
    get: (id) => snap.projekti[id] ?? defaultState(),
    set, setCjenovnik, cjenovnik,
    pocetniCjenovnik: () => base,
    backup: () => JSON.stringify({ version: 1, projekti: snap.projekti, cjenovnik: cjenovnik() }, null, 1),
    restore: (projekti, cj) => {
      Object.entries(projekti).forEach(([id, s]) => set(id, s));
      if (cj) setCjenovnik(cj);
    },
  };
}
