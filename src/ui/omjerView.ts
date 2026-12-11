import { NAZIV_GRUPE, SORTIMENTI, izracunajOmjer, type Kategorija, type Omjer, type OmjerGrupe } from "../calc/omjer";
import { doznakaPoGrupi } from "../calc/taksacija";
import { parseBroj } from "../parse";
import { izmijeni, stanje, taksacijaZa, upozorenja, type Ctx } from "./context";
import { fmt, h, kopiraj, pct } from "./dom";

const KATEGORIJE: readonly Kategorija[] = ["Oblovina", "Ostalo tehničko", "Prostorno"];

export const omjerZa = (ctx: Ctx): Omjer => {
  const s = stanje(ctx);
  return izracunajOmjer(s.omjer, doznakaPoGrupi(taksacijaZa(ctx.data, ctx.odsjek, s).redovi), ctx.store.cjenovnik());
};

function karticaGrupe(ctx: Ctx, pocetak: OmjerGrupe, refresh: () => void): { el: HTMLElement; update: (g: OmjerGrupe) => void } {
  const g = pocetak.grupa;
  const updaters: ((x: OmjerGrupe) => void)[] = [];
  const udio = (q: number, x: OmjerGrupe): string => (q && x.doznaka > 0 ? pct((q / x.doznaka) * 100) : "–");
  const racunski = (label: string, kind: string, value: (x: OmjerGrupe) => number, postotak = true): HTMLElement => {
    const v = h("td"), p = h("td");
    updaters.push((x) => {
      v.textContent = fmt(value(x));
      v.className = value(x) < -0.005 ? "neg" : "";
      p.textContent = postotak ? udio(value(x), x) : "";
    });
    return h("tr", { className: kind }, h("th", { scope: "row" }, label), v, p);
  };

  const rows = KATEGORIJE.flatMap((kat) => {
    const lista = SORTIMENTI[g].filter((s) => s.kat === kat);
    return [
      ...lista.map((s) => {
        const q = stanje(ctx).omjer[g][s.id] ?? 0;
        const input = h("input", { id: `omj-${g}-${s.id}`, inputMode: "decimal", value: q ? fmt(q) : "", ariaLabel: `${NAZIV_GRUPE[g]}, ${s.naziv}, m³` });
        input.onchange = () => {
          const v = parseBroj(input.value);
          input.classList.toggle("bad", v === null);
          if (v === null) return ctx.toast(`"${input.value}" nije broj (${s.naziv}).`);
          izmijeni(ctx, (st) => ({ ...st, omjer: { ...st.omjer, [g]: { ...st.omjer[g], [s.id]: v } } }));
          input.value = v ? fmt(v) : "";
          refresh();
        };
        const p = h("td");
        updaters.push((x) => { p.textContent = udio(x.kolicine[s.id] ?? 0, x); });
        return h("tr", {}, h("th", { scope: "row" }, s.naziv), h("td", {}, input), p);
      }),
      racunski(`Ukupno ${kat.toLowerCase()}`, "sum", (x) => lista.reduce((a, s) => a + (x.kolicine[s.id] ?? 0), 0)),
    ];
  });

  const naslov = h("small");
  updaters.push((x) => { naslov.textContent = `doznaka ${fmt(x.doznaka)} m³`; });
  const copy = h("button", { type: "button", className: "ghost" }, "Kopiraj");
  const table = h("table", { className: "unos omjer" },
    h("thead", {}, h("tr", {}, h("th", {}, "Sortiment"), h("th", {}, "m³"), h("th", {}, "%"))),
    h("tbody", {}, ...rows,
      racunski("Iskorištenje", "sum", (x) => x.iskoristenje), racunski("Otpadak", "", (x) => x.otpadak),
      racunski("UKUPNA DRVNA MASA", "total", (x) => x.doznaka),
      racunski("Prihod (KM)", "sum", (x) => x.prihod, false), racunski("Vrijednost na panju (KM)", "", (x) => x.naPanju, false),
      racunski("Čl. 67 ZOŠ, 4 % (KM)", "", (x) => x.naPanju * 0.04, false), racunski("Čl. 67 ZOŠ, 5 % (KM)", "", (x) => x.naPanju * 0.05, false)));
  copy.onclick = () => void kopiraj([...table.rows].map((tr) =>
    [...tr.cells].map((c) => c.querySelector("input")?.value ?? c.textContent ?? "").join("\t")).join("\n"), copy);

  const update = (x: OmjerGrupe): void => updaters.forEach((u) => u(x));
  update(pocetak);
  const details = h("details", { className: "block", open: pocetak.doznaka > 0 || pocetak.iskoristenje > 0 },
    h("summary", {}, h("h3", {}, NAZIV_GRUPE[g]), naslov), copy, h("div", { className: "scroll" }, table));
  return { el: details, update };
}

export function omjerView(ctx: Ctx): HTMLElement {
  const kontrole = h("div");
  const pocetak = omjerZa(ctx);
  const refresh = (): void => {
    const o = omjerZa(ctx);
    kontrole.replaceChildren(upozorenja(o.upozorenja));
    o.grupe.forEach((g, i) => kartice[i]!.update(g));
  };
  const kartice = pocetak.grupe.map((g) => karticaGrupe(ctx, g, refresh));
  kontrole.replaceChildren(upozorenja(pocetak.upozorenja));
  return h("div", { className: "stack" },
    h("p", { className: "note" }, "Doznaka po grupama dolazi iz kartice Taksacija. Otpadak se računa kao doznaka minus iskorištenje."),
    kontrole, h("div", { className: "cards" }, ...kartice.map((k) => k.el)));
}
