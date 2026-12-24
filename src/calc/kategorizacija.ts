// Kategorizacija uslova rada po Odluci NO br. 011-576-2/06 od 28.02.2006.: bodovi po elementima, zbir i kategorija.
// Jedini izvor tabela bodovanja, i za kalkulator i za provjeru projekata.

// `do` je gornja granica razreda (uključivo); bez nje se razred bira ručno.
export interface Razred { readonly opis: string; readonly bodovi: number; readonly do?: number }
export type Skala = readonly Razred[];
const r = (opis: string, bodovi: number, gornja?: number): Razred => ({ opis, bodovi, do: gornja });
const ISPOD_20 = 20 - 1e-9; // tačno 20 m³/ha pripada razredu 20–30

const KAMEN_SJECA = [r("oko 15% površine", 5, 15), r("16–25%", 10, 25), r("26–50%", 20, 50), r("51–75%", 35, 75)] as const;
export const SKALE = {
  sjecaNagib: [r("0–15%", 5, 15), r("16–30%", 15, 30), r("31–45%", 25, 45), r("46–60%", 35, 60), r("61–75%", 55, 75), r("76–100%", 75, Infinity)],
  sjecaKamen: [...KAMEN_SJECA, r("kamen bez stijena na cijeloj površini", 55), r("kamen sa stijenama na cijeloj površini", 75)],
  podmladak: [r("malo ga ima i ne smeta u radu", 0), r("manje grupe na dijelu površine", 5), r("male grupe na cijeloj površini", 10),
    r("ravnomjerno na cijeloj površini", 15), r("ravnomjerno – gust", 20), r("ravnomjerno – izuzetno gust", 25)],
  doznaka: [r("do 20", 100, 20), r("21–40", 80, 40), r("41–60", 60, 60), r("61–80", 40, 80), r("81–100", 20, 100), r("preko 100", 10, Infinity)],
  stablo: [r("0,3 i manje", 100, 0.3), r("0,31–0,6", 80, 0.6), r("0,61–1,2", 60, 1.2), r("1,21–1,8", 40, 1.8), r("1,81–2,5", 20, 2.5), r("iznad 2,5", 10, Infinity)],
  // Puni bodovi grupe; u zbir ulazi polovina po grupi, osim kod čiste sastojine.
  trupciCet: [r("31–40", 80, 40), r("41–50", 60, 50), r("51–60", 40, 60), r("61–65", 30, 65), r("66–70", 20, 70), r("preko 70", 10, Infinity)],
  trupciLis: [r("16–25", 80, 25), r("26–35", 60, 35), r("36–45", 40, 45), r("46–50", 30, 50), r("51–55", 20, 55), r("preko 55", 10, Infinity)],
  nagib: [r("do 10%", 10, 10), r("11–20%", 30, 20), r("21–30%", 40, 30), r("iznad 30%", 50, Infinity)],
  kamen: [r("oko 15% površine", 10, 15), r("16–25%", 20, 25), r("26–50%", 30, 50), r("51–75%", 40, 75), r("iznad 75%", 50, Infinity)],
  komad: [r("do 0,5", 25, 0.5), r("0,5–1,0", 20, 1), r("1–1,5", 15, 1.5), r("1,5–1,8", 10, 1.8), r("1,8–2,5", 5, 2.5), r("iznad 2,5", 0, Infinity)],
  podloga: [r("suha do vlažna", 5), r("mokra", 20), r("zamrznuta – snježna", 15), r("močvarna", 25)],
  smjer: [r("100% pad", 0), r("80% pad – 20% uspon", 10), r("60% pad – 40% uspon", 20), r("40% pad – 60% uspon", 30), r("20% pad – 80% uspon", 40), r("100% uspon", 50)],
  poHa: [r("ispod 20", 50, ISPOD_20), r("20–30", 40, 30), r("30–40", 30, 40), r("40–50", 20, 50), r("50–60", 10, 60), r("iznad 60 m³/ha", 0, Infinity)],
  zicaNagib: [r("30–40%", 75, 40), r("40–50%", 100, 50), r("50–60%", 125, 60), r("60–70%", 150, 70)],
  zicaIzvozNagib: [r("30–40%", 95, 40), r("40–50%", 105, 50), r("50–60%", 115, 60), r("60–70%", 125, 70)],
  zicaIzvozKamen: [r("oko 15%", 5, 15), r("16–25%", 10, 25), r("26–50%", 15, 50), r("iznad 50%", 25, Infinity)],
  zicaPoHa: [r("ispod 20", 100, ISPOD_20), r("20–30", 90, 30), r("30–40", 80, 40), r("40–50", 70, 50), r("50–60", 60, 60), r("iznad 60 m³/ha", 50, Infinity)],
} as const satisfies Record<string, Skala>;
export type ImeSkale = keyof typeof SKALE;
// Ispod ove vrijednosti Odluka nema razred, pa se bira ručno.
const DONJA: Partial<Record<ImeSkale, number>> = { trupciCet: 30, trupciLis: 15 };

const DISTANCA: readonly (readonly [number, number])[] = [[100, 105], [200, 115], [300, 137], [400, 152], [500, 170], [600, 185], [700, 202], [800, 217], [900, 232], [1000, 250]];
const DISTANCA_ZICE: readonly (readonly [number, number])[] = [[200, 205], [300, 220], [400, 235], [500, 250]];
export const IZNOS_DODATAK_M = 50;

// Između tabličnih distanci bodovi se interpoliraju; van raspona vrijedi krajnja vrijednost.
export function bodoviDistance(m: number, zicara = false): number {
  const t = zicara ? DISTANCA_ZICE : DISTANCA, x = Math.min(Math.max(m, t[0]![0]), t[t.length - 1]![0]);
  const i = Math.min(Math.max(t.findIndex(([d]) => d >= x), 1), t.length - 1), [d0, b0] = t[i - 1]!, [d1, b1] = t[i]!;
  return Math.round(b0 + ((x - d0) / (d1 - d0)) * (b1 - b0));
}

export const GRANICE = { sjeca: [50, 120, 180, 300, Infinity], izvoz: [180, 230, 280, 330, Infinity], zicaSjeca: [120, 280, Infinity], zicaIzvoz: [408, 457, Infinity] } as const;
export const kategorijaBodova = (bodovi: number, granice: readonly number[]): number => granice.findIndex((g) => bodovi <= g) + 1;
export const RIMSKI = ["I", "II", "III", "IV", "V"] as const;
const REDNI = ["prva", "druga", "treća", "četvrta", "peta"] as const;
export const nazivKategorije = (k: number | null, razmak = true): string => (k === null ? "–" : `${RIMSKI[k - 1]}${razmak ? " " : ""}(${REDNI[k - 1]})`);

// Razred iz vrijednosti; null = van tabele, bira se ručno.
export function razredZa(ime: ImeSkale, x: number): number | null {
  if (x <= (DONJA[ime] ?? -Infinity) || (ime.startsWith("zica") && ime.endsWith("Nagib") && x < 30)) return null;
  const i = (SKALE[ime] as Skala).findIndex((s) => s.do !== undefined && x <= s.do);
  return i < 0 ? null : i;
}

export interface Unos {
  readonly zicara: boolean; readonly animal: boolean; readonly cista: boolean;
  // broj = izmjerena vrijednost; za podmladak, podlogu i smjer se unosi samo razred
  readonly vrijednosti: Readonly<Partial<Record<Mjera, number>>>;
  readonly razredi: Readonly<Partial<Record<Mjera, number>>>; // ručno izabrani razred (indeks)
}
export type Mjera = "nagib" | "kamen" | "podmladak" | "doznaka" | "stablo" | "trupciCet" | "trupciLis"
  | "distanca" | "komad" | "podloga" | "smjer" | "trupciHa"
  | "iznosNagib" | "iznosKamen" | "iznosPodloga" | "iznosSmjer" | "ogrjevHa" | "izvozNagib" | "izvozKamen";

export interface Stavka {
  readonly mjera: Mjera; readonly naziv: string; readonly skala: ImeSkale | null;
  readonly vrijednost: number | null; readonly razred: string; readonly bodovi: number | null;
  readonly rucno: boolean; // vrijednost je van tabele: mora se izabrati razred
  readonly grupno?: number; // učešće trupaca: puni bodovi grupe
}
export interface Ocjena { readonly stavke: readonly Stavka[]; readonly dodatak: number; readonly ukupno: number; readonly kategorija: number | null; readonly nedostaje: readonly string[] }

function stavka(u: Unos, mjera: Mjera, naziv: string, skala: ImeSkale): Stavka {
  const x = u.vrijednosti[mjera] ?? null, izmjereno = x === null ? null : razredZa(skala, x);
  const s = SKALE[skala] as Skala, poIzboru = s.every((q) => q.do === undefined);
  // Ručni izbor vrijedi samo kad ga tabela traži, da stari izbor ne ostane na snazi nakon promjene načina rada.
  const i = izmjereno ?? (poIzboru || x !== null ? u.razredi[mjera] ?? null : null), raz = i === null ? undefined : s[i];
  return { mjera, naziv, skala, vrijednost: x, razred: raz?.opis ?? "", bodovi: raz?.bodovi ?? null, rucno: poIzboru || (izmjereno === null && x !== null) };
}
function distanca(u: Unos, dodatak: number): Stavka {
  const m = u.vrijednosti.distanca, x = m === undefined ? null : m + dodatak;
  return { mjera: "distanca", naziv: "Distanca privlačenja (m)", skala: null, vrijednost: x, razred: "", bodovi: x === null ? null : bodoviDistance(x, u.zicara), rucno: false };
}
const zbroji = (stavke: readonly Stavka[], granice: readonly number[], dodatak = 0): Ocjena => {
  const ukupno = stavke.reduce((a, s) => a + (s.bodovi ?? 0), 0) + dodatak;
  const nedostaje = stavke.filter((s) => s.bodovi === null).map((s) => s.naziv);
  return { stavke, dodatak, ukupno, nedostaje, kategorija: nedostaje.length ? null : kategorijaBodova(ukupno, granice) };
};

export function ocijeniSjecu(u: Unos): Ocjena {
  const grupe = [stavka(u, "trupciCet", "Učešće trupaca: četinari (%)", "trupciCet"), stavka(u, "trupciLis", "Učešće trupaca: lišćari (%)", "trupciLis")];
  // Grupa bez trupaca (0 %) ne nosi bodove; ako nema nijedne, podatak nedostaje.
  const ima = (s: Stavka): boolean => (s.vrijednost ?? 0) > 0;
  const aktivne = grupe.filter(ima).length, dio = u.cista && aktivne === 1 ? 1 : 0.5;
  const trupci = grupe.map((s): Stavka => {
    if (!ima(s) && aktivne > 0) return { ...s, razred: "nema", bodovi: 0, grupno: 0, rucno: false };
    return s.bodovi === null || aktivne === 0 ? { ...s, bodovi: null } : { ...s, grupno: s.bodovi * dio, bodovi: s.bodovi * dio };
  });
  return zbroji([
    stavka(u, "nagib", "Nagib terena (%)", u.zicara ? "zicaNagib" : "sjecaNagib"), stavka(u, "kamen", "Kamenitost (%)", "sjecaKamen"),
    stavka(u, "podmladak", "Gustina podmlatka", "podmladak"), stavka(u, "doznaka", "Gustina doznake (m³/ha)", "doznaka"),
    stavka(u, "stablo", "Zapremina srednjeg stabla (m³)", "stablo"), ...trupci,
  ], u.zicara ? GRANICE.zicaSjeca : GRANICE.sjeca);
}

// Nagib i kamenitost se za izvoz preuzimaju iz sječe, a za iznos iz izvoza, dok se posebno ne upišu.
function naslijedi(u: Unos, meta: Mjera, izvori: readonly Mjera[]): Unos {
  const m = [meta, ...izvori].find((k) => u.vrijednosti[k] !== undefined);
  const v = m === undefined ? undefined : u.vrijednosti[m];
  const raz = [meta, ...izvori].find((k) => u.razredi[k] !== undefined);
  return { ...u, vrijednosti: { ...u.vrijednosti, ...(v === undefined ? {} : { [meta]: v }) },
    razredi: { ...u.razredi, ...(raz === undefined ? {} : { [meta]: u.razredi[raz]! }) } };
}

export function ocijeniIzvoz(u0: Unos): Ocjena {
  const u = naslijedi(naslijedi(u0, "izvozNagib", ["nagib"]), "izvozKamen", ["kamen"]);
  if (u.zicara) return zbroji([
    distanca(u, 0), stavka(u, "izvozNagib", "Nagib terena (%)", "zicaIzvozNagib"), stavka(u, "izvozKamen", "Kamenitost (%)", "zicaIzvozKamen"),
    stavka(u, "trupciHa", "Oblovina po ha (m³/ha)", "zicaPoHa")], GRANICE.zicaIzvoz);
  return zbroji([
    distanca(u, 0), stavka(u, "izvozNagib", "Nagib terena (%)", "nagib"), stavka(u, "komad", "Masa srednjeg komada (m³)", "komad"),
    stavka(u, "izvozKamen", "Kamenitost (%)", "kamen"), stavka(u, "podloga", "Stanje podloge", "podloga"),
    stavka(u, "smjer", "Smjer vožnje (pad–uspon)", "smjer"), stavka(u, "trupciHa", "Trupci po ha (m³/ha)", "poHa"),
  ], GRANICE.izvoz, u.animal ? 20 : 0);
}

export function ocijeniIznos(u0: Unos): Ocjena {
  const u = [["iznosNagib", ["izvozNagib", "nagib"]], ["iznosKamen", ["izvozKamen", "kamen"]], ["iznosPodloga", ["podloga"]], ["iznosSmjer", ["smjer"]]]
    .reduce<Unos>((a, [m, iz]) => naslijedi(a, m as Mjera, iz as Mjera[]), u0);
  return zbroji([
    distanca(u, IZNOS_DODATAK_M), stavka(u, "iznosNagib", "Nagib terena (%)", "nagib"), stavka(u, "iznosKamen", "Kamenitost (%)", "kamen"),
    stavka(u, "iznosPodloga", "Stanje podloge", "podloga"), stavka(u, "iznosSmjer", "Smjer vožnje (pad–uspon)", "smjer"),
    stavka(u, "ogrjevHa", "Ogrjev po ha (m³/ha)", "poHa"),
  ], GRANICE.izvoz);
}
