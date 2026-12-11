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
  const red = (label: string, vals: number[], int: number | null, kind?: Row["kind"]): Row =>
    ({ label, kind, cells: [...vals.slice(0, 5), pct(int), ...vals.slice(5)] });
  const rows = stavke.map((x) => red(`Odsjek ${x.o.odsjek}`, kolone.map((f) => f(x)), intenzitet(x.t.redovi)));
  rows.push(red("ODJEL", kolone.map(suma), intenzitet(stavke.flatMap((x) => x.t.redovi)), "total"));

  const sortimenti: Row[] = GRUPE.flatMap((g, gi) => [
    ...SORTIMENTI[g].map((s): Row => ({ label: `${NAZIV_GRUPE[g]}: ${s.naziv}`, cells: [suma((x) => x.s.omjer[g][s.id] ?? 0)] }))
      .filter((r) => r.cells[0] !== 0),
    { label: `${NAZIV_GRUPE[g]}: otpadak`, cells: [suma((x) => x.om.grupe[gi]!.otpadak)] },
    { label: `${NAZIV_GRUPE[g]}: ukupno`, cells: [suma((x) => x.om.grupe[gi]!.doznaka)], kind: "sum" },
  ]);

  const bezUnosa = stavke.filter((x) => zbir(kolona(x.t.redovi, "c")) === 0).map((x) => `Odsjek ${x.o.odsjek}: doznaka nije unesena.`);
  return h("div", { className: "stack" },
    upozorenja([...bezUnosa, ...stavke.flatMap((x) => [...x.t.upozorenja, ...x.om.upozorenja].map((m) => `Odsjek ${x.o.odsjek}: ${m}`))]),
    tabela(`Rekapitulacija odjela ${odsjek.odjel}`, ["", "Površina ha", "a) m³", "b) m³", "c) m³", "d) m³", "Intenzitet", "Prihod KM", "4 % KM", "5 % KM"], rows),
    tabela("Sortimenti za odjel", ["Sortiment", "m³"], sortimenti));
}
