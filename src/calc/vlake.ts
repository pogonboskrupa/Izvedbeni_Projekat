// Traktorske vlake odjela. Spisak se čuva kao jedan tekst u obrascu ("2.3.1=580=2;…": broj, dužina u m, zona), da ne troši polja obrasca.
import { parseBroj } from "../parse";

export interface Vlaka { readonly broj: string; readonly duzina: number | null; readonly zona: number } // zona 0 = nije dodijeljena
export const MAX_VLAKA = 160; // 160 × najviše 24 znaka: polje obrasca prima 4000 znakova, duže bi bilo odsječeno
const MAX_DUZINA = 99_999;

const cisto = (s: string): string => s.replace(/[=;\s]/g, "").slice(0, 12);
export const zapisiVlake = (v: readonly Vlaka[]): string =>
  v.filter((x) => x.broj !== "" || x.duzina !== null).slice(0, MAX_VLAKA).map((x) => `${cisto(x.broj)}=${x.duzina === null ? "" : Math.round(Math.min(MAX_DUZINA, Math.max(0, x.duzina)) * 100) / 100}${x.zona ? `=${x.zona}` : ""}`).join(";");
export const citajSpisak = (t: string | undefined): Vlaka[] => (t ?? "").split(";").filter((x) => x !== "").map((x) => {
  const [broj = "", d = "", z = ""] = x.split("="), duzina = d === "" ? null : Number(d);
  return { broj, duzina: duzina !== null && Number.isFinite(duzina) ? duzina : null, zona: Number(z) || 0 };
});

const mjerljive = (v: readonly Vlaka[]): number[] => v.flatMap((x) => (x.duzina !== null && x.duzina > 0 ? [x.duzina] : []));
export const ukupnaDuzina = (v: readonly Vlaka[]): number => mjerljive(v).reduce((a, b) => a + b, 0);
// Zbir dužina / broj vlaka, na najbližih 10 m (304 → 300, 306 → 310).
export function prosjekVlaka(v: readonly Vlaka[]): number | null {
  const n = mjerljive(v).length;
  return n ? Math.round(ukupnaDuzina(v) / n / 10) * 10 : null;
}
// Dok nijedna vlaka nema zonu, prosjek odjela vrijedi za sve zone.
export const prosjekZone = (v: readonly Vlaka[], zona: number, brojZona: number): number | null =>
  prosjekVlaka(brojZona > 1 && v.some((x) => x.zona) ? v.filter((x) => x.zona === zona) : v);

export function provjeriSpisak(v: readonly Vlaka[], brojZona: number): string[] {
  const vidjeno = new Set<string>(), dupli = new Set<string>();
  for (const x of v) { if (x.broj === "") continue; if (vidjeno.has(x.broj)) dupli.add(x.broj); vidjeno.add(x.broj); }
  const bezDuzine = v.filter((x) => x.duzina === null || x.duzina <= 0), bezBroja = v.filter((x) => x.broj === "").length;
  const bezZone = brojZona > 1 && v.some((x) => x.zona) ? v.filter((x) => !x.zona || x.zona > brojZona).length : 0;
  return [
    ...(bezDuzine.length ? [`Bez dužine, ne ulaze u prosjek: ${bezDuzine.map((x) => x.broj || "?").join(", ")}.`] : []),
    ...(bezBroja ? [`Bez broja vlake: ${bezBroja}.`] : []),
    ...(dupli.size ? [`Broj vlake se ponavlja: ${[...dupli].join(", ")}.`] : []),
    ...(bezZone ? [`Bez transportne zone: ${bezZone}. Te vlake ne ulaze u prosjek nijedne zone.`] : []),
    ...(mjerljive(v).length && mjerljive(v).every((x) => x < 10) ? ["Sve dužine su manje od 10. Dužina se upisuje u metrima, ne u kilometrima."] : []),
  ];
}

// Spisak iz Worda, Excela ili zalijepljenog bloka: dužina je u koloni „dužina“ (ili zadnjoj), a broj vlake odmah ispred nje.
export function vlakeIzTeksta(tekst: string): Vlaka[] {
  let kolona = -1;
  return tekst.split(/\r?\n/).flatMap((l): Vlaka[] => {
    if (l.startsWith("## List:")) { kolona = -1; return []; }
    const c = l.split(/\t| \|(?= |$)/).map((x) => x.trim()), k = l.toLowerCase();
    if (/ukupno|suma|zbir|prosje/.test(k)) return [];
    if (/du[žz]ina/.test(k)) { kolona = c.findIndex((x) => /du[žz]ina/i.test(x)); return []; }
    while (kolona < 0 && c.length > 1 && c[c.length - 1] === "") c.pop();
    const i = kolona >= 0 ? kolona : c.length - 1, duzina = /\d/.test(c[i] ?? "") ? parseBroj((c[i] ?? "").replace(/\s*m$/i, "")) : null;
    return i > 0 && duzina !== null && c[i - 1] !== "" ? [{ broj: cisto(c[i - 1]!), duzina, zona: 0 }] : [];
  });
}
