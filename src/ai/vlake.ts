// Dokument „Vlake“: spisak svih vlaka (krakova) s dužinama. Prosječna dužina = zbir dužina u metrima / broj vlaka.
import { broj } from "./omjerUsporedba";
import type { Nalaz } from "./racunskeProvjere";

const bez = (s: string): string => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/đ/g, "d");
const UKUPNO = /^(ukupno|suma|zbir|sveukupno)\b/, PROSJEK = /(prosjec|srednja|prosek)/;
const f = (x: number, d = 1): string => x.toLocaleString("de-DE", { minimumFractionDigits: d, maximumFractionDigits: d });

export interface Vlake { readonly stavke: { naziv: string; duzina: number }[]; readonly ukupno: number | null; readonly prosjek: number | null; readonly brojNaveden: number | null; readonly kmJedinica: boolean }

export function citajVlake(tekst: string): Vlake {
  const stavke: { naziv: string; duzina: number }[] = [];
  let ukupno: number | null = null, prosjek: number | null = null, brojNaveden: number | null = null, kol = -1, km = false;
  for (const l of tekst.split("\n")) {
    if (l.startsWith("## List:")) { kol = -1; continue; }
    const c = l.split(/\t| \|(?= |$)/).map((x) => x.trim());
    const k = bez(l);
    // Zaglavlje: pamti kolonu „dužina“ i jedinicu.
    const h = c.findIndex((x) => /duzin/.test(bez(x)) && broj(x) === null);
    if (h >= 0 && !PROSJEK.test(k) && !/^(ukupno|suma)/.test(bez(c[0] ?? ""))) { kol = h; km = /\(\s*km\s*\)|\bkm\b/.test(bez(c[h]!)); continue; }
    const prvi = bez(c.find((x) => x) ?? "");
    const brojevi = c.map((x, i) => ({ i, n: broj(x) })).filter((x) => x.n !== null && /\d/.test(c[x.i]!));
    if (PROSJEK.test(k)) { const n = [...brojevi].pop()?.n ?? broj(/(\d[\d.,]*)\s*(?:m\b|met)/.exec(l)?.[1] ?? "") ; if (n != null) prosjek = n; continue; }
    if (UKUPNO.test(prvi) || /ukupn\w*\s+(broj|duzin)/.test(k)) {
      if (/broj/.test(k) && brojevi.length) brojNaveden = [...brojevi].pop()!.n;
      else if (brojevi.length) ukupno = [...brojevi].pop()!.n;
      continue;
    }
    if (/broj vlaka|broj krakova/.test(k)) { const n = [...brojevi].pop()?.n; if (n != null) brojNaveden = n; continue; }
    if (!brojevi.length) continue;
    const nazivIdx = c.findIndex((x) => x !== "" && (broj(x) === null || x === c.find((y) => y !== "")));
    const uKoloni = kol >= 0 ? brojevi.find((x) => x.i === kol) : undefined;
    const d = (uKoloni ?? [...brojevi].pop()!).n!;
    if (!uKoloni && brojevi.length < 2 && nazivIdx === brojevi[0]!.i) continue; // samo jedan broj (npr. RB) bez dužine
    stavke.push({ naziv: c.find((x, i) => x !== "" && i !== (uKoloni ?? [...brojevi].pop()!).i) ?? String(stavke.length + 1), duzina: d });
  }
  return { stavke, ukupno, prosjek, brojNaveden, kmJedinica: km };
}

export function provjeriVlake(dok: string, tekst: string): Nalaz[] {
  const out: Nalaz[] = [];
  const nal = (ozb: Nalaz["ozb"], poruka: string): void => { out.push({ ozb, dok, poruka: `[vlake] ${poruka}` }); };
  const v = citajVlake(tekst), mul = v.kmJedinica ? 1000 : 1;
  if (!v.stavke.length) { nal("upozorenje", "Nije pronađen spisak vlaka s dužinama (očekuje se tabela: vlaka | dužina u metrima)."); return out; }
  const m = v.stavke.map((s) => s.duzina * mul), n = m.length, zbir = m.reduce((a, b) => a + b, 0), pros = zbir / n;
  if (!v.kmJedinica && m.every((x) => x < 10) && m.some((x) => x % 1 !== 0)) nal("upozorenje", "Sve dužine su manje od 10, moguće su u kilometrima: provjeri jedinicu (očekuju se metri).");
  m.forEach((x, i) => { if (x <= 0) nal("greška", `Vlaka „${v.stavke[i]!.naziv}“ ima dužinu ${f(x)} m (mora biti veća od 0).`); });
  const vidjeno = new Set<string>();
  for (const s of v.stavke) { const k = bez(s.naziv); if (vidjeno.has(k)) nal("upozorenje", `Vlaka „${s.naziv}“ se pojavljuje više puta u spisku.`); vidjeno.add(k); }
  if (v.brojNaveden !== null && v.brojNaveden !== n) nal("greška", `Navedeno je ${f(v.brojNaveden, 0)} vlaka, a u spisku ih je ${n}.`);
  if (v.ukupno !== null && Math.abs(v.ukupno * mul - zbir) > 1) nal("greška", `Ukupna dužina piše ${f(v.ukupno * mul)} m, a zbir dužina iz spiska je ${f(zbir)} m.`);
  // Prosjek se zaokružuje na najbliže 10 m (304 → 300, 306 → 310): ako je navedena vrijednost djeljiva sa 10, mora biti jednaka zaokruženom.
  if (v.prosjek !== null) {
    const naveden = v.prosjek * mul, zaokruzen = Math.round(pros / 10) * 10, okrugao = naveden % 10 === 0;
    if (okrugao ? naveden !== zaokruzen : Math.abs(naveden - pros) > 1) nal("greška", `Prosječna dužina vlake piše ${f(naveden, 0)} m, a zbir ${f(zbir, 0)} m podijeljen s ${n} vlaka daje ${f(pros)} m (zaokruženo ${f(zaokruzen, 0)} m).`);
  }
  if (v.prosjek === null) nal("upozorenje", `Prosječna dužina vlake nije navedena; iz spiska: ${f(zbir)} m / ${n} = ${f(pros)} m.`);
  return out;
}
