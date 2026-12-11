import { GRUPE, type Cjenovnik, type Grupa, type OdsjekState } from "../types";

export type Kategorija = "Oblovina" | "Ostalo tehničko" | "Prostorno";
export interface Sortiment { readonly id: string; readonly naziv: string; readonly kat: Kategorija }
const s = (id: string, naziv: string, kat: Kategorija): Sortiment => ({ id, naziv, kat });

export const NAZIV_GRUPE: Record<Grupa, string> = { cet: "Četinari", buk: "Bukva i ostali lišćari", plem: "Plemeniti lišćari", hrast: "Hrast" };

// Cijene nisu u kodu (repo je javan): dolaze iz fajla s elaboratom i mijenjaju se u kartici Cjenovnik.
export const SORTIMENTI: Record<Grupa, readonly Sortiment[]> = {
  cet: [
    s("fl", "Trupci F i L", "Oblovina"), s("pt1", "PT 1", "Oblovina"), s("pt2", "PT 2", "Oblovina"),
    s("pt3", "PT 3", "Oblovina"), s("obl", "Ostala oblovina", "Oblovina"),
    s("jam", "Jamsko drvo", "Ostalo tehničko"), s("sip", "Šip", "Ostalo tehničko"),
    s("tt", "TT", "Ostalo tehničko"), s("rd", "RD", "Ostalo tehničko"), s("std", "Škart", "Ostalo tehničko"),
    s("dugo", "Celuloza u dugom", "Prostorno"), s("cij", "Cijepana celuloza", "Prostorno"),
  ],
  buk: [
    s("fl", "Trupci F i L", "Oblovina"), s("pt1", "PT 1", "Oblovina"), s("pt2", "PT 2", "Oblovina"),
    s("pt3", "PT 3", "Oblovina"), s("obl", "Ostala oblovina", "Oblovina"),
    s("gule", "Gule", "Ostalo tehničko"), s("std", "Sitno tehničko", "Ostalo tehničko"),
    s("dugo", "Lišćari u dugom", "Prostorno"), s("cij", "Cijepano drvo", "Prostorno"),
  ],
  hrast: [
    s("fl", "Trupci F i L", "Oblovina"), s("pt1", "PT 1", "Oblovina"), s("pt2", "PT 2", "Oblovina"),
    s("pt3", "PT 3", "Oblovina"), s("obl", "Ostala oblovina", "Oblovina"),
    s("gule", "Gule", "Ostalo tehničko"), s("std", "Sitno tehničko", "Ostalo tehničko"),
    s("dugo", "Lišćari u dugom", "Prostorno"), s("cij", "Cijepano drvo", "Prostorno"),
  ],
  plem: [
    s("fl", "Trupci F i L", "Oblovina"), s("pt1", "PT 1", "Oblovina"), s("pt2", "PT 2", "Oblovina"),
    s("pt3", "PT 3", "Oblovina"), s("obl", "Ostala oblovina", "Oblovina"),
    s("gule", "Gule", "Ostalo tehničko"), s("std", "Sitno tehničko", "Ostalo tehničko"),
    s("dugo", "Lišćari u dugom", "Prostorno"), s("cij", "Cijepano drvo", "Prostorno"),
  ],
};

export const cijenaKljuc = (g: Grupa, id: string): string => `${g}.${id}`;
export const prazanCjenovnik = (): Cjenovnik =>
  Object.fromEntries(GRUPE.flatMap((g) => SORTIMENTI[g].map((x) => [cijenaKljuc(g, x.id), { prodaja: null, panj: null }] as const)));

export interface OmjerGrupe {
  readonly grupa: Grupa;
  readonly kolicine: Readonly<Record<string, number>>;
  readonly doznaka: number;
  readonly iskoristenje: number;
  readonly otpadak: number;
  readonly prihod: number;
  readonly naPanju: number;
}
export interface Omjer { readonly grupe: readonly OmjerGrupe[]; readonly upozorenja: readonly string[] }

const fmt = (x: number): string => x.toLocaleString("de-DE", { maximumFractionDigits: 2 });

// Otpadak se računa (doznaka − iskorištenje) umjesto da se unosi: tako ukupna masa uvijek odgovara doznaci.
export function izracunajOmjer(unos: OdsjekState["omjer"], doznaka: Record<Grupa, number>, cjenovnik: Cjenovnik): Omjer {
  const upozorenja: string[] = [];
  const grupe = GRUPE.map((grupa): OmjerGrupe => {
    const kolicine = unos[grupa];
    let iskoristenje = 0, prihod = 0, naPanju = 0;
    for (const x of SORTIMENTI[grupa]) {
      const q = kolicine[x.id] ?? 0;
      if (q === 0) continue;
      const c = cjenovnik[cijenaKljuc(grupa, x.id)];
      iskoristenje += q;
      prihod += q * (c?.prodaja ?? 0);
      naPanju += q * (c?.panj ?? 0);
      const fali = [c?.prodaja == null ? "prodajna" : "", c?.panj == null ? "na panju" : ""].filter(Boolean);
      if (fali.length) upozorenja.push(`${NAZIV_GRUPE[grupa]}, ${x.naziv}: nema cijene (${fali.join(", ")}), nije uračunato.`);
    }
    const dz = doznaka[grupa], otpadak = dz - iskoristenje;
    if (otpadak < -0.005) upozorenja.push(`${NAZIV_GRUPE[grupa]}: sortimenti (${fmt(iskoristenje)} m³) veći od doznake (${fmt(dz)} m³).`);
    else if (dz > 0 && iskoristenje === 0) upozorenja.push(`${NAZIV_GRUPE[grupa]}: ima doznaka ${fmt(dz)} m³, sortimenti nisu uneseni.`);
    return { grupa, kolicine, doznaka: dz, iskoristenje, otpadak, prihod, naPanju };
  });
  return { grupe, upozorenja };
}
