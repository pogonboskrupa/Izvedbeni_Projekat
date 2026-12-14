// Detaljno poređenje „Omjera sortimenata“ iz Worda/Excela s omjerom koji aplikacija računa za odjel.
import { SORTIMENTI, type Kategorija } from "../calc/omjer";
import type { OdjelZbir } from "../calc/odjel";
import { GRUPE, type Grupa } from "../types";
import type { Nalaz } from "./racunskeProvjere";

const bez = (s: string): string => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/đ/g, "d");
// Naziv reda bez interpunkcije i „=“, da „UKUPNA DRVNA MASA =“ i „Ukupna drvna masa“ budu isto.
const kljuc = (s: string): string => bez(s).replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ").trim();

// Brojevi su u dokumentima „1.276,59“, „1276,59“ ili „1276.59“ (Excel).
export function broj(s: string): number | null {
  const t = s.replace(/[%\s ]/g, "");
  if (/^-?\d+(\.\d+)?[eE][-+]?\d+$/.test(t)) return Number(t); // Excel zna spremiti 2.66E-3
  if (!/^-?[\d.,]+$/.test(t) || !/\d/.test(t)) return null;
  const n = t.includes(",") ? t.replace(/\./g, "").replace(",", ".") : /^-?\d{1,3}(\.\d{3})+$/.test(t) ? t.replace(/\./g, "") : t;
  const v = Number(n);
  return Number.isFinite(v) ? v : null;
}

const NASLOV: readonly [RegExp, Grupa][] = [[/cetinar/, "cet"], [/hrast/, "hrast"], [/plemenit/, "plem"], [/liscar|bukv/, "buk"]];
export interface Red { readonly naziv: string; readonly q: number; readonly pct: number | null }
export interface Blok { readonly grupa: Grupa; readonly redovi: Red[] }

// Dijeli tekst na blokove po naslovu „KVALITETNI OMJER SORTIMENATA: KRUPNO DRVO - …“; red je „[RB] naziv količina [%] …“.
export function citajOmjer(tekst: string): { odjel: string | null; blokovi: Blok[] } {
  const linije = tekst.split("\n");
  const odjel = /\bodjel\s+([0-9]+(?:\s*\/\s*[0-9]+)?)/i.exec(linije.slice(0, 40).join("\n"))?.[1]?.replace(/\s+/g, "") ?? null;
  const blokovi: Blok[] = [];
  let trenutni: Blok | null = null;
  for (const l of linije) {
    const k = bez(l);
    if (/kvalitetni omjer sort/.test(k)) {
      const g = NASLOV.find(([re]) => re.test(k.split("krupno drvo")[1] ?? k))?.[1];
      trenutni = g ? { grupa: g, redovi: [] } : null;
      if (trenutni) blokovi.push(trenutni);
      continue;
    }
    if (!trenutni) continue;
    const c = l.split(/\t| \|(?= |$)/).map((x) => x.trim()).filter((x) => x !== "");
    const i = c.findIndex((x) => /[A-Za-zČĆŠŽĐčćšžđ]/.test(x) && !/^(rb|asortiman|kolicina|realizacija|razlika)/.test(bez(x)));
    if (i < 0) continue;
    const q = c.slice(i + 1).map(broj).find((x) => x !== null);
    if (q === undefined || q === null) continue;
    const prviPct = c.slice(i + 1).findIndex((x) => broj(x) !== null);
    const p = prviPct >= 0 ? c.slice(i + 1 + prviPct + 1).map((x) => ({ x, n: broj(x) })).find((x) => x.n !== null) : undefined;
    // Excel čuva postotak kao razlomak (0,328), Word kao „32,81%“.
    const pct = p?.n == null ? null : /%/.test(p.x) ? p.n : p.n <= 1.0001 ? p.n * 100 : p.n;
    trenutni.redovi.push({ naziv: c[i]!, q, pct });
  }
  return { odjel, blokovi };
}

const ZBIR: Record<Kategorija, string> = { Oblovina: "ukupno oblovine", "Ostalo tehničko": "ukupno", Prostorno: "ukupno prostorno" };
const NAZ: Record<Grupa, string> = { cet: "četinari", buk: "lišćari (bukva)", plem: "plemeniti lišćari", hrast: "hrast" };
const f2 = (x: number): string => x.toLocaleString("de-DE", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

// Redovi koje aplikacija očekuje za grupu: [naziv, količina].
function ocekivano(g: Grupa, z: OdjelZbir): { naziv: string; q: number; zbir: boolean }[] {
  const o = z.omjer.grupe[GRUPE.indexOf(g)]!, out: { naziv: string; q: number; zbir: boolean }[] = [];
  for (const kat of ["Oblovina", "Ostalo tehničko", "Prostorno"] as const) {
    const l = SORTIMENTI[g].filter((s) => s.kat === kat);
    l.forEach((s) => out.push({ naziv: s.naziv, q: z.unos[g][s.id] ?? 0, zbir: false }));
    out.push({ naziv: ZBIR[kat], q: l.reduce((a, s) => a + (z.unos[g][s.id] ?? 0), 0), zbir: true });
  }
  out.push({ naziv: "Iskorištenje", q: o.iskoristenje, zbir: true }, { naziv: "Otpadak", q: o.otpadak, zbir: true }, { naziv: "Ukupna drvna masa", q: z.doznaka[g], zbir: true });
  return out;
}

export function uporediOmjer(dok: string, tekst: string, z: OdjelZbir, odjel: string): Nalaz[] {
  const out: Nalaz[] = [];
  const nal = (ozb: Nalaz["ozb"], poruka: string): void => { out.push({ ozb, dok, poruka: `[omjer] ${poruka}` }); };
  const { odjel: dokOdjel, blokovi } = citajOmjer(tekst);
  if (!blokovi.length) { nal("upozorenje", "Nije pronađena nijedna tabela „Kvalitetni omjer sortimenata“ (provjeri da li je to list ODJEL ili Word omjer odjela)."); return out; }
  if (dokOdjel && dokOdjel.replace(/\s/g, "") !== odjel.replace(/\s/g, "")) nal("greška", `U dokumentu piše odjel ${dokOdjel}, a u aplikaciji je odjel ${odjel}.`);
  for (const g of GRUPE) {
    const blok = blokovi.find((b) => b.grupa === g), oc = ocekivano(g, z), dz = z.doznaka[g], naz = NAZ[g];
    if (!blok) { if (dz > 0.005) nal("greška", `Nedostaje tabela omjera za ${naz} (u aplikaciji doznaka ${f2(dz)} m³).`); continue; }
    if (dz <= 0.005 && blok.redovi.some((r) => r.q > 0)) nal("upozorenje", `Tabela ${naz} ima količine, a u aplikaciji nema doznake za ovu grupu.`);
    const mapa = new Map<string, Red>();
    for (const r of blok.redovi) if (!mapa.has(kljuc(r.naziv))) mapa.set(kljuc(r.naziv), r);
    const koristeno = new Set<string>();
    for (const e of oc) {
      const k = kljuc(e.naziv), r = mapa.get(k);
      if (!r) { nal("upozorenje", `${naz}: u dokumentu nema reda „${e.naziv}“ (u aplikaciji ${f2(e.q)} m³).`); continue; }
      koristeno.add(k);
      if (Math.abs(r.q - e.q) > 0.05) nal("greška", `${naz}, „${e.naziv}“: u dokumentu ${f2(r.q)} m³, u aplikaciji ${f2(e.q)} m³ (razlika ${f2(r.q - e.q)}).`);
      const dozDok = mapa.get("ukupna drvna masa")?.q ?? dz;
      if (r.pct !== null && dozDok > 0 && Math.abs(r.pct - (r.q / dozDok) * 100) > 0.15) nal("upozorenje", `${naz}, „${e.naziv}“: piše ${f2(r.pct)} %, a ${f2(r.q)} / ${f2(dozDok)} daje ${f2((r.q / dozDok) * 100)} %.`);
    }
    for (const r of blok.redovi) if (!koristeno.has(kljuc(r.naziv))) nal("upozorenje", `${naz}: red „${r.naziv}“ postoji u dokumentu, a aplikacija ga nema (npr. drugi naziv ili sortiment).`);
    // Unutrašnja računica dokumenta.
    const q = (n: string): number | undefined => mapa.get(n)?.q;
    const zbirRedova = (kat: Kategorija): number => SORTIMENTI[g].filter((s) => s.kat === kat).reduce((a, s) => a + (q(kljuc(s.naziv)) ?? 0), 0);
    for (const kat of ["Oblovina", "Ostalo tehničko", "Prostorno"] as const) {
      const u = q(ZBIR[kat]);
      if (u !== undefined && Math.abs(u - zbirRedova(kat)) > 0.05) nal("greška", `${naz}: „${ZBIR[kat].toUpperCase()}“ je ${f2(u)}, a redovi iznad daju ${f2(zbirRedova(kat))}.`);
    }
    const isk = q("iskoristenje"), otp = q("otpadak"), uk = q("ukupna drvna masa");
    const zbirKat = (["Oblovina", "Ostalo tehničko", "Prostorno"] as const).reduce((a, k) => a + zbirRedova(k), 0);
    if (isk !== undefined && Math.abs(isk - zbirKat) > 0.05) nal("greška", `${naz}: iskorištenje ${f2(isk)} ne odgovara zbiru sortimenata ${f2(zbirKat)}.`);
    if (isk !== undefined && otp !== undefined && uk !== undefined && Math.abs(isk + otp - uk) > 0.05) nal("greška", `${naz}: iskorištenje + otpadak (${f2(isk + otp)}) nije jednako ukupnoj masi ${f2(uk)}.`);
    if (otp !== undefined && otp < -0.005) nal("greška", `${naz}: otpadak je negativan (${f2(otp)}); sortimenti su veći od doznake.`);
  }
  return out;
}
