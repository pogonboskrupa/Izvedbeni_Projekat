// Troškovi sječe i izvoza po cjenovniku usluga: količina sortimenta × cijena za kategoriju uslova rada.
import { SORTIMENTI } from "./omjer";
import { GRUPE, type Grupa, type OdsjekState } from "../types";
import type { Faza, Usluge } from "./cjenovnikFajl";

export interface UsloviZone { readonly naziv: string; readonly udio: number; readonly usluge: Usluge; readonly sjeca: number | null; readonly izvoz: number | null; readonly iznos: number | null; readonly zicara: boolean }
export interface TrosakRed { readonly naziv: string; readonly kolicina: number; readonly sjeca: number; readonly izvoz: number }
export interface Troskovi { readonly redovi: readonly TrosakRed[]; readonly sjeca: number; readonly izvoz: number; readonly upozorenja: readonly string[] }

const NAZIV: Record<string, string> = { trupci: "trupci", rudno: "rudno drvo", celuloza: "cijepana celuloza", "celuloza u dugom": "celuloza u dugom", skart: "škart", ogrijev: "cijepano drvo", "ogrijev u dugom": "ogrjev u dugom", gule: "gule" };
const vrstaUsluge = (g: Grupa, id: string): string => {
  if (g !== "cet") return id === "dugo" ? "ogrijev u dugom" : id === "cij" ? "ogrijev" : id === "gule" ? "gule" : "trupci";
  return id === "dugo" ? "celuloza u dugom" : id === "cij" ? "celuloza" : id === "std" ? "skart" : id === "rd" || id === "jam" ? "rudno" : "trupci";
};

export function kolicineUsluga(unos: OdsjekState["omjer"]): Readonly<Record<string, number>> {
  const out: Record<string, number> = {};
  for (const g of GRUPE) for (const s of SORTIMENTI[g]) {
    const q = unos[g][s.id] ?? 0;
    if (q <= 0) continue;
    const k = `${g === "cet" ? "cetinari" : "liscari"}|${vrstaUsluge(g, s.id)}`;
    out[k] = (out[k] ?? 0) + q;
  }
  return out;
}

export function izracunajTroskove(unos: OdsjekState["omjer"], zone: readonly UsloviZone[]): Troskovi {
  const upozorenja = new Set<string>();
  const redovi = Object.entries(kolicineUsluga(unos)).map(([k, q]): TrosakRed => {
    const [grupa = "", vrsta = ""] = k.split("|"), naziv = `${grupa === "cetinari" ? "Četinari" : "Lišćari"}: ${NAZIV[vrsta] ?? vrsta}`;
    let sjeca = 0, izvoz = 0;
    for (const z of zone) {
      const cijene = z.usluge[k], dio = q * z.udio;
      const dodaj = (faza: Faza, kat: number | null): number => {
        const red = cijene?.[faza];
        if (!red) return 0;
        const c = kat === null ? null : red[kat - 1] ?? null;
        if (c === null) { upozorenja.add(kat === null ? `${z.naziv}: kategorija (${faza === "sjeca" ? "sječa" : faza === "prerada" ? "iznos" : faza}) nije određena.` : `${naziv}, ${z.naziv}: cjenovnik nema cijenu (${faza === "sjeca" ? "sječa" : faza}).`); return 0; }
        return dio * c;
      };
      if (!cijene) upozorenja.add(`${naziv}: nema je u cjenovniku usluga.`);
      sjeca += dodaj("sjeca", z.sjeca);
      izvoz += dodaj("izvoz", z.izvoz) + dodaj("iznos", z.zicara ? z.izvoz : z.iznos) + dodaj("prerada", z.iznos);
      if (cijene && !cijene.izvoz && !cijene.iznos) upozorenja.add(`${naziv}, ${z.naziv}: cjenovnik nema cijenu izvoza.`);
    }
    return { naziv, kolicina: q, sjeca, izvoz };
  });
  const zbir = (f: (r: TrosakRed) => number): number => redovi.reduce((a, x) => a + f(x), 0);
  return { redovi, sjeca: zbir((r) => r.sjeca), izvoz: zbir((r) => r.izvoz), upozorenja: [...upozorenja] };
}
