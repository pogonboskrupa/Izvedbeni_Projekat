import { intenzitet, kolona, poGrupi, type Red, type Taksacija } from "../calc/taksacija";
import { SVE_VRSTE, jeCetinar, nule, sortirajVrste, zbir, zbirRedova } from "../calc/vals";
import { KLASE, type Izvor, type OdsjekState, type PoVrstama, type Vals } from "../types";
import { izmijeni, stanje, taksacijaZa, upozorenja, type Ctx } from "./context";
import { fmt, h, pct } from "./dom";
import { stupci } from "./graf";
import { grid } from "./grid";
import { tabela, type Row } from "./table";
import { stampa } from "./stampa";

type Key = Exclude<keyof Red, "vrsta">;
const cells = (v: Vals, cols: readonly number[]): number[] => [...cols.map((i) => v[i] ?? 0), zbir(v)];
const glave = (prva: string, cols: readonly number[]): string[] => [prva, ...cols.map((i) => KLASE[i]!), "Ukupno"];

// Poslije sječe se ne prikazuje u minusu; ćelije gdje je doznaka premašila stanje se samo obilježe.
const PREMASAJ: Partial<Record<Key, { prije: Key; doz: Key; eps: number }>> = {
  d: { prije: "b", doz: "c", eps: 0.005 }, nOst: { prije: "nA", doz: "nDoz", eps: 0.5 },
};
function manjak(redovi: readonly Red[], key: Key, cols: readonly number[]): boolean[] | undefined {
  const p = PREMASAJ[key];
  if (!p) return undefined;
  const po = cols.map((i) => redovi.some((r) => (r[p.prije][i] ?? 0) - (r[p.doz][i] ?? 0) < -p.eps));
  return [...po, po.some(Boolean)];
}

function poKlasama(naslov: string, t: Taksacija, key: Key, cols: readonly number[], dec = 2): HTMLElement {
  const rows: Row[] = [];
  for (const [naziv, cet] of [["Četinari", true], ["Lišćari", false]] as const) {
    const grupa = poGrupi(t.redovi, cet);
    if (!grupa.length) continue;
    rows.push(...grupa.map((r): Row => ({ label: r.vrsta, cells: cells(r[key], cols), manjak: manjak([r], key, cols) })));
    rows.push({ label: naziv, cells: cells(kolona(grupa, key), cols), kind: "sum", manjak: manjak(grupa, key, cols) });
  }
  rows.push({ label: "UKUPNO", cells: cells(kolona(t.redovi, key), cols), kind: "total", manjak: manjak(t.redovi, key, cols) });
  return tabela(naslov, glave("Vrsta drveća", cols), rows, dec);
}

function tabelaIntenziteta(t: Taksacija, cols: readonly number[]): HTMLElement {
  const red = (label: string, redovi: readonly Red[], kind?: Row["kind"]): Row => {
    const b = kolona(redovi, "b"), c = kolona(redovi, "c");
    // Doznaka bez stanja pred sječu: intenzitet nije definisan, ćelija se obilježi.
    const bez = [...cols.map((i) => b[i]! <= 0 && c[i]! > 0), zbir(b) <= 0 && zbir(c) > 0];
    return { label, kind, cells: [...cols.map((i) => pct(b[i]! > 0 ? (c[i]! / b[i]!) * 100 : null)), pct(intenzitet(redovi))], manjak: bez };
  };
  return tabela("Intenzitet sječe (doznaka / stanje pred sječu)", glave("Vrsta drveća", cols), [
    ...t.redovi.map((r) => red(r.vrsta, [r])),
    red("Četinari", poGrupi(t.redovi, true), "sum"), red("Lišćari", poGrupi(t.redovi, false), "sum"), red("UKUPNO", t.redovi, "total"),
  ]);
}

function normale(t: Taksacija, gk: number, cols: readonly number[]): HTMLElement {
  if (!t.normale) {
    const uk = Object.entries(t.normaleUkupno ?? {});
    if (!uk.length) return h("p", { className: "note" }, `Normalne zalihe: ŠGO ne daje normalu za GK ${gk}.`);
    // Normala po starosti nema debljinske razrede, pa se poredi samo ukupna zaliha.
    const n = uk.reduce((a, [, x]) => a + x, 0), d = zbir(kolona(t.redovi, "d"));
    return tabela("e) Normalna zaliha na površini odsjeka (m³), klasa s normalom po starosti", ["Vrsta drveća", "Ukupno"], [
      ...uk.map(([v, x]): Row => ({ label: v, cells: [x] })), { label: "Normalna zaliha ukupno", cells: [n], kind: "sum" },
      { label: "Stanje poslije sječe", cells: [d], kind: "sum" }, { label: "Razlika (poslije − normala)", cells: [d - n], kind: "total" }]);
  }
  const rows: Row[] = Object.entries(t.normale).map(([v, vals]) => ({ label: v, cells: cells(vals, cols) }));
  const ukupno = zbirRedova(Object.values(t.normale));
  rows.push({ label: "Normalna zaliha ukupno", cells: cells(ukupno, cols), kind: "sum" });
  const premasaj = manjak(t.redovi, "d", cols);
  rows.push({ label: "Stanje poslije sječe", cells: cells(kolona(t.redovi, "d"), cols), kind: "sum", manjak: premasaj });
  rows.push({ label: "Razlika (poslije − normala)", cells: cells(kolona(t.redovi, "d").map((x, i) => x - ukupno[i]!), cols), kind: "total", manjak: premasaj });
  return h("div", { className: "stack" }, tabela("e) Normalna zaliha na površini odsjeka (m³)", glave("Vrsta drveća", cols), rows),
    stupci("Stanje poslije sječe i normalna zaliha", "m³", cols.map((i) => KLASE[i]!), [
      { naziv: "poslije sječe", vrijednosti: cols.map((i) => kolona(t.redovi, "d")[i]!) }, { naziv: "normala", vrijednosti: cols.map((i) => ukupno[i]!) }]));
}

function sazetak(t: Taksacija): HTMLElement {
  const m = (k: Key): string => fmt(zbir(kolona(t.redovi, k)));
  const stat = (label: string, value: string, sub: string, bad = false): HTMLElement =>
    h("div", { className: bad ? "stat bad" : "stat" }, h("span", {}, label), h("strong", {}, value), h("small", {}, sub));
  const int = (label: string, cet: boolean, max: number | undefined): HTMLElement => {
    const i = intenzitet(poGrupi(t.redovi, cet));
    return stat(label, pct(i), max === undefined ? "ŠGO ne daje dozvoljeni" : `dozvoljeni ${fmt(max, 1)} %`, i !== null && max !== undefined && i > max);
  };
  return h("div", { className: "stats" },
    stat("a) U doba uređivanja", m("a"), "m³"), stat("b) Pred sječu", m("b"), "m³"),
    stat("c) Doznaka", m("c"), "m³"), stat("d) Poslije sječe", m("d"), "m³"),
    int("Intenzitet četinari", true, t.dozvoljeni.Č), int("Intenzitet lišćari", false, t.dozvoljeni.L));
}

export function taksacijaView(ctx: Ctx): HTMLElement {
  const { odsjek: o } = ctx;
  const calc = (): Taksacija => taksacijaZa(ctx.data, o, stanje(ctx));
  const pocetak = calc();
  const vrste = pocetak.redovi.map((r) => r.vrsta);
  const imaPrvu = pocetak.redovi.some((r) => [r.a, r.b, r.c, r.nA, r.nDoz].some((v) => (v[0] ?? 0) !== 0));
  const rucno = stanje(ctx).izvor === "rucno";
  const cols = KLASE.map((_, i) => i).filter((i) => i > 0 || imaPrvu || rucno);

  const gore = h("div", { className: "stack" }), ukupnoDoz = h("div", { className: "stack" }), sredina = h("div", { className: "stack" }), dolje = h("div", { className: "stack" });
  const refresh = (): void => {
    const t = calc();
    gore.replaceChildren(sazetak(t), upozorenja(t.upozorenja),
      poKlasama("a) Stanje u doba uređivanja (m³)", t, "a", cols),
      poKlasama(`b) Stanje pred sječu: a + prirast × ${stanje(ctx).godine} god. (m³)`, t, "b", cols));
    ukupnoDoz.replaceChildren(poKlasama("Ukupno doznačena drvna masa (m³)", t, "c", cols));
    sredina.replaceChildren(poKlasama("d) Stanje poslije sječe: b − c (m³)", t, "d", cols), tabelaIntenziteta(t, cols),
      normale(t, o.gk, cols), poKlasama("Broj stabala u doba uređivanja", t, "nA", cols, 0));
    dolje.replaceChildren(poKlasama("Broj stabala poslije sječe", t, "nOst", cols, 0));
  };

  const unos = (naslov: string, polje: "doznaka" | "stabla", id: string): HTMLElement => h("section", { className: "block entry" },
    h("div", { className: "blockhead" }, h("h3", {}, naslov), h("small", {}, "Upiši ili zalijepi blok iz Excela")),
    grid({
      id, kutak: "Vrsta drveća", redovi: vrste, kolone: cols.map((i) => KLASE[i]!), onError: ctx.toast,
      get: (r, c) => stanje(ctx)[polje][vrste[r]!]?.[cols[c]!] ?? 0,
      set: (changes) => {
        izmijeni(ctx, (s) => ({
          ...s,
          [polje]: changes.reduce<PoVrstama>((m, ch) => {
            const v = vrste[ch.r]!, i = cols[ch.c]!;
            return { ...m, [v]: (m[v] ?? nule()).map((x, j) => (j === i ? ch.v : x)) };
          }, s[polje]),
        }));
        refresh();
      },
    }));

  const izvorBira = (): HTMLElement => {
    const opcija = (v: Izvor, naslov: string, opis: string): HTMLElement => {
      const radio = h("input", { type: "radio", name: "izvor", value: v, checked: stanje(ctx).izvor === v });
      radio.onchange = () => { izmijeni(ctx, (s) => ({ ...s, izvor: v })); ctx.rerender(); };
      return h("label", { className: "check" }, radio, h("span", {}, h("strong", {}, naslov), " ", h("small", {}, opis)));
    };
    return h("section", { className: "block izvor" }, h("h3", {}, "Izvor taksacionih podataka"),
      opcija("elaborat", "Iz elaborata", `odjel ${o.odjel}, odsjek ${o.odsjek} (izbor gore)`),
      opcija("rucno", "Ručni unos po ha", "tabele po ha, preračun na površinu odsjeka"));
  };

  const unosHa = (naslov: string, polje: "v" | "n", id: string): HTMLElement => {
    const redoviHa = sortirajVrste([...Object.keys(stanje(ctx).rucno.v), ...Object.keys(stanje(ctx).rucno.n)]);
    return h("section", { className: "block entry" },
      h("div", { className: "blockhead" }, h("h3", {}, naslov), h("small", {}, `Po ha; množi se površinom ${fmt(pocetak.povrsina, 2)} ha`)),
      redoviHa.length ? grid({
        id, kutak: "Vrsta drveća", redovi: redoviHa, kolone: KLASE.slice(), onError: ctx.toast,
        get: (r, c) => stanje(ctx).rucno[polje][redoviHa[r]!]?.[c] ?? 0,
        set: (changes) => {
          izmijeni(ctx, (s) => ({
            ...s,
            rucno: {
              ...s.rucno,
              [polje]: changes.reduce<PoVrstama>((m, ch) => {
                const v = redoviHa[ch.r]!;
                return { ...m, [v]: (m[v] ?? nule()).map((x, j) => (j === ch.c ? ch.v : x)) };
              }, s.rucno[polje]),
            },
          }));
          refresh();
        },
      }) : h("p", { className: "note" }, "Dodaj vrste drveća ispod, pa upiši vrijednosti po ha."));
  };

  const dodajHa = h("select", { id: "dodaj-vrstu-ha" }, h("option", { value: "" }, "Dodaj vrstu…"),
    ...SVE_VRSTE.filter((v) => !(v in stanje(ctx).rucno.v) && !(v in stanje(ctx).rucno.n))
      .map((v) => h("option", { value: v }, `${v}${jeCetinar(v) ? " (četinar)" : ""}`)));
  dodajHa.onchange = () => {
    if (!dodajHa.value) return;
    const vrsta = dodajHa.value;
    izmijeni(ctx, (s) => ({ ...s, rucno: { v: { ...s.rucno.v, [vrsta]: nule() }, n: { ...s.rucno.n, [vrsta]: nule() } } }));
    ctx.rerender();
  };
  const izElaborata = h("button", { type: "button", className: "ghost" }, "Preuzmi vrijednosti iz elaborata");
  izElaborata.onclick = () => {
    izmijeni(ctx, (s: OdsjekState) => ({ ...s, rucno: { v: { ...o.v }, n: { ...o.n } } }));
    ctx.rerender();
  };
  const rucniUnos = (): HTMLElement => h("div", { className: "stack" },
    unosHa("Zaliha po ha (m³/ha) u doba uređivanja", "v", "ha-v"),
    unosHa("Broj stabala po ha u doba uređivanja", "n", "ha-n"),
    h("div", { className: "picker" }, dodajHa, izElaborata));

  const dodaj = h("select", { id: "dodaj-vrstu" }, h("option", { value: "" }, "Dodaj vrstu…"),
    ...SVE_VRSTE.filter((v) => !vrste.includes(v)).map((v) => h("option", { value: v }, `${v}${jeCetinar(v) ? " (četinar)" : ""}`)));
  dodaj.onchange = () => {
    if (!dodaj.value) return;
    izmijeni(ctx, (s) => ({ ...s, doznaka: { ...s.doznaka, [dodaj.value]: nule() } }));
    ctx.rerender();
  };

  refresh();
  const s = stanje(ctx), P = s.povrsina ?? o.povrsina;
  const cip = (t: string): HTMLElement => h("span", { className: "cip" }, t);
  const hero = h("section", { className: "hero" },
    h("div", { className: "blockhead" },
      h("div", {}, h("h2", {}, `Odjel ${o.odjel} · odsjek ${o.odsjek}`), h("div", { className: "podnaslov" }, `GJ ${o.gjBr} ${o.gj}`)),
      stampa(ctx)),
    h("div", { className: "cipovi" }, cip(`GK ${o.gk}`), cip(`površina ${fmt(P, 2)} ha`), cip(`sklop ${o.sklop ?? "–"} %`),
      cip(s.izvor === "rucno" ? "izvor: ručni unos po ha" : "izvor: elaborat"), cip(`prirast ${s.godine} god.`)));
  const sekcija = (br: number, naslov: string): HTMLElement => h("h2", { className: "sekcija" }, h("span", {}, String(br)), naslov);
  return h("div", { className: "stack" }, hero, sekcija(1, "Izvor podataka"), izvorBira(), ...(rucno ? [rucniUnos()] : []),
    sekcija(2, "Stanje pred sječu i sažetak"), gore,
    sekcija(3, "Doznaka"), unos("c) Doznačena drvna masa (m³)", "doznaka", "doz"), dodaj, ukupnoDoz,
    sekcija(4, "Stanje poslije sječe, intenzitet i normale"), sredina,
    sekcija(5, "Stabla"), unos("Doznačena stabla (kom)", "stabla", "stb"), dolje);
}
