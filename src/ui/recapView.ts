import { NAZIV_GRUPE, SORTIMENTI } from "../calc/omjer";
import { intenzitet, kolona } from "../calc/taksacija";
import { zbir } from "../calc/vals";
import { GRUPE, odsjekId } from "../types";
import { stanje, taksacijaZa, upozorenja, type Ctx } from "./context";
import { h, pct } from "./dom";
import { omjerZa } from "./omjerView";
import { tabela, type Row } from "./table";

export function recapView(ctx: Ctx): HTMLElement {
  const { odsjek } = ctx;
  const stavke = ctx.data.odsjeci
    .filter((o) => o.gjBr === odsjek.gjBr && o.odjel === odsjek.odjel)
    .sort((a, b) => a.odsjek - b.odsjek)
    .map((o) => {
      const c: Ctx = { ...ctx, odsjek: o };
      return { o, s: stanje(c), t: taksacijaZa(ctx.data, o, stanje(c)), om: omjerZa(c), id: odsjekId(o) };
    });
  const suma = (f: (x: (typeof stavke)[number]) => number): number => stavke.reduce((a, x) => a + f(x), 0);
  const kolone = [
    (x: (typeof stavke)[number]) => x.t.povrsina,
    ...(["a", "b", "c", "d"] as const).map((k) => (x: (typeof stavke)[number]) => zbir(kolona(x.t.redovi, k))),
    ...[(g: { prihod: number; naPanju: number }) => g.prihod, (g: { naPanju: number }) => g.naPanju * 0.04, (g: { naPanju: number }) => g.naPanju * 0.05]
      .map((f) => (x: (typeof stavke)[number]) => x.om.grupe.reduce((a, g) => a + f(g), 0)),
  ];
  const red = (label: string, vals: number[], int: number | null, status: string, kind?: Row["kind"]): Row =>
    ({ label, kind, cells: [...vals.slice(0, 5), pct(int), ...vals.slice(5), status] });
  // Status kaže šta je u odsjeku uneseno, pa nula u koloni znači "nije uneseno", a ne "nema".
  const status = (x: (typeof stavke)[number]): string => {
    if (zbir(kolona(x.t.redovi, "c")) === 0) return "nema doznake";
    return x.om.grupe.some((g) => g.iskoristenje > 0) ? "doznaka + sortimenti" : "nema sortimenata";
  };
  const rows = stavke.map((x) => red(`Odsjek ${x.o.odsjek}`, kolone.map((f) => f(x)), intenzitet(x.t.redovi), status(x)));
  rows.push(red(`UKUPNO ODJEL ${odsjek.odjel}`, kolone.map(suma), intenzitet(stavke.flatMap((x) => x.t.redovi)),
    `${stavke.filter((x) => zbir(kolona(x.t.redovi, "c")) > 0).length} od ${stavke.length} odsjeka s doznakom`, "total"));

  const sortimenti: Row[] = GRUPE.flatMap((g, gi) => [
    ...SORTIMENTI[g].map((s): Row => ({ label: `${NAZIV_GRUPE[g]}: ${s.naziv}`, cells: [suma((x) => x.s.omjer[g][s.id] ?? 0)] }))
      .filter((r) => r.cells[0] !== 0),
    { label: `${NAZIV_GRUPE[g]}: otpadak`, cells: [suma((x) => x.om.grupe[gi]!.otpadak)] },
    { label: `${NAZIV_GRUPE[g]}: ukupno`, cells: [suma((x) => x.om.grupe[gi]!.doznaka)], kind: "sum" },
  ]);

  const bezUnosa = stavke.filter((x) => zbir(kolona(x.t.redovi, "c")) === 0).map((x) => `Odsjek ${x.o.odsjek}: doznaka nije unesena.`);
  return h("div", { className: "stack" },
    upozorenja([...bezUnosa, ...stavke.flatMap((x) => [...x.t.upozorenja, ...x.om.upozorenja].map((m) => `Odsjek ${x.o.odsjek}: ${m}`))]),
    h("p", { className: "note" }, "Svaki red je jedan odsjek odjela, zadnji red je zbir. Zapremine su u m³ za cijeli odsjek (ne po ha). Ako su doznaka ili sortimenti prazni, kolone c), d) i novčane kolone su 0: pogledaj kolonu Unos."),
    tabela(`Rekapitulacija odjela ${odsjek.odjel}`, ["Odsjek", "Površina (ha)", "a) U doba uređivanja (m³)", "b) Pred sječu: a + prirast (m³)", "c) Doznaka (m³)",
      "d) Poslije sječe: b − c (m³)", "Intenzitet sječe: c / b", "Prihod od prodaje (KM)", "Čl. 67 ZOŠ: 4 % vrijednosti na panju (KM)", "Čl. 67 ZOŠ: 5 % vrijednosti na panju (KM)", "Unos"], rows),
    tabela("Sortimenti za odjel", ["Sortiment", "m³"], sortimenti));
}
