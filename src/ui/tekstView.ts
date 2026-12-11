import { intenzitet, kolona, poGrupi } from "../calc/taksacija";
import { zbir } from "../calc/vals";
import { preuzmi } from "../download";
import { autoTekstovi, napraviTekst, RUCNO, ucitajSablon, vrijednosti, zadano, type OdsjekTekst, type Sablon, type TekstUlaz } from "../print/tekstDok";
import type { Ctx } from "./context";
import { imeFajla, poljaObrasca } from "./dokument";
import { fmt, h } from "./dom";
import { stavkeOdjela, type Stavka } from "./odjel";

let sablon: Promise<Sablon> | null = null;
export const ucitaj = (): Promise<Sablon> => (sablon ??= fetch("tekstualni_dio.docx", { cache: "no-cache" })
  .then((r) => { if (!r.ok) throw new Error(`Uzorak tekstualnog dijela nije dostupan (${r.status}).`); return r.arrayBuffer(); })
  .then((b) => ucitajSablon(new Uint8Array(b)))
  .catch((e: unknown) => { sablon = null; throw e; }));

const odsjekTekst = ({ o, s, t }: Stavka): OdsjekTekst => {
  const c = kolona(t.redovi, "c"), uk = (cet: boolean): number => zbir(kolona(poGrupi(t.redovi, cet), "c"));
  const int = (cet: boolean, doz: number | undefined) => {
    const i = uk(cet) > 0 ? intenzitet(poGrupi(t.redovi, cet)) : null;
    return i === null ? null : { ost: i, doz: doz ?? null };
  };
  return {
    odsjek: o.odsjek, povrsina: t.povrsina, gk: o.gk,
    stabla: Object.values(s.stabla).reduce((a, v) => a + zbir(v), 0),
    razredi: [(c[0] ?? 0) + (c[1] ?? 0), ...c.slice(2)],
    lis: int(false, t.dozvoljeni.L), cet: int(true, t.dozvoljeni.Č),
  };
};

export function tekstView(ctx: Ctx): HTMLElement {
  const korijen = h("div", { className: "stack" }, h("p", { className: "note" }, "Učitavam uzorak tekstualnog dijela…"));
  ucitaj().then((s) => korijen.replaceChildren(...sadrzaj(ctx, s)))
    .catch((e: unknown) => korijen.replaceChildren(h("p", { className: "note" }, `Tekstualni dio nije dostupan: ${e instanceof Error ? e.message : String(e)}`)));
  return korijen;
}

function sadrzaj(ctx: Ctx, s: Sablon): HTMLElement[] {
  const p = poljaObrasca(ctx), stavke = stavkeOdjela(ctx), odsjeci = stavke.map(odsjekTekst);
  const ulaz = (): TekstUlaz => ({ odjel: ctx.odsjek.odjel, gj: ctx.odsjek.gj, odsjeci, polja: p.polja() });
  const gkovi = odsjeci.map((o) => o.gk);

  const upozorenja = [
    ...odsjeci.filter((o) => o.stabla === 0).map((o) => `Odsjek ${String(o.odsjek).padStart(2, "0")}: nije unesen broj doznačenih stabala (kartica Taksacioni podaci).`),
    ...odsjeci.filter((o) => o.razredi.every((x) => x === 0)).map((o) => `Odsjek ${String(o.odsjek).padStart(2, "0")}: nema doznačene mase.`),
  ];

  const auto = h("div", { className: "stack" });
  const osvjezi = (): void => {
    const u = ulaz();
    auto.replaceChildren(
      h("table", {}, h("thead", {}, h("tr", {}, ...["Odsjek", "GK", "Površina (ha)", "Stabla", "Masa (m³)", "Intenzitet lišćari", "Intenzitet četinari"].map((k) => h("th", {}, k)))),
        h("tbody", {}, ...odsjeci.map((o) => h("tr", {},
          ...[String(o.odsjek).padStart(2, "0"), String(o.gk), fmt(o.povrsina), String(o.stabla), fmt(o.razredi.reduce((a, b) => a + b, 0)),
            o.lis ? `${fmt(o.lis.ost, 1)} % (dozv. ${o.lis.doz === null ? "–" : fmt(o.lis.doz, 1)})` : "–",
            o.cet ? `${fmt(o.cet.ost, 1)} % (dozv. ${o.cet.doz === null ? "–" : fmt(o.cet.doz, 1)})` : "–"].map((k) => h("td", {}, k)))))),
      h("ul", { className: "warn ok" }, ...autoTekstovi(u, vrijednosti(s, u)).map((a) => h("li", {}, h("b", {}, `${a.naslov}: `), a.tekst))));
  };

  const polje = (ime: string, naslov: string, def: string, dugo: boolean): HTMLElement => {
    const spremljeno = p.polja()[ime] ?? "";
    const unos = dugo ? h("textarea", { rows: 3, value: spremljeno || def, maxLength: 3000 }) : h("input", { type: "text", value: spremljeno || def, maxLength: 400 });
    const znak = h("small", {}, spremljeno ? "uneseno" : "tekst iz uzorka – provjeri");
    unos.onchange = () => {
      const v = unos.value.trim();
      p.postavi(ime, v === def ? "" : v);
      znak.textContent = v === def ? "tekst iz uzorka – provjeri" : "uneseno";
      osvjezi();
    };
    return h("label", { className: dugo ? "siroko" : "" }, `${naslov} `, znak, unos);
  };

  const zad = zadano(s, ctx.odsjek.odjel, ctx.odsjek.gj, gkovi);
  const grupe = new Map<string, HTMLElement[]>();
  const dodaj = (g: string, el: HTMLElement): void => { grupe.set(g, [...(grupe.get(g) ?? []), el]); };
  dodaj("Podaci koji se unose jednom", polje("t_opcina", "Općina", zad["t_opcina"] ?? "", false));
  dodaj("Podaci koji se unose jednom", polje("t_godDoznake", "Godina doznake", zad["t_godDoznake"] ?? "", false));
  dodaj("Podaci koji se unose jednom", polje("t_godSjece", "Godina(e) sječe", zad["t_godSjece"] ?? "", false));
  dodaj("Podaci koji se unose jednom", polje("t_g_projektant", "Projektant (potpis)", zad["t_g_projektant"] ?? "", false));
  for (const gk of new Set(gkovi)) dodaj("Opis gazdinskih klasa (pamti se po GK za sve odjele)", polje(`t_g_gk_${gk}`, `Opis GK ${gk} („tj. …“)`, zad[`t_g_gk_${gk}`] ?? "", true));
  for (const r of RUCNO) dodaj(r.grupa, polje(r.ime, r.naslov, zad[r.ime] ?? "", r.dugo === true));
  dodaj("Intenzitet", polje("t_obrazlozenje", "Obrazloženje prekoračenja intenziteta (ako lišćari/četinari prelaze ŠGO)", zad["t_obrazlozenje"] ?? "", true));

  const word = h("button", { type: "button", className: "primary" }, "Preuzmi Word");
  word.onclick = () => {
    word.disabled = true;
    try { preuzmi(imeFajla("Tekstualni dio", ctx), new Blob([napraviTekst(s, ulaz()) as BlobPart], { type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" })); }
    catch (e) { ctx.toast(`Word fajl nije napravljen: ${e instanceof Error ? e.message : String(e)}`); }
    finally { word.disabled = false; }
  };
  osvjezi();
  return [
    h("p", { className: "note" }, `Tekstualni dio odjela ${ctx.odsjek.odjel} pravi se iz originalnog uzorka (odjel 5/2): raspored, tabele i slike ostaju isti. Brojevi (stabla, masa po razredima, m³/ha, intenzitet, dozvoljene štete, površine, GK) računaju se automatski. Štampa ide iz Worda. Tabela normalne zalihe i slike radnih kapaciteta ostaju iz uzorka – po potrebi ih izmijeni u Wordu.`),
    upozorenja.length ? h("ul", { className: "warn" }, ...upozorenja.map((x) => h("li", {}, x))) : h("span"),
    h("section", { className: "block" }, h("div", { className: "blockhead" }, h("h3", {}, "Automatski iz aplikacije"), word), h("div", { className: "scroll" }, auto)),
    h("section", { className: "block" }, h("h3", {}, "Stavke koje se moraju promijeniti"),
      h("p", { className: "note" }, "Dok polje ne izmijeniš, u dokument ide tekst iz uzorka (samo broj odjela i naziv GJ se zamijene). Sve što je za drugi odjel drugačije treba upisati ovdje."),
      ...[...grupe].map(([naziv, polja]) => h("details", { open: naziv.startsWith("Podaci") || naziv.startsWith("Opis") }, h("summary", {}, h("b", {}, naziv)), h("div", { className: "forma" }, ...polja)))),
  ];
}
