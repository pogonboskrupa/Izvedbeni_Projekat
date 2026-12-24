import { beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { cijenaKljuc, prazanCjenovnik } from "../src/calc/omjer";
import { nakonIzmjene, nakonKopije, odgodi, trebaKopija } from "../src/kopija";
import { createStore, type Store } from "../src/store";
import { defaultState, type Cjenovnik } from "../src/types";
import { parseBackup } from "../src/validate";

const mem = new Map<string, string>(), K = cijenaKljuc("buk", "cij"), ID = "10_80_1_68.1", ODJEL = "10_80";
const cijena = (n: number): Cjenovnik => ({ ...prazanCjenovnik(), [K]: { prodaja: n, panj: n } });
const unos = { ...defaultState(), doznaka: { BUKVA: [0, 0, 5, 0, 0, 0, 0] } };
// Izmišljene cijene: 26 za prvu, 27 za drugu godinu.
const store = (zadnja: string): Store => createStore(cijena(1), () => {}, {}, { raspon: () => ({ prva: "2026", zadnja }), osnovne: (g) => cijena(Number(g.slice(2))) });
const cij = (s: Store): number | null => s.cjenovnik(s.godinaCjenovnika(ODJEL))[K]!.prodaja;

beforeEach(() => { mem.clear(); Object.assign(globalThis, { localStorage: { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v) } }); });

test("cjenovnik: započet odjel ostaje na svojoj godini, prazan prelazi na novu", () => {
  store("2026").set(ID, unos);
  const s = store("2027");
  assert.equal(cij(s), 26);
  assert.equal(s.godinaCjenovnika("10_81"), "2027");
  s.set("10_81_1_5", unos);
  assert.equal(s.godinaCjenovnika("10_81"), "2027");
  s.set(ID, defaultState());
  assert.equal(s.godinaCjenovnika(ODJEL), "2027");
});

test("cjenovnik: stari zapis bez godine i s mijenjanim cijenama vrijedi za najstariju godinu", () => {
  mem.set("izvedbeni.v1", JSON.stringify({ projekti: { [ID]: unos }, cjenovnik: cijena(20) }));
  const s = store("2027");
  assert.equal(cij(s), 20);
  assert.equal(s.cjenovnik("2027")[K]!.prodaja, 27);
  s.set(ID, unos);
  assert.equal(s.godinaCjenovnika(ODJEL), "2026");
  s.setCjenovnik("2026", s.pocetniCjenovnik("2026"));
  assert.equal(cij(store("2027")), 26);
});

test("kopija: vraća unos, godinu i samo mijenjane cijene; stara kopija ide na najstariju godinu", () => {
  const a = store("2027");
  a.set(ID, unos);
  a.setCjenovnik("2027", cijena(99));
  const tekst = a.backup();
  mem.clear();
  const b = store("2028");
  b.restore(parseBackup(tekst));
  assert.equal(b.godinaCjenovnika(ODJEL), "2027");
  assert.equal(cij(b), 99);
  assert.equal(b.cjenovnik("2028")[K]!.prodaja, 28);
  mem.clear();
  const c = store("2027");
  c.restore(parseBackup(JSON.stringify({ version: 1, projekti: { [ID]: unos }, cjenovnik: cijena(26), obrasci: {} })));
  assert.equal(c.godinaCjenovnika(ODJEL), "2026");
  assert.deepEqual((JSON.parse(c.backup()) as { cjenovnici: object }).cjenovnici, {});
});

test("podsjetnik za kopiju: sedam dana od prve nesnimljene izmjene, uz odgodu", () => {
  const D = 86_400_000, t = 100 * D, s = nakonIzmjene(nakonIzmjene(nakonKopije(t), t + D), t + 5 * D);
  assert.equal(trebaKopija(nakonKopije(t), t + 90 * D), false);
  assert.equal(trebaKopija(s, t + 7 * D), false);
  assert.equal(trebaKopija(s, t + 8 * D), true);
  assert.equal(trebaKopija(odgodi(s, t + 8 * D), t + 9 * D), false);
  assert.equal(trebaKopija(odgodi(s, t + 8 * D), t + 15 * D), true);
});
