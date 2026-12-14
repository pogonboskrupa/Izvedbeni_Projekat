import { NAZIV_GRUPE, SORTIMENTI, type Kategorija, type OmjerGrupe } from "../calc/omjer";
import { parseBroj } from "../parse";
import { izmijeni, omjerZa, stanje, upozorenja, type Ctx } from "./context";
import { fmt, h, kopiraj, pct } from "./dom";
import { omjerStampa } from "./omjerStampa";

const KATEGORIJE: readonly Kategorija[] = ["Oblovina", "Ostalo tehničko", "Prostorno"];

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
  const details = h("details", { className: "block", open: true },
    h("summary", {}, h("h3", {}, NAZIV_GRUPE[g]), naslov), copy, h("div", { className: "scroll" }, table));
  return { el: details, update };
}

export function omjerView(ctx: Ctx): HTMLElement {
  const kontrole = h("div");
  const pocetak = omjerZa(ctx);
  const stat = (label: string, value: string, sub: string, bad = false): HTMLElement =>
    h("div", { className: bad ? "stat bad" : "stat" }, h("span", {}, label), h("strong", {}, value), h("small", {}, sub));
  const sazetak = h("div", { className: "stats" });
  const crtajSazetak = (grupe: readonly OmjerGrupe[]): void => {
    const z = (k: "doznaka" | "iskoristenje" | "otpadak" | "prihod" | "naPanju"): number => grupe.reduce((a, g) => a + g[k], 0);
    const dz = z("doznaka"), isk = z("iskoristenje");
    sazetak.replaceChildren(
      stat("Doznaka", fmt(dz), "m³"), stat("Iskorištenje", fmt(isk), dz > 0 ? pct((isk / dz) * 100) : "–"),
      stat("Otpadak", fmt(z("otpadak")), dz > 0 ? pct((z("otpadak") / dz) * 100) : "–", z("otpadak") < -0.005),
      stat("Prihod", fmt(z("prihod")), "KM"), stat("Vrijednost na panju", fmt(z("naPanju")), "KM"));
  };
  const refresh = (): void => {
    const o = omjerZa(ctx);
    kontrole.replaceChildren(upozorenja(o.upozorenja));
    crtajSazetak(o.grupe);
    o.grupe.forEach((g, i) => kartice[i]!.update(g));
  };
  const kartice = pocetak.grupe.map((g) => karticaGrupe(ctx, g, refresh));
  // Hrast se prikazuje posebno samo kad ga ima u doznaci (unos u Taksacionim podacima).
  pocetak.grupe.forEach((g, i) => { if (g.grupa === "hrast") kartice[i]!.el.hidden = g.doznaka <= 0 && g.iskoristenje <= 0; });
  kontrole.replaceChildren(upozorenja(pocetak.upozorenja));
  crtajSazetak(pocetak.grupe);
  const o = ctx.odsjek, s = stanje(ctx);
  const cip = (t: string): HTMLElement => h("span", { className: "cip" }, t);
  const hero = h("section", { className: "hero" },
    h("div", {}, h("h2", {}, `Omjer sortimenata · odjel ${o.odjel}, odsjek ${o.odsjek}`), h("div", { className: "podnaslov" }, `GJ ${o.gjBr} ${o.gj}`)),
    h("div", { className: "cipovi" }, cip(`GK ${o.gk}`), cip(`površina ${fmt(s.povrsina ?? o.povrsina, 2)} ha`),
      ...pocetak.grupe.filter((g) => g.doznaka > 0).map((g) => cip(`${NAZIV_GRUPE[g.grupa]}: ${fmt(g.doznaka)} m³`))));
  const sekcija = (br: number, naslov: string): HTMLElement => h("h2", { className: "sekcija" }, h("span", {}, String(br)), naslov);
  return h("div", { className: "stack" }, hero, sazetak,
    sekcija(1, "Sortimenti po grupama drveća"), kontrole, h("div", { className: "cards" }, ...kartice.map((k) => k.el)),
    sekcija(2, "Štampa za odjel"), omjerStampa(ctx));
}
