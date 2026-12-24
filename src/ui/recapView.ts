import { NAZIV_GRUPE, SORTIMENTI } from "../calc/omjer";
import { intenzitet, kolona } from "../calc/taksacija";
import { zbir } from "../calc/vals";
import { GRUPE } from "../types";
import { cjenovnikZa, godineCjenovnika } from "../cjenovnikDb";
import { godinaOdjela, upozorenja, type Ctx } from "./context";
import { stavkeOdjela } from "./odjel";
import { fmt, h, pct } from "./dom";
import { spremnost } from "./spremnost";
import { tabela, type Row } from "./table";

export function recapView(ctx: Ctx): HTMLElement {
  const { odsjek } = ctx;
  const stavke = stavkeOdjela(ctx);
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
  const god = godinaOdjela(ctx), novija = godineCjenovnika().at(-1) ?? "";
  if (god && !cjenovnikZa(god)) bezUnosa.unshift(`Cjenovnik ${god} nije učitan u ovom pregledniku, pa novčani iznosi nisu pouzdani.`);
  const koraci = spremnost(ctx), gotovih = koraci.filter((k) => k.gotovo).length;
  const kartice = h("div", { className: "koraci" }, ...koraci.map((k) => {
    const b = h("button", { type: "button", className: k.gotovo ? "korak gotov" : "korak" }, h("b", {}, k.tab), h("span", { className: k.gotovo ? "bedz ok" : "bedz" }, k.gotovo ? "✓ uneseno" : "nedostaje"), h("small", {}, k.opis));
    b.onclick = () => ctx.idi(k.tab);
    return b;
  }));
  const zb = kolone.map(suma), stat = (naslov: string, v: string, sub: string): HTMLElement => h("div", { className: "stat" }, h("span", {}, naslov), h("strong", {}, v), h("small", {}, sub));
  return h("div", { className: "stack" },
    h("section", { className: "hero" }, h("div", {}, h("h2", {}, `Odjel ${odsjek.odjel}`), h("div", { className: "podnaslov" }, `GJ ${odsjek.gjBr} ${odsjek.gj}`)),
      h("div", { className: "cipovi" }, h("span", { className: "cip" }, `${stavke.length} ${stavke.length === 1 ? "odsjek" : "odsjeka"}`), h("span", { className: "cip" }, `${fmt(zb[0]!)} ha`), god !== "" && h("span", { className: "cip" }, `cjenovnik ${god}${novija > god ? ` (ima ${novija})` : ""}`), h("span", { className: "cip" }, `uneseno ${gotovih} od ${koraci.length}`))),
    kartice,
    h("div", { className: "stats" }, stat("Pred sječu", fmt(zb[2]!), "m³"), stat("Doznaka", fmt(zb[3]!), "m³"), stat("Doznaka po ha", fmt(zb[0]! > 0 ? zb[3]! / zb[0]! : 0), "m³/ha"), stat("Intenzitet", pct(intenzitet(stavke.flatMap((x) => x.t.redovi))), "doznaka / pred sječu"), stat("Prihod", fmt(zb[5]!), "KM")),
    upozorenja([...bezUnosa, ...stavke.flatMap((x) => [...x.t.upozorenja, ...x.om.upozorenja].map((m) => `Odsjek ${x.o.odsjek}: ${m}`))]),
    h("p", { className: "note" }, "Svaki red je jedan odsjek odjela, zadnji red je zbir. Zapremine su u m³ za cijeli odsjek (ne po ha). Ako su doznaka ili sortimenti prazni, kolone c), d) i novčane kolone su 0: pogledaj kolonu Unos."),
    tabela(`Rekapitulacija odjela ${odsjek.odjel}`, ["Odsjek", "Površina (ha)", "a) U doba uređivanja (m³)", "b) Pred sječu: a + prirast (m³)", "c) Doznaka (m³)",
      "d) Poslije sječe: b − c (m³)", "Intenzitet sječe: c / b", "Prihod od prodaje (KM)", "Čl. 67 ZOŠ: 4 % vrijednosti na panju (KM)", "Čl. 67 ZOŠ: 5 % vrijednosti na panju (KM)", "Unos"], rows),
    tabela("Sortimenti za odjel", ["Sortiment", "m³"], sortimenti));
}
