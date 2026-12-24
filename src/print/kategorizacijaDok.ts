// „Tabelarni prikaz elemenata za određivanje uslova rada“ po uzorku Tabelarni_prikaz_elemenata.doc (bez boja): jedna strana po zoni.
import { nazivKategorije, type Mjera, type Ocjena, type Stavka } from "../calc/kategorizacija";
import { par, tab, tx, type Blok, type Celija, type Dokument, type Tab, type Tekst } from "./blocks";
import { pr } from "./polja";

export interface ZonaDok { readonly zona: string; readonly animal: boolean; readonly sjeca: Ocjena; readonly izvoz: Ocjena; readonly iznos: Ocjena }

const broj = (x: number): string => pr(x, 2, false).replace(/,00$/, "").replace(/(,\d)0$/, "$1");
const c = (t: Celija["t"], o: Partial<Celija> = {}): Celija => ({ t, por: "c", ...o });
const B = { b: true } as const;
const veliko = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);

const vrijednost = (s: Stavka): string => {
  if (s.vrijednost === null) return s.mjera === "podmladak" ? veliko(s.razred) : s.razred;
  if (s.mjera === "trupciCet" || s.mjera === "trupciLis") return `${pr(s.vrijednost, 0, false)}%`;
  return broj(s.vrijednost) + (/nagib|kamen/i.test(s.mjera) ? "%" : "");
};
const bod = (s: Stavka): string => (s.bodovi === null ? "" : broj(s.bodovi));
const nadji = (o: Ocjena, ...m: Mjera[]): Stavka => o.stavke.find((s) => m.includes(s.mjera))!;

const glava = (odjel: string, gj: string, zona: string) => (stranica: readonly Tekst[] | null): Tab => tab([2704, 3600, 720, 720, 1072, 1104], [
  [{ logo: true }, c("Projekat za izvođenje", { b: true, pt: 14 }), c("Važi od:\n15.11.2007", { span: 2 }), c("Revizija:\n0"), c(stranica ? stranica.map((s) => ({ ...s, t: s.t.replace(": ", ":\n") })) : "{{stranica}}")],
  [c(`ŠGP "UNSKO" ODJEL ${odjel} G.J. "${gj.replace(/ /g, "-")}"${zona ? ` TRANSPORTNA ZONA ${zona}` : ""}`, { span: 3 }), { t: "   Oznaka: ", span: 3, pt: 12 }],
], { pt: 10, visine: [816, 400] });

function tabelaSjece(o: Ocjena): Tab {
  const red = (rb: number, naziv: string, s: Stavka): Celija[] => [c(String(rb), B), { t: naziv, b: true, span: 2 }, c(vrijednost(s), { span: 2 }), c(bod(s), B)];
  const cet = nadji(o, "trupciCet"), lis = nadji(o, "trupciLis"), trupci = (cet.bodovi ?? 0) + (lis.bodovi ?? 0);
  const prazno = { t: "", span: 3, bez: true } as const;
  return tab([912, 1728, 1728, 1776, 1088, 1248], [
    [c("Rd.br", { b: true, gore: true }), c("Elementi za sječu i izradu", { b: true, span: 2 }), c("Stvarni elementi", { b: true, span: 2 }), c("Bodovi", B)],
    red(1, "Nagib terena (%)", nadji(o, "nagib")), red(2, "Kamenitost (%)", nadji(o, "kamen")), red(3, "Gustina podmlatka", nadji(o, "podmladak")),
    red(4, "Gustina doznake (m³/ha)", nadji(o, "doznaka")), red(5, "Zapremina srednjeg stabla (m³)", nadji(o, "stablo")),
    [c("6", { b: true, redova: 2 }), { t: "Učešće trupaca\nu bruto masi", b: true, redova: 2, pt: 9 }, c("četinari", B), c(vrijednost(cet)), c(broj(cet.grupno ?? 0)), c(broj(trupci), { b: true, redova: 2 })],
    [c("lišćari", B), c(vrijednost(lis)), c(broj(lis.grupno ?? 0))],
    [prazno, c("Ukupno :", { b: true, span: 2 }), c(broj(o.ukupno))],
    [prazno, c("Kategorija :", { b: true, span: 2 }), c(nazivKategorije(o.kategorija), B)],
  ], { pt: 10, uvlaka: 304, visine: [608, 320, 320, 320, 340, 340, 340, 340, 320, 430] });
}

function tabelaVozila(o: Ocjena, sirine: readonly number[], redovi: readonly (readonly [string, Stavka])[], ukupno: string, kategorija: string): Tab {
  const d = nadji(o, "distanca"), m = d.vrijednost, dalje = m !== null && m > 500;
  const zap = (n: string, s: Stavka, i: number): Celija[] => [c(String(i + 2), B), { t: n, b: true, span: 2 }, c(vrijednost(s)), c(bod(s), B)];
  const prazno = { t: "", span: 3, bez: true } as const;
  return tab(sirine, [
    [c("Rd.br", { b: true, gore: true }), c("Elementi", { b: true, span: 2 }), c("Stvarni elementi", B), c("Bodovi", B)],
    [c("1", { b: true, redova: 2 }), { t: "Distanca\nprivlačenja", b: true, redova: 2 }, c("<=500", B), c(dalje ? "" : vrijednost(d)), c(dalje ? "" : bod(d), B)],
    [c(">500", B), c(dalje ? vrijednost(d) : ""), c(dalje ? bod(d) : "", B)],
    ...redovi.map(([n, s], i) => zap(n, s, i)),
    [prazno, c(ukupno, B), c(broj(o.ukupno), B)],
    [prazno, c(kategorija, B), c(nazivKategorije(o.kategorija), B)],
  ], { pt: 10, visina: 278, visine: [530] });
}

export function kategorizacijaDokument(odjel: string, gj: string, zone: readonly ZonaDok[]): Dokument {
  const naslov = (t: string, uvlaka: number): Blok => par([tx(t, B)], { pt: 10, uvlaka });
  const strana = (z: ZonaDok): Blok[] => [
    par([tx("Tabelarni prikaz elemenata za\nodređivanje uslova rada i kategorija terena u sječi i\nizvozu i iznosu drvnih sortimenata", B)], { por: "c", pt: 12, poslije: 240 }),
    naslov("SJEČA I IZRADA DRVNIH SORTIMENATA", 340), tabelaSjece(z.sjeca), par("", { pt: 10 }), par("", { pt: 10 }),
    naslov("IZVOZ DRVNIH SORTIMENATA", 110),
    tabelaVozila(z.izvoz, [1664, 1376, 2320, 2320, 1104], [
      ["Nagib terena %", nadji(z.izvoz, "izvozNagib")], ["Masa srednjeg komada", nadji(z.izvoz, "komad")], ["Kamenitost %", nadji(z.izvoz, "izvozKamen")],
      ["Stanje podloge", nadji(z.izvoz, "podloga")], ["Smjer vožnje (pad-uspon %)", nadji(z.izvoz, "smjer")], ["Količina trupaca po ha", nadji(z.izvoz, "trupciHa")],
    ], z.animal ? "Ukupno (+20 animal) :" : "Ukupno :", "Kategorija :"), par("", { pt: 10 }), par("", { pt: 10 }),
    naslov("IZNOS DRVNIH SORTIMENATA", 110),
    tabelaVozila(z.iznos, [1920, 1408, 2064, 2368, 1088], [
      ["Nagib terena %", nadji(z.iznos, "iznosNagib")], ["Kamenitost %", nadji(z.iznos, "iznosKamen")], ["Stanje podloge", nadji(z.iznos, "iznosPodloga")],
      ["Smjer vožnje (uspon-pad)", nadji(z.iznos, "iznosSmjer")], ["Količina ogrjeva po ha", nadji(z.iznos, "ogrjevHa")],
    ], "Ukupno :", "Kategorizacija :"),
  ];
  // Zaglavlje je u Wordu jedno za cijeli dokument, pa zona ide u njega samo kad je jedna; inače stoji iznad naslova strane.
  const jedna = zone.length === 1 ? zone[0]!.zona : "";
  return {
    zaglavlje: null, glava: glava(odjel, gj, jedna),
    strane: zone.map((z) => [...(zone.length > 1 ? [par([tx(`TRANSPORTNA ZONA ${z.zona}`, B)], { por: "c", pt: 10, poslije: 80 })] : []), ...strana(z)]),
  };
}
