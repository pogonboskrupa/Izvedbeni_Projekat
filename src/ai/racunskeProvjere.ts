import { parseBroj } from "../parse";
import type { OdsjekTekst } from "../print/tekstDok";

// Ugrađene provjere (bez AI-ja): računaju se brojevi koje piše u tekstu i tabelama dokumenta i upoređuju međusobno i s podacima iz aplikacije.
export type Ozbiljnost = "greška" | "upozorenje";
export interface Nalaz { readonly ozb: Ozbiljnost; readonly dok: string; readonly poruka: string }

const n = (s: string | undefined): number | null => (s === undefined ? null : parseBroj(s.trim()));
const f = (x: number): string => x.toLocaleString("de-DE", { maximumFractionDigits: 2 });
const blizu = (a: number, b: number, tol: number): boolean => Math.abs(a - b) <= tol;
const BROJ_RIJECIMA: Record<string, number> = { jedan: 1, dva: 2, tri: 3, "četiri": 4, pet: 5, "šest": 6, sedam: 7, osam: 8, devet: 9, deset: 10 };

interface Blok { readonly odsjek: string; readonly stabla: number; readonly masa: number; readonly ha: number; readonly staHa: number; readonly razredi: number[]; readonly ukupno: number | null; readonly maHaTab: number | null; readonly posto: (number | null)[] }

function blokovi(linije: readonly string[]): Blok[] {
  const r: Blok[] = [];
  linije.forEach((l, i) => {
    const m = /U odjelu\s+\S+?,?\s*(?:odsjek\s+(\d+))?\s+ukupno je doznačeno\s+(\d+)\s+stabal\w*,\s*ukupne drvne mase\s+([\d.,]+)\s*m3.*?po hektaru je doznačeno\s+(\d+)\s+stabal\w*,\s*odnosno\s+([\d.,]+)\s*m3\/ha/.exec(l);
    if (!m) return;
    const sljedece = linije.slice(i + 1, i + 5);
    const m3 = sljedece.find((x) => /^m3\s*\|/.test(x))?.split("|").slice(1).map((x) => n(x)) ?? [];
    const pr = sljedece.find((x) => /^%\s*\|/.test(x))?.split("|").slice(1).map((x) => n(x.replace("%", ""))) ?? [];
    r.push({ odsjek: m[1] ?? "", stabla: Number(m[2]), masa: n(m[3]) ?? NaN, ha: n(m[5]) ?? NaN, staHa: Number(m[4]),
      razredi: m3.slice(0, 6).map((x) => x ?? NaN), ukupno: m3[6] ?? null, maHaTab: m3[7] ?? null, posto: pr.slice(0, 7) });
  });
  return r;
}

const povrsine = (tekst: string): Map<string, number> => {
  const mapa = new Map<string, number>();
  for (const m of tekst.matchAll(/(?:odsjek\s+(\d+),\s*)?površine\s+([\d.,]+)\s*ha\s+pripada\s+(\d{4})-oj/g)) mapa.set(m[1] ?? "", n(m[2]) ?? NaN);
  return mapa;
};
const klase = (tekst: string): Map<string, string> => {
  const mapa = new Map<string, string>();
  for (const m of tekst.matchAll(/(?:odsjek\s+(\d+),\s*)?površine\s+[\d.,]+\s*ha\s+pripada\s+(\d{4})-oj/g)) mapa.set(m[1] ?? "", m[2]!);
  return mapa;
};

export function provjeriTekstualniDio(dok: string, tekst: string, app: readonly OdsjekTekst[] | null): Nalaz[] {
  const out: Nalaz[] = [];
  const dodaj = (ozb: Ozbiljnost, poruka: string): void => { out.push({ ozb, dok, poruka }); };
  const linije = tekst.split("\n");
  const bl = blokovi(linije), pov = povrsine(tekst), gk = klase(tekst);
  const oznaka = (b: Blok): string => (b.odsjek ? `odsjek ${b.odsjek}` : "odjel");

  for (const b of bl) {
    const o = oznaka(b), P = pov.get(b.odsjek);
    if (b.razredi.length === 6 && b.razredi.every((x) => Number.isFinite(x))) {
      const zbir = b.razredi.reduce((a, c) => a + c, 0);
      if (!blizu(zbir, b.masa, 0.05)) dodaj("greška", `${o}: razredi u tabeli daju ${f(zbir)} m³, a ukupno piše ${f(b.masa)} m³.`);
      if (b.ukupno !== null && !blizu(b.ukupno, b.masa, 0.005)) dodaj("greška", `${o}: tabela ima ukupno ${f(b.ukupno)} m³, rečenica ${f(b.masa)} m³.`);
      b.razredi.forEach((v, i) => {
        const p = b.posto[i];
        if (p != null && b.masa > 0 && Math.abs(Math.round((v / b.masa) * 100) - p) > 1) dodaj("upozorenje", `${o}: razred ${["5-10", "11-20", "21-30", "31-50", "51-80", "80<"][i]} je ${f(v)} m³ (${f((v / b.masa) * 100)} %), a piše ${p} %.`);
      });
      const sp = b.posto.slice(0, 6).filter((x): x is number => x != null).reduce((a, c) => a + c, 0);
      if (b.posto.length >= 6 && Math.abs(sp - 100) > 2) dodaj("upozorenje", `${o}: procenti razreda se zbrajaju u ${sp} %.`);
    }
    if (b.maHaTab !== null && !blizu(b.maHaTab, b.ha, 0.005)) dodaj("greška", `${o}: m³/ha u tabeli (${f(b.maHaTab)}) i u rečenici (${f(b.ha)}) se razlikuju.`);
    if (P && Number.isFinite(P) && P > 0) {
      if (!blizu(b.masa / P, b.ha, 0.02)) dodaj("greška", `${o}: ${f(b.masa)} m³ / ${f(P)} ha = ${f(b.masa / P)} m³/ha, a piše ${f(b.ha)}.`);
      if (Math.abs(b.stabla / P - b.staHa) > 1) dodaj("greška", `${o}: ${b.stabla} stabala / ${f(P)} ha = ${f(b.stabla / P)} po ha, a piše ${b.staHa}.`);
    } else dodaj("upozorenje", `${o}: nije pronađena površina u opisu, m³/ha i stabla/ha se ne mogu provjeriti.`);
  }

  const ukStabla = /Ukupan broj doznačenih stabala je\s+(\d+)/.exec(tekst)?.[1];
  if (ukStabla && bl.length && Number(ukStabla) !== bl.reduce((a, b) => a + b.stabla, 0)) dodaj("greška", `Uvod piše ${ukStabla} doznačenih stabala, a odsjeci zajedno imaju ${bl.reduce((a, b) => a + b.stabla, 0)}.`);

  const ukPov = /Ukupna površina odjela je\s+([\d.,]+)\s*ha(?:\s+i ima\s+(\w+)\s+odsjek)?/.exec(tekst);
  if (ukPov && pov.size) {
    const zbir = [...pov.values()].reduce((a, c) => a + c, 0);
    if (!blizu(zbir, n(ukPov[1]) ?? NaN, 0.01)) dodaj("greška", `Ukupna površina piše ${ukPov[1]} ha, a odsjeci se zbrajaju u ${f(zbir)} ha.`);
    const rijec = ukPov[2] ? BROJ_RIJECIMA[ukPov[2].toLowerCase()] : undefined;
    if (rijec !== undefined && rijec !== pov.size) dodaj("greška", `Piše da odjel ima ${ukPov[2]} odsjeka, a opisano ih je ${pov.size}.`);
  }

  const tab = (naziv: string): string | undefined => linije.find((l) => l.startsWith(`${naziv} |`))?.split("|")[1]?.trim();
  const tabPov = tab("Površina"), tabGk = tab("Gazdinska klasa");
  if (tabPov && pov.size) {
    const dijelovi = [...tabPov.matchAll(/(?:(\d+)-)?([\d.,]+)\s*ha/g)];
    const zbir = dijelovi.reduce((a, m) => a + (n(m[2]) ?? 0), 0), ocekivano = [...pov.values()].reduce((a, c) => a + c, 0);
    if (!blizu(zbir, ocekivano, 0.01)) dodaj("greška", `Tabela okoliša ima površinu ${tabPov} (zbir ${f(zbir)} ha), a opis odsjeka ${f(ocekivano)} ha.`);
  }
  if (tabGk && gk.size) {
    const u = [...tabGk.matchAll(/(?:(\d+)-)?(\d{4})/g)].map((m) => m[2]!).sort().join(","), o = [...gk.values()].sort().join(",");
    if (u !== o) dodaj("greška", `Tabela okoliša ima gazdinske klase ${tabGk}, a opis odsjeka ${[...gk.values()].join(", ")}.`);
  }

  for (const m of tekst.matchAll(/intenzitet zahvata za (\S+) iznosi\s+([\d.,]+)\s*%(?:\s+i prelazi dozvoljeni intenzitet po ŠGO koji iznosi\s+([\d.,]+)\s*%|\s+i u granicama je dozvoljenog intenziteta po ŠGO od\s+([\d.,]+)\s*%)?/g)) {
    const ost = n(m[2]), pr = n(m[3]), ug = n(m[4]);
    if (ost !== null && pr !== null && ost <= pr) dodaj("greška", `Intenzitet za ${m[1]}: piše da prelazi dozvoljeni, a ${f(ost)} % ≤ ${f(pr)} %.`);
    if (ost !== null && ug !== null && ost > ug + 0.05) dodaj("greška", `Intenzitet za ${m[1]}: piše da je u granicama, a ${f(ost)} % > ${f(ug)} %.`);
  }

  // Ostaci iz drugog odjela/GJ: u tekstu se mora pojavljivati samo jedan broj odjela i jedan naziv GJ.
  const odjeli = new Map<string, number>();
  for (const m of tekst.matchAll(/\bodjel(?:u|a)?\s+(\d+(?:\/\d+)?)(?![\d/])/gi)) odjeli.set(m[1]!, (odjeli.get(m[1]!) ?? 0) + 1);
  const odjelTab = tab("Odjel");
  if (odjelTab) odjeli.set(odjelTab, (odjeli.get(odjelTab) ?? 0) + 1);
  if (odjeli.size > 1) dodaj("greška", `Pojavljuje se više brojeva odjela: ${[...odjeli].map(([k, v]) => `${k} (${v}×)`).join(", ")}. Moguć ostatak iz drugog odjela.`);
  const gj = new Map<string, number>();
  for (const m of tekst.matchAll(/\bG\.?J\.?\s*[“"„]?\s*([A-ZČĆŽŠĐa-zčćžšđ][A-ZČĆŽŠĐa-zčćžšđ -]+?)\s*[”"“]/g)) { const k = m[1]!.toUpperCase().replace(/ /g, "-"); gj.set(k, (gj.get(k) ?? 0) + 1); }
  const gjTab = tab("Gospodarska jedinica");
  if (gjTab) { const k = gjTab.toUpperCase().replace(/ /g, "-"); gj.set(k, (gj.get(k) ?? 0) + 1); }
  if (gj.size > 1) dodaj("greška", `Pojavljuje se više naziva GJ: ${[...gj].map(([k, v]) => `${k} (${v}×)`).join(", ")}.`);

  const masa = bl.reduce((a, b) => a + b.masa, 0);
  const sSt = /do\s+3%\s+\(([\d.,]+)\s*m3\)/.exec(tekst)?.[1];
  if (sSt && masa > 0) {
    const s3 = masa * 0.03, v = n(sSt) ?? NaN;
    if (!blizu(v, s3, 0.02)) dodaj("greška", `Dozvoljene štete: 3 % od ${f(masa)} m³ je ${f(s3)} m³, a piše ${sSt} m³.`);
    const a = n(/oštećena od\s+([\d.,]+)\s*m3/.exec(tekst)?.[1]), b = n(/ne smiju biti veća od\s+([\d.,]+)\s*m3\.\s*(?:Prilikom|$)/.exec(tekst)?.[1]);
    if (a !== null && !blizu(a, s3 * 0.2, 0.03)) dodaj("upozorenje", `Štete na susjednim stablima: 20 % od ${f(s3)} je ${f(s3 * 0.2)}, a piše ${f(a)}.`);
    if (b !== null && !blizu(b, s3 * 0.5, 0.03)) dodaj("upozorenje", `Štete duž puta: 50 % od ${f(s3)} je ${f(s3 * 0.5)}, a piše ${f(b)}.`);
  }

  const god = /urađena u\s+(\d{4})\.\s*godini,\s*a odjel će se sjeći u toku\s+(\d{4})/.exec(tekst);
  if (god && Number(god[2]) < Number(god[1])) dodaj("greška", `Sječa (${god[2]}.) je prije doznake (${god[1]}.).`);

  if (app?.length && bl.length) {
    if (bl.length !== app.length) dodaj("greška", `Dokument ima ${bl.length} odsjek(a) s doznakom, aplikacija ${app.length}.`);
    else bl.forEach((b, i) => {
      const a = bl.length === 1 ? app[0] : app.find((x) => String(x.odsjek).padStart(2, "0") === b.odsjek.padStart(2, "0")) ?? app[i];
      if (!a) return;
      const o = oznaka(b), mA = a.razredi.reduce((s, c) => s + c, 0), P = pov.get(b.odsjek);
      if (b.stabla !== a.stabla) dodaj("greška", `${o}: dokument ima ${b.stabla} stabala, aplikacija ${a.stabla}.`);
      if (!blizu(b.masa, mA, 0.01)) dodaj("greška", `${o}: dokument ima ${f(b.masa)} m³, aplikacija ${f(mA)} m³.`);
      if (P !== undefined && !blizu(P, a.povrsina, 0.01)) dodaj("greška", `${o}: površina u dokumentu ${f(P)} ha, u aplikaciji ${f(a.povrsina)} ha.`);
      const g = gk.get(b.odsjek);
      if (g && Number(g) !== a.gk) dodaj("greška", `${o}: gazdinska klasa u dokumentu ${g}, u aplikaciji ${a.gk}.`);
      b.razredi.forEach((v, k) => { if (Number.isFinite(v) && !blizu(v, a.razredi[k] ?? 0, 0.01)) dodaj("greška", `${o}: razred ${["5-10", "11-20", "21-30", "31-50", "51-80", "80<"][k]} u dokumentu ${f(v)} m³, u aplikaciji ${f(a.razredi[k] ?? 0)} m³.`); });
    });
  }
  return out;
}

// Opća provjera tabela: red „Ukupno/Suma“ treba biti zbir redova iznad (ili međuzbirova iznad).
export function provjeriZbirove(dok: string, tekst: string): Nalaz[] {
  const out: Nalaz[] = [];
  const linije = tekst.split("\n");
  let redovi: { ime: string; v: (number | null)[]; ukupno: boolean }[] = [];
  const zavrsi = (): void => { redovi = []; };
  for (const l of linije) {
    if (!l.includes(" | ")) { zavrsi(); continue; }
    const c = l.split(" | ").map((x) => x.trim()), ime = c[0] ?? "";
    const v = c.slice(1).map((x) => (/%/.test(x) || !/^-?[\d.]*,?\d+$/.test(x) ? null : n(x)));
    const ukupno = /^(ukupno|suma|uk\.)/i.test(ime);
    if (ukupno) {
      const od = redovi.map((r) => r).reverse();
      const prije = od.findIndex((r) => r.ukupno);
      const bez = (prije === -1 ? od : od.slice(0, prije)).filter((r) => !r.ukupno);
      const medu = od.filter((r) => r.ukupno);
      v.forEach((x, k) => {
        if (x === null) return;
        const kol = (lista: typeof od): number[] => lista.map((r) => r.v[k]).filter((y): y is number => y != null);
        const a = kol(bez), b = kol(medu);
        const ok = (a.length >= 2 && blizu(a.reduce((s, y) => s + y, 0), x, 0.02 + 0.005 * a.length)) || (b.length >= 2 && blizu(b.reduce((s, y) => s + y, 0), x, 0.02 + 0.005 * b.length));
        if (!ok && a.length >= 2) out.push({ ozb: "upozorenje", dok, poruka: `Tabela, red „${ime}“, kolona ${k + 2}: piše ${f(x)}, a redovi iznad daju ${f(a.reduce((s, y) => s + y, 0))}.` });
      });
    }
    redovi.push({ ime, v, ukupno });
  }
  return out;
}

export const sveProvjere = (dok: string, tekst: string, app: readonly OdsjekTekst[] | null): Nalaz[] =>
  [...provjeriTekstualniDio(dok, tekst, app), ...provjeriZbirove(dok, tekst)];
