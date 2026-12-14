// Zapisnik o pregledu odjela po uzorku Zapisnik.docx.
import { SORTIMENTI } from "../calc/omjer";
import type { OdjelZbir } from "../calc/odjel";
import type { Red } from "../calc/taksacija";
import { jeCetinar, sortirajVrste, zbir } from "../calc/vals";
import type { Grupa } from "../types";
import { linija, par, prazanPar, tab, tx, type Blok, type Celija, type Dokument, type Tab } from "./blocks";
import { pr, type Polja } from "./polja";

const SKRACENO: Record<string, string> = { "PLEMENITI LIŠĆARI": "Plemeniti lišćari", "OSTALI MEKI LIŠĆARI": "Meki lišćari", "OSTALI TVRDI LIŠĆARI": "Ostali tvrdi lišćari", "OSTALI ČETINARI": "Ostali četinari" };
const naziv = (v: string): string => SKRACENO[v] ?? v.charAt(0) + v.slice(1).toLowerCase();
const STALNE = ["JELA", "BUKVA", "PLEMENITI LIŠĆARI", "OSTALI MEKI LIŠĆARI"];
const proc = (x: number, ukupno: number): string => `${pr(ukupno > 0 ? (x / ukupno) * 100 : 0, 0)}%`;
const c = (t: Celija["t"], o: Partial<Celija> = {}): Celija => ({ t, ...o });

function tabelaMase(redovi: readonly Red[]): Tab {
  const masa = new Map<string, number>();
  for (const r of redovi) masa.set(r.vrsta, (masa.get(r.vrsta) ?? 0) + zbir(r.c));
  const vrste = (cet: boolean): string[] => sortirajVrste([...STALNE, ...masa.keys()].filter((v) => jeCetinar(v) === cet && (STALNE.includes(v) || (masa.get(v) ?? 0) > 0)));
  const cet = vrste(true), lis = vrste(false);
  const zbirVrsta = (l: readonly string[]): number => l.reduce((a, v) => a + (masa.get(v) ?? 0), 0);
  const ukupno = zbirVrsta(cet) + zbirVrsta(lis);
  const red = (v: string, b = false): Celija[] => {
    const m = masa.get(v) ?? 0;
    return [c(naziv(v)), c("-", { por: "c" }), c(m > 0 ? pr(m, 2, false) : "", { por: "c" }), c(m > 0 ? proc(m, ukupno) : "", { por: "c" })].map((x) => (b ? { ...x, b } : x));
  };
  const suma = (n: string, v: number): Celija[] => [c(n, { b: true }), c("-", { por: "c", b: true }), c(pr(v, 2, false), { por: "c", b: true }), c(proc(v, ukupno), { por: "c", b: true })];
  return tab([2453, 2452, 2947, 1958], [
    [c("Vrsta drveta", { por: "c" }), c("Sveukupna drvna masa", { por: "c" }), c([tx("Krupno drvo m"), tx("3", { sup: true })], { por: "c" }), c("%", { por: "c" })],
    ...cet.map((v) => red(v)), suma("Suma četinari", zbirVrsta(cet)),
    ...lis.map((v) => red(v)), ...Array.from({ length: Math.max(0, 6 - lis.length) }, () => [c(""), c("-", { por: "c" }), c(""), c("")]), suma("Suma lišćara", zbirVrsta(lis)),
    suma("Suma svih vrsta", ukupno),
  ], { pt: 11, isprekidano: true, visina: 280 });
}

interface Redak { readonly naziv: string; readonly q: number; readonly ukupno?: boolean }
// Trupci = oblovina; TT stubovi = TT + šip; škart/gule uključuju sitno tehničko i jamsko drvo.
function sortimenti(g: Grupa, z: OdjelZbir): { redovi: Redak[]; doz: number; otpadak: number } {
  const q = (id: string): number => z.unos[g][id] ?? 0;
  const ids = (kat: string): number => SORTIMENTI[g].filter((s) => s.kat === kat).reduce((a, s) => a + q(s.id), 0);
  const obla = ids("Oblovina") + q("rd") + q("tt") + q("sip");
  const prostorno = q("dugo") + q("cij");
  const ostalo = g === "cet" ? q("jam") + q("std") : q("gule") + q("std");
  const neto = obla + prostorno + ostalo, doz = z.doznaka[g];
  const cet = g === "cet";
  return {
    doz, otpadak: doz - neto,
    redovi: [
      { naziv: "Trupci I II III klasa", q: ids("Oblovina") }, { naziv: "Rudno drvo", q: q("rd") }, { naziv: "TT stubovi", q: q("tt") + q("sip") },
      { naziv: "Ukupno obla građa", q: obla, ukupno: true },
      { naziv: cet ? "Celuloza u dugom" : "Lišćari u dugom", q: q("dugo") }, { naziv: cet ? "Cijepana celuloza" : "Cijepano drvo", q: q("cij") },
      { naziv: "Ukupno prostorno", q: prostorno, ukupno: true },
      { naziv: cet ? "Škart" : "Gule", q: ostalo }, { naziv: "Otpadak", q: doz - neto }, { naziv: "Ukupno (neto):", q: neto, ukupno: true },
    ],
  };
}

function tabelaSortimenata(z: OdjelZbir): Tab {
  const lijevo = sortimenti("cet", z);
  const lis = (["buk", "plem", "hrast"] as const).map((g) => sortimenti(g, z));
  const desno = { doz: lis.reduce((a, x) => a + x.doz, 0), redovi: lis[0]!.redovi.map((r, i) => ({ ...r, q: lis.reduce((a, x) => a + x.redovi[i]!.q, 0) })) };
  const celije = (r: Redak, doz: number): Celija[] => [
    c(r.naziv, { b: r.ukupno }), c(r.q > 0 || r.ukupno ? pr(r.q, 2, false) : "", { por: "c", b: r.ukupno }), c(r.q > 0 || r.ukupno ? proc(r.q, doz) : "", { por: "c", b: r.ukupno })];
  return tab([2604, 1469, 879, 2642, 1466, 874], [
    [c("Vrsta sortimenta", { por: "c" }), c("Četinari", { por: "c" }), c("%", { por: "c" }), c("Vrsta sortimenta", { por: "c" }), c("Lišćari", { por: "c" }), c("%", { por: "c" })],
    ...lijevo.redovi.map((r, i) => [...celije(r, lijevo.doz), ...celije(desno.redovi[i]!, desno.doz)]),
  ], { pt: 11, isprekidano: true, visina: 280 });
}

const prazniRedovi = (p: Polja, prefiks: string, kolona: number, n: number): Celija[][] =>
  Array.from({ length: n }, (_, i) => Array.from({ length: kolona }, (__, j) => c(p[`${prefiks}${i + 1}_${j + 1}`] ?? "", { por: "c" })));

const uslovi = (sirine: readonly number[], zaglavlje: readonly string[], p: Polja, prefiks: string): Tab =>
  tab(sirine, [zaglavlje.map((t, i) => c(t, { por: i === 0 || sirine.length === 3 ? "l" : "c" })), ...prazniRedovi(p, prefiks, sirine.length, 4)],
    { pt: 11, isprekidano: true, visina: 300, uvlaka: 600 });

export function zapisnikDokument(odjel: string, gj: string, redovi: readonly Red[], z: OdjelZbir, p: Polja): Dokument {
  const clanovi = [p.clan1, p.clan2, p.clan3].map((m) => (m ?? "").trim());
  const prisutan = (p.prisutan ?? "").trim();
  const tekst = (t: string, o: Parameters<typeof par>[1] = {}): Blok => par(t, o);
  const zaglavljeBroja = tab([959, 2410], [[c("Broj:"), c(linija(p.broj ?? "", 15))], [c("Dana:"), c(linija(p.dana ?? "", 15))]], { bezOkvira: true, visina: 280 });
  const odluka = p.odluka?.trim() || "011-2726-1/24 od 1.10.2024. godine";
  const datum = (p.datumPregleda ?? "").trim();
  return {
    zaglavlje: "Zapisnik o pregledu odjela",
    strane: [
      [
        zaglavljeBroja, prazanPar(),
        tekst(`Komisija za pregled doznake imenovana od strane Nadzornog odbora ŠPD "UNSKO – SANSKE ŠUME" Bosanska Krupa Odlukom broj: ${odluka}, a na osnovu člana 43. Statuta ŠPD "UNSKO – SANSKE ŠUME" d.o.o. Bosanska Krupa i člana 2. i 18. Pravilnika o radu Nadzornog odbora, izvršila je pregled doznake dana ${linija(datum, 7)} godine i sačinila slijedeći`, { por: "j", prva: 567 }),
        prazanPar(), par([tx("Z A P I S N I K", { b: true })], { por: "c" }),
        par(`o pregledu odjela ${odjel} G. J. “${gj.replace(/ /g, "-")}”`, { por: "c" }), prazanPar(),
        tekst(`Dana ${linija(datum, 19)} godine, komisija u sastavu:`), prazanPar(),
        ...clanovi.map((m, i) => tekst(`${i + 1}. ${linija(m, 30)}`, { uvlaka: 2800 })), prazanPar(),
        tekst(`u prisustvu ${linija(prisutan, 22)} pregledala je odjel i izvedbeni projekat nakon čega je ustanovila slijedeće:`, { por: "j" }),
        tekst("1. Doznaka i izvedbeni projekat su urađeni prema postavkama važeće Š.P.O."), prazanPar(),
        tekst("2. Doznačena masa iznosi :"), tabelaMase(redovi),
      ],
      [
        tekst("3. Učešće sortimenata u doznačenoj masi krupnog drveta"), tabelaSortimenata(z), prazanPar(),
        tekst("4. U skladu sa Uputstvom za izradu projekta za izvođenje u ŠPD “UNSKO-SANSKE ŠUME” d.o.o. Bosanska Krupa broj: 021-1634-65/08 od 24.02. 2010. godine, predviđen je mogući obim odstupanja realizacije 15%-20%, od projektom predviđene doznačene količine drvne mase kada se pristupa izradi aneksa projekta.", { por: "j", prva: 567 }),
        prazanPar(), tekst("5. Uslovi rada – I faza (sječa)", { uvlaka: 284 }), prazanPar(),
        uslovi([4111, 4394], ["Gravitaciona zona", "Kategorija"], p, "uf"), prazanPar(),
        tekst("6. Uslovi rada za II fazu (izvoz, iznos)", { uvlaka: 284 }), prazanPar(),
        tekst("a) Obla građa", { uvlaka: 284 }), uslovi([2835, 2977, 2693], ["Gravitaciona zona", "Uslovi rada –kategorija", "Srednja udaljenost (m)"], p, "uo"), prazanPar(),
        tekst("b) Prostorno drvo", { uvlaka: 284 }), uslovi([2835, 2977, 2693], ["Gravitaciona zona", "Uslovi rada –kategorija", "Sred. udaljenost (m)"], p, "up"),
      ],
      [
        tekst(`7. Tehnološki  putevi izgradiće se u dužini od ${linija(p.putevi ?? "", 11)} km`, { uvlaka: 284 }), prazanPar(),
        tekst("8. Šumsko-uzgojni radovi", { uvlaka: 284 }), prazanPar(),
        tekst(`a) Pošumljavanje ${linija(p.pos_ha ?? "", 4)} ha, vrsta sadnica ${linija(p.pos_vrsta ?? "", 11)} kom.`, { uvlaka: 567 }),
        tekst(`b) Njega ${linija(p.njega_ha ?? "", 8)} ha, vrsta prorjede ${linija(p.njega_vrsta ?? "", 17)}`, { uvlaka: 567 }), prazanPar(),
        tekst("9. Rok završetka:", { uvlaka: 284 }),
        tekst(`a) I i II faza ${p.rok ?? ""}`, { uvlaka: 567 }), tekst("b) Važnost projekta 2 godine.", { uvlaka: 567 }),
        prazanPar(), prazanPar(),
        tab([5200, 4700], [
          [c("DOSTAVITI:", { bez: true }), c("KOMISIJA:", { bez: true, por: "c" })],
          [c("1. Pogon gosp. za opć. Bos. Krupa x 2", { bez: true }), c("1. _____________________", { bez: true, por: "c" })],
          [c("2. Sektor pripreme proizvodnje", { bez: true }), c("", { bez: true })],
          [c("3. Kantonalna uprava za šumarstvo", { bez: true }), c("2. _____________________", { bez: true, por: "c" })],
          [c("4. a/a", { bez: true }), c("", { bez: true })],
          [c("", { bez: true }), c("3. _____________________", { bez: true, por: "c" })],
        ], { bezOkvira: true, visina: 280 }),
      ],
    ],
  };
}
