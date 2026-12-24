// CJENOVNIK_<godina>_KOMPLETAN.json → isti oblik listova kao Excel cjenovnik, da ostatak aplikacije ne razlikuje izvor.
// Uzimaju se samo dijelovi koji trebaju izvedbenom projektu (bez lovstva, sadnica, građe i sl.).
import type { CjenovnikFajl, List } from "./cjenovnikFajl";

type Red = Readonly<Record<string, unknown>>;
const t = (x: unknown): string => (typeof x === "number" ? String(x) : typeof x === "string" ? x.replace(/\s+/g, " ").trim() : "");
const c = (x: unknown): string => (typeof x === "number" ? String(x) : "–");

function poGrupama(redovi: readonly Red[], naslov: (r: Red) => string, celije: (r: Red) => string[]): string[][] {
  let zadnji = "";
  return redovi.flatMap((r) => {
    const n = naslov(r), red = celije(r);
    if (n === zadnji) return [red];
    zadnji = n;
    return [[n], red];
  });
}
const STAVKA: readonly (readonly [RegExp, string])[] = [[/sječe/i, "Sječa"], [/izvoza/i, "Izvoz"], [/iznosa/i, "Iznos"], [/prerade/i, "Prerada (samarica)"]];
const usluge = (redovi: readonly Red[], kategorija: number): string[][] => {
  const br = Array.from({ length: kategorija }, (_, i) => i + 1);
  return [["Usluga", ...br.flatMap((i) => [`Kategorija ${["I", "II", "III", "IV", "V"][i - 1]!}`, ""])], ["", ...br.flatMap(() => ["bez PDV", "sa PDV"])],
    ...poGrupama(redovi, (r) => `${t(r.grupa)} – ${t(r.sortiment).replace(/ \(.*\)$/, "")}`, (r) =>
      [STAVKA.find(([re]) => re.test(t(r.stavka)))?.[1] ?? t(r.stavka), ...br.flatMap((i) => [c(r[`kat${i}_bez`]), c(r[`kat${i}_sa`])])])];
};

export function izJsona(x: unknown, datum: number): CjenovnikFajl {
  const m = (typeof x === "object" && x !== null ? x : {}) as Red, dok = (m.dokument ?? {}) as Red;
  const dio = (br: string): Red[] => { const k = Object.keys(m).find((n) => n.startsWith(`${br}_`)); return k && Array.isArray(m[k]) ? m[k] as Red[] : []; };
  const godina = Number(/za (20\d\d)\. godinu/.exec(t(dok.naziv))?.[1]);
  const sortimenti = dio("01"), sjeca = dio("06");
  if (!godina || !sortimenti.length || !sjeca.length) throw new Error("Fajl nije cjenovnik (nema godine, sortimenata ili usluga sječe).");
  const listovi: List[] = [
    { naziv: "Sortimenti", redovi: [["Vrsta drveta", "Klasa / dimenzija", "JM", "Na panju", "", "Kod panja", "", "Međustovarište", ""], ["", "", "", ...["", "", ""].flatMap(() => ["bez PDV", "sa PDV"])],
      ...poGrupama(sortimenti, (r) => t(r.kategorija_sortimenta), (r) => [t(r.vrsta_sortiment), t(r.klasa_dimenzija), t(r.jedinica_mjere),
        ...["na_panju", "kod_panja", "medjustovariste"].flatMap((k) => [c(r[`${k}_bez_pdv`]), c(r[`${k}_sa_pdv`])])])] },
    { naziv: "Sječa i izvoz", redovi: usluge(sjeca, 5) },
    { naziv: "Žičara", redovi: usluge(dio("07"), 3) },
    { naziv: "Animal", redovi: [["Udaljenost (m)", "Povoljni uslovi", "", "Srednje povoljni", "", "Nepovoljni", ""], ["", ...["", "", ""].flatMap(() => ["bez PDV", "sa PDV"])],
      ...poGrupama(dio("08"), (r) => `${t(r.vrsta_usluge)}: ${t(r.sortiment)}`, (r) => [t(r.udaljenost_m), ...["povoljni", "srednje", "nepovoljni"].flatMap((k) => [c(r[`${k}_bez`]), c(r[`${k}_sa`])])])] },
    { naziv: "Prijevoz", redovi: [["Relacija (km)", "Oblovina četinara", "", "Oblovina lišćara", "", "Cijepano četinari", "", "Cijepano lišćari", ""], ["", ...["", "", "", ""].flatMap(() => ["bez PDV", "sa PDV"])],
      ...dio("09").map((r) => [t(r.relacija_km), ...["obl_cet", "obl_lis", "cij_cet", "cij_lis"].flatMap((k) => [c(r[`${k}_bez`]), c(r[`${k}_sa`])])]),
      ...poGrupama(dio("10"), () => "Utovar i istovar (bez PDV, sa PDV)", (r) => [t(r.vrsta_usluge), c(r.bez_pdv), c(r.sa_pdv)])] },
    { naziv: "Doznaka i projekti", redovi: poGrupama(dio("20"), (r) => t(r.tip), (r) => [t(r.stavka), t(r.jedinica_mjere), c(r.cijena)]) },
    { naziv: "Šumsko-uzgojni radovi", redovi: [["RB", "Faza rada", "JM", "Povoljni", "Srednje povoljni", "Nepovoljni"],
      ...poGrupama(dio("24"), (r) => t(r.sekcija), (r) => [t(r.rb), t(r.faza_rada), t(r.jedinica_mjere), c(r.povoljni_km), c(r.srednje_povoljni_km), c(r.nepovoljni_km)])] },
  ];
  const odluka = t(dok.odluka_broj);
  return { naziv: `Cjenovnik ${godina}${odluka ? ` (odluka ${odluka})` : ""}`, godina, datum, listovi: listovi.filter((l) => l.redovi.length > 2) };
}
