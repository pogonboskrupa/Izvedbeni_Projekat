import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";
import type { Polja } from "./polja";
import { pr } from "./polja";

// Tekstualni dio se pravi popunjavanjem originalnog Word uzorka (odjel 5/2): zadržava se sav raspored, tabele i slike,
// a mijenjaju se samo odabrani paragrafi. Brojevi paragrafa su fiksni za taj uzorak; provjera `provjeriSablon` hvata pogrešan fajl.

export interface Intenzitet { readonly ost: number; readonly doz: number | null }
export interface OdsjekTekst {
  readonly odsjek: number; readonly povrsina: number; readonly gk: number;
  readonly stabla: number; // ukupno doznačenih stabala
  readonly razredi: readonly number[]; // m³ doznake: 5-10, 11-20, 21-30, 31-50, 51-80, >80
  readonly lis: Intenzitet | null; readonly cet: Intenzitet | null;
}
export interface TekstUlaz { readonly odjel: string; readonly gj: string; readonly odsjeci: readonly OdsjekTekst[]; readonly polja: Polja }

interface Raspon { readonly a: number; readonly b: number }
export interface Sablon { readonly datoteke: Record<string, Uint8Array>; readonly doc: string; readonly pars: readonly Raspon[] }

// Ručne stavke: paragraf(i) uzorka koji se zamjenjuju cijelim novim tekstom. `global`: isti tekst za sve odjele.
export interface RucnaStavka {
  readonly ime: string; readonly grupa: string; readonly naslov: string;
  readonly par: readonly number[]; readonly prefiks?: string; readonly dugo?: boolean; readonly global?: boolean;
}
export const RUCNO: readonly RucnaStavka[] = [
  { ime: "t_g_doznacioci", grupa: "Uvod", naslov: "Doznaka i mreža puteva: ko je radio, čekići, knjiga doznake", par: [63], dugo: true, global: true },
  { ime: "t_polozaj", grupa: "Opće karakteristike", naslov: "Položaj odjela", par: [91], dugo: true },
  { ime: "t_granice", grupa: "Opće karakteristike", naslov: "Granice, ekspozicija, inklinacija, nadmorska visina", par: [92], dugo: true },
  { ime: "t_pedo1", grupa: "Opće karakteristike", naslov: "Pedološki prikaz (1. dio)", par: [103], dugo: true },
  { ime: "t_pedo2", grupa: "Opće karakteristike", naslov: "Pedološki prikaz (2. dio)", par: [104], dugo: true },
  { ime: "t_fito1", grupa: "Opće karakteristike", naslov: "Fitocenologija: sloj drveća", par: [108], dugo: true },
  { ime: "t_fito2", grupa: "Opće karakteristike", naslov: "Fitocenologija: grmlje", par: [109], dugo: true },
  { ime: "t_fito3", grupa: "Opće karakteristike", naslov: "Fitocenologija: prizemna flora", par: [110], dugo: true },
  { ime: "t_tipo", grupa: "Opće karakteristike", naslov: "Tipološki opis", par: [119], dugo: true },
  { ime: "t_cilj", grupa: "Tehnički ciljevi", naslov: "Tehnički ciljevi za gazdinsku klasu", par: [156], dugo: true },
  { ime: "t_smjesa", grupa: "Tehnički ciljevi", naslov: "Omjer smjese", par: [157] },
  { ime: "t_sistem", grupa: "Tehnički ciljevi", naslov: "Sistem gospodarenja", par: [158] },
  { ime: "t_stepen", grupa: "Tehnički ciljevi", naslov: "Završni debljinski stepen", par: [159] },
  { ime: "t_putevi", grupa: "Iskorištavanje", naslov: "Traktorski putevi u odjelu", par: [340], dugo: true },
  { ime: "t_voda", grupa: "Okoliš", naslov: "Vodotoci", par: [427], dugo: true },
  { ime: "t_ugr1", grupa: "Okoliš", naslov: "Ugrožena vrsta 1", par: [445, 518], prefiks: "- " },
  { ime: "t_ugr2", grupa: "Okoliš", naslov: "Ugrožena vrsta 2", par: [446, 520], prefiks: "- " },
  { ime: "t_divljac", grupa: "Okoliš", naslov: "Divljač i lovnotehnički objekti", par: [459], dugo: true },
  { ime: "t_naselja", grupa: "Okoliš", naslov: "Susjedstvo i naselja", par: [488], dugo: true },
  { ime: "t_spomenici", grupa: "Okoliš", naslov: "Kulturno-historijski spomenici", par: [513], dugo: true },
  { ime: "t_invazivne", grupa: "Okoliš", naslov: "Invazivne vrste", par: [524], dugo: true },
  { ime: "t_jame", grupa: "Mjere zaštite", naslov: "Jame, bezdane, udoline", par: [559], dugo: true },
];

const OBRAZLOZENJE = "Prividno prekoračenje intenziteta zahvata u odjelu nastalo je isključivo zbog obračuna na osnovu zastarjelih podataka iz prethodne Šumsko-gospodarske osnove. Prema tim starim podacima, ukupna drvna zaliha odjela bila je evidentirana u manjem obimu, pa je odnos doznačene mase prema zalihi dao veći, prividno sporan intenzitet. Međutim, novim i aktuelnim terenskim snimanjem utvrđeno je značajno drugačije stanje zaliha, koje jasno pokazuje da je stvarni intenzitet zahvata u granicama dozvoljenih vrijednosti. Time je potvrđeno da je doznaka stabala u potpunosti usklađena sa stvarnim stanjem u sastojini i da su strogo ispoštovani svi parametri ŠGO vezani za intenzitet sječe.";
const BROJEVI = ["nula", "jedan", "dva", "tri", "četiri", "pet", "šest", "sedam", "osam", "devet", "deset"];
const RAZREDI = ["5-10", "11-20", "21-30", "31-50", "51-80", "80<"];
const OPIS_GK_PLACEHOLDER = "[opis gazdinske klase – upiši]";

// ---- XML pomoćnici ----
const T = /<w:t(?: [^>]*)?>([^<]*)<\/w:t>/g;
const unesc = (s: string): string => s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, "&");
const esc = (s: string): string => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

const tekstovi = (par: string): string[] => Array.from(par.matchAll(T), (m) => unesc(m[1] ?? ""));
export const tekstPara = (par: string): string => tekstovi(par).join("");

// Zamjena raspona [a,b) u spojenom tekstu paragrafa: tekst ide u prvi zahvaćeni run (zadržava njegov format), ostali gube zahvaćene znakove.
function zamijeniRaspon(t: string[], a: number, b: number, nov: string): void {
  let poz = 0, upisano = false;
  for (let i = 0; i < t.length; i++) {
    const s = t[i] ?? "", od = poz, kraj = poz + s.length;
    poz = kraj;
    if (!upisano) {
      if (kraj <= a) continue;
      t[i] = s.slice(0, a - od) + nov + (b < kraj ? s.slice(b - od) : "");
      upisano = true;
    } else if (od >= b) break;
    else t[i] = b >= kraj ? "" : s.slice(b - od);
  }
  if (!upisano && t.length) t[t.length - 1] += nov;
}

const upisi = (par: string, t: readonly string[]): string => { let i = 0; return par.replace(T, () => `<w:t xml:space="preserve">${esc(t[i++] ?? "")}</w:t>`); };

export function zamijeniRegex(par: string, re: RegExp, nov: string): string {
  const t = tekstovi(par), ukupno = t.join("");
  const nadjeno = Array.from(ukupno.matchAll(new RegExp(re.source, re.flags.includes("g") ? re.flags : `${re.flags}g`)));
  if (!nadjeno.length) return par;
  for (const m of nadjeno.reverse()) if (m[0].length) zamijeniRaspon(t, m.index ?? 0, (m.index ?? 0) + m[0].length, nov);
  return upisi(par, t);
}

// Cijeli paragraf dobija novi tekst; početni razmaci (uvlaka uzorka) ostaju.
export function cijeliPar(par: string, tekst: string): string {
  const t = tekstovi(par), ukupno = t.join(""), k = ukupno.length - ukupno.trimStart().length;
  if (!ukupno.length) return par;
  zamijeniRaspon(t, k, ukupno.length, tekst);
  return upisi(par, t);
}

const bezId = (x: string): string => x.replace(/ w14:(paraId|textId)="[^"]*"/g, "");

// ---- učitavanje i provjera uzorka ----
export function ucitajSablon(bytes: Uint8Array): Sablon {
  const datoteke = unzipSync(bytes), d = datoteke["word/document.xml"];
  if (!d) throw new Error("Uzorak nije Word dokument.");
  const doc = strFromU8(d), pars: Raspon[] = [];
  for (const m of doc.matchAll(/<w:p[ >][\s\S]*?<\/w:p>/g)) pars.push({ a: m.index ?? 0, b: (m.index ?? 0) + m[0].length });
  const s: Sablon = { datoteke, doc, pars };
  provjeriSablon(s);
  return s;
}
const par = (s: Sablon, i: number): string => { const r = s.pars[i]; if (!r) throw new Error(`Uzorak nema paragraf ${i}.`); return s.doc.slice(r.a, r.b); };
export const izvorni = (s: Sablon, i: number): string => tekstPara(par(s, i));

function provjeriSablon(s: Sablon): void {
  const ocekivano: [number, string][] = [[63, "Doznaku stabala"], [65, "Ukupan broj doznačenih"], [96, "Prema šumsko"], [231, "U odjelu"], [270, "Ostvareni intenzitet"], [272, "U odjelu"], [316, "Ostvareni intenzitet"], [575, "Ukupno dozvoljene štete"], [629, "Ćehić"]];
  if (s.pars.length !== 636 || ocekivano.some(([i, p]) => !izvorni(s, i).trim().startsWith(p))) throw new Error("Uzorak tekstualnog dijela se razlikuje od očekivanog (odjel 5/2).");
}

// ---- zadane vrijednosti (iz uzorka, uz zamjenu broja odjela i naziva GJ) ----
const naslovno = (gj: string): string => gj.toLowerCase().replace(/(^|[\s-])(\p{L})/gu, (_, p: string, c: string) => p + c.toUpperCase());
const ODJEL_RE = /(?<![\d/])5\/2(?![\d/])/g;
const globalno = (x: string, odjel: string, gj: string): string => {
  const ime = gj.toUpperCase();
  return zamijeniRegex(zamijeniRegex(zamijeniRegex(x, ODJEL_RE, odjel), /GRMEČ-JASENICA/g, ime), /Grmeč-Jasenica/g, naslovno(gj));
};
const ocisti = (x: string): string => x.trim().replace(/\s+/g, " ");
const gkOpis = (s: Sablon, i: number): [string, string] => {
  const m = /(\d{4})-oj gazdinskoj klasi tj\. (.*)$/.exec(izvorni(s, i));
  return [m?.[1] ?? "", m?.[2]?.trim() ?? ""];
};

export function zadano(s: Sablon, odjel: string, gj: string, gkovi: readonly number[]): Record<string, string> {
  const o: Record<string, string> = {};
  for (const r of RUCNO) o[r.ime] = ocisti(globalno(izvorni(s, r.par[0] ?? 0), odjel, gj));
  o["t_opcina"] = /općine (.*?)\./.exec(izvorni(s, 96))?.[1] ?? "";
  o["t_godDoznake"] = /urađena u (\d{4})\./.exec(izvorni(s, 65))?.[1] ?? "";
  o["t_godSjece"] = /toku (.*?) godine/.exec(izvorni(s, 65))?.[1] ?? "";
  o["t_g_projektant"] = ocisti(izvorni(s, 629));
  o["t_obrazlozenje"] = OBRAZLOZENJE;
  const opisi = new Map([gkOpis(s, 98), gkOpis(s, 99)]);
  for (const gk of gkovi) o[`t_g_gk_${gk}`] = opisi.get(String(gk)) ?? OPIS_GK_PLACEHOLDER;
  return o;
}

// ---- sistemi gazdovanja (Postavke): naziv + opis tehnike + princip doznake, vezani za gazdinsku klasu ----
export interface Sistem { readonly naziv: string; readonly teh: string; readonly pri: string }
export const sistemUzorak = (s: Sablon): Sistem => ({
  naziv: "Skupinasto-preborni", teh: ocisti(izvorni(s, 201)),
  pri: [222, 223, 224, 225, 226, 227].map((i) => ocisti(izvorni(s, i))).join("\n\n"),
});
export const sistemi = (p: Polja): Sistem[] => (p["t_g_sistemi"] ?? "").split("|").filter((n) => n !== "")
  .map((naziv, i) => ({ naziv, teh: p[`t_g_sis${i}_teh`] ?? "", pri: p[`t_g_sis${i}_pri`] ?? "" }));
export const sistemKlase = (p: Polja, gk: number): Sistem | null => sistemi(p).find((x) => x.naziv === p[`t_g_gksis_${gk}`]) ?? null;

// ---- tekstovi koji se računaju iz podataka ----
const p2 = (n: number): string => String(n).padStart(2, "0");
const broj = (x: number): string => pr(x, 2, false).replace(/,00$/, "").replace(/(,\d)0$/, "$1");
const ha = (x: number): string => `${pr(x, 2, false).replace(/,00$/, "").replace(/(,\d)0$/, "$1")}ha`;
const ukupno = (o: OdsjekTekst): number => o.razredi.reduce((a, b) => a + b, 0);
const rijecOdsjeka = (n: number): string => `${BROJEVI[n] ?? String(n)} ${n === 1 ? "odsjek" : "odsjeka"}`;

const recIntenzitet = (i: Intenzitet | null, naziv: string): { tekst: string; prelazi: boolean } | null => {
  if (!i) return null;
  const ost = `${pr(i.ost, 1, false)} %`;
  if (i.doz === null) return { tekst: `Ostvareni intenzitet zahvata za ${naziv} iznosi ${ost}.`, prelazi: false };
  const doz = pr(i.doz, 1, false);
  return i.ost > i.doz + 0.05
    ? { tekst: `Ostvareni intenzitet zahvata za ${naziv} iznosi ${ost} i prelazi dozvoljeni intenzitet po ŠGO koji iznosi ${doz}%.`, prelazi: true }
    : { tekst: `Ostvareni intenzitet zahvata za ${naziv} iznosi ${ost} i u granicama je dozvoljenog intenziteta po ŠGO od ${doz}%.`, prelazi: false };
};

export interface AutoTekst { readonly naslov: string; readonly tekst: string }

export function autoTekstovi(u: TekstUlaz, p: Record<string, string>): AutoTekst[] {
  const r: AutoTekst[] = [];
  const GJ = u.gj.toUpperCase(), gjn = naslovno(u.gj);
  const stabla = u.odsjeci.reduce((a, o) => a + o.stabla, 0), masa = u.odsjeci.reduce((a, o) => a + ukupno(o), 0);
  const pov = u.odsjeci.reduce((a, o) => a + o.povrsina, 0);
  r.push({ naslov: "Uvod: broj stabala i godine", tekst: `Ukupan broj doznačenih stabala je ${stabla}. Doznaka stabala je urađena u ${p["t_godDoznake"]}. godini, a odjel će se sjeći u toku ${p["t_godSjece"]} godine.` });
  r.push({ naslov: "Prostorno uređenje", tekst: `Prema šumsko-privrednoj osnovi odjel ${u.odjel} pripada G.J. “${GJ}“, a po teritorijalnoj političkoj podjeli odjeli se nalazi na području općine ${p["t_opcina"]}. Ukupna površina odjela je ${broj(pov)} ha${jedan(u) ? "" : ` i ima ${rijecOdsjeka(u.odsjeci.length)}`}.` });
  for (const o of u.odsjeci) {
    r.push({ naslov: jedan(u) ? "Opis odjela" : `Opis odsjeka ${p2(o.odsjek)}`, tekst: opisOdsjeka(u, o, gjn, p) });
    r.push({ naslov: jedan(u) ? "Doznaka" : `Doznaka, odsjek ${p2(o.odsjek)}`, tekst: doznakaTekst(u, o) });
    r.push({ naslov: jedan(u) ? "Intenzitet" : `Intenzitet, odsjek ${p2(o.odsjek)}`, tekst: intenzitetTekst(o, u.odsjeci.indexOf(o), p) });
  }
  const s3 = masa * 0.03, s20 = s3 * 0.2, s50 = s3 * 0.5;
  r.push({ naslov: "Dozvoljene štete (3 % doznačene mase; 20 % i 50 % te vrijednosti)", tekst: `Ukupno do ${pr(s3, 2, false)} m3; susjedna stabla ${pr(s20, 2, false)} m3; duž puta ${pr(s50, 2, false)} m3; primicanje ${pr(s20, 2, false)} m3.` });
  r.push({ naslov: "Okoliš: gazdinska klasa i površina", tekst: `${gkTekst(u)}  |  ${povrsineTekst(u)}` });
  return r;
}

const opisOdsjeka = (u: TekstUlaz, o: OdsjekTekst, gjn: string, p: Record<string, string>): string =>
  `Odjel ${u.odjel} G.J.“${gjn}“${jedan(u) ? "" : ` odsjek ${p2(o.odsjek)},`} površine ${ha(o.povrsina)} pripada ${o.gk}-oj gazdinskoj klasi tj. ${p[`t_g_gk_${o.gk}`] || OPIS_GK_PLACEHOLDER}`;
// Odjel s jednim odsjekom je u tekstu samo „odjel“: bez riječi odsjek i bez oznake odsjeka.
const jedan = (u: TekstUlaz): boolean => u.odsjeci.length === 1;
const gkTekst = (u: TekstUlaz): string => u.odsjeci.map((o) => (jedan(u) ? String(o.gk) : `${p2(o.odsjek)}-${o.gk}`)).join(";");
const povrsineTekst = (u: TekstUlaz): string => u.odsjeci.map((o) => (jedan(u) ? ha(o.povrsina) : `${p2(o.odsjek)}-${ha(o.povrsina)}`)).join(";");

const doznakaTekst = (u: TekstUlaz, o: OdsjekTekst): string => {
  const uk = ukupno(o), maks = o.razredi.reduce((bi, x, i) => (x > (o.razredi[bi] ?? 0) ? i : bi), 0);
  const razred = maks === 5 ? "preko 80 cm" : `${RAZREDI[maks]} cm`;
  return `U odjelu ${u.odjel}${jedan(u) ? "" : `, odsjek ${p2(o.odsjek)}`}  ukupno je doznačeno  ${o.stabla} stabala, ukupne drvne mase ${pr(uk, 2, false)} m3. Najviše je doznačeno drvne mase u debljinskoj  klasi; ${razred},  po hektaru je doznačeno ${o.povrsina > 0 ? Math.round(o.stabla / o.povrsina) : 0} stabala, odnosno ${pr(o.povrsina > 0 ? uk / o.povrsina : 0, 2, false)}m3/ha. `;
};

const intenzitetTekst = (o: OdsjekTekst, ind: number, p: Record<string, string>): string => {
  const rec = [recIntenzitet(o.lis, "lišćare"), recIntenzitet(o.cet, "četinare")].filter((x) => x !== null);
  const dijelovi = rec.map((x) => x.tekst);
  if (!dijelovi.length) dijelovi.push("Intenzitet zahvata nije moguće izračunati (nema zalihe u elaboratu).");
  if (rec.some((x) => x.prelazi)) dijelovi.push(p["t_obrazlozenje"] || OBRAZLOZENJE);
  if (ind > 0) dijelovi.push(`Radi se o GK ${o.gk}.`);
  return dijelovi.join(" ");
};

// ---- sastavljanje dokumenta ----
const BLOK1 = { a: 231, b: 270 }, BLOK2 = { a: 272, b: 316 };

// Zadane vrijednosti uzorka, preko njih ono što je korisnik upisao.
export function vrijednosti(s: Sablon, u: TekstUlaz): Record<string, string> {
  return { ...zadano(s, u.odjel, u.gj, u.odsjeci.map((o) => o.gk)), ...Object.fromEntries(Object.entries(u.polja).filter(([k, v]) => k.startsWith("t_") && v.trim() !== "")) };
}

export function napraviTekst(s: Sablon, u: TekstUlaz): Uint8Array {
  if (!u.odsjeci.length) throw new Error("Odjel nema odsjeka.");
  const zad = zadano(s, u.odjel, u.gj, u.odsjeci.map((o) => o.gk)), p = vrijednosti(s, u);
  const mijenja = (ime: string): boolean => p[ime] !== zad[ime];
  const gjn = naslovno(u.gj);
  const edit = new Map<number, (x: string) => string>();
  const pov = (i: number, f: (x: string) => string): void => { edit.set(i, f); };

  for (const r of RUCNO) if (mijenja(r.ime)) for (const i of r.par) pov(i, (x) => cijeliPar(x, (r.prefiks ?? "") + (p[r.ime] ?? "")));
  const ukStabla = u.odsjeci.reduce((a, o) => a + o.stabla, 0), masa = u.odsjeci.reduce((a, o) => a + ukupno(o), 0);
  const ukPov = u.odsjeci.reduce((a, o) => a + o.povrsina, 0);
  pov(65, (x) => cijeliPar(x, `Ukupan broj doznačenih stabala je ${ukStabla}. Doznaka stabala je urađena u ${p["t_godDoznake"]}. godini, a odjel će se sjeći u toku ${p["t_godSjece"]} godine.`));
  pov(96, (x) => cijeliPar(x, `Prema šumsko-privrednoj osnovi odjel ${u.odjel} pripada G.J. “${u.gj.toUpperCase()}“, a po teritorijalnoj političkoj podjeli odjeli se nalazi na području općine ${p["t_opcina"]}. Ukupna površina odjela je ${broj(ukPov)} ha${jedan(u) ? "" : ` i ima ${rijecOdsjeka(u.odsjeci.length)}`}.`));
  pov(420, (x) => cijeliPar(x, gkTekst(u)));
  pov(422, (x) => cijeliPar(x, povrsineTekst(u)));
  if (mijenja("t_g_projektant")) pov(629, (x) => cijeliPar(x, p["t_g_projektant"] ?? ""));
  const s3 = masa * 0.03, s20 = s3 * 0.2, s50 = s3 * 0.5, n = (v: number): string => pr(v, 2, false);
  pov(575, (x) => zamijeniRegex(x, /\d[\d.,]*m3\)/, `${n(s3)}m3)`));
  pov(576, (x) => zamijeniRegex(zamijeniRegex(x, /\d[\d.,]*m3 \(/, `${n(s20)}m3 (`), /\d[\d.,]*m3\./, `${n(s50)}m3.`));
  pov(577, (x) => zamijeniRegex(x, /\d[\d.,]*\s*m3/g, `${n(s20)} m3`));

  const sis = sistemKlase(u.polja, u.odsjeci[0]!.gk);
  if (sis) {
    if (sis.naziv && !mijenja("t_sistem")) pov(158, (x) => cijeliPar(x, `Sistem gospodarenja: ${sis.naziv}`));
    if (sis.teh.trim()) pov(201, (x) => cijeliPar(x, sis.teh.trim()));
    const dijelovi = sis.pri.split(/\n\s*\n/).map((d) => d.trim()).filter((d) => d !== "");
    if (dijelovi.length) [222, 223, 224, 225, 226, 227].forEach((i, k) => pov(i, (x) => (k < dijelovi.length ? cijeliPar(x, k === 5 ? dijelovi.slice(5).join(" ") : dijelovi[k]!) : "")));
  }

  const segmenti: { a: number; b: number; tekst: string }[] = [];

  const blok = (b: { a: number; b: number }, o: OdsjekTekst, ind: number, klon: boolean): string => {
    const a = b.a, uk = ukupno(o), ed = new Map<number, (x: string) => string>();
    ed.set(a, (x) => cijeliPar(x, doznakaTekst(u, o)));
    const celije = [...o.razredi, uk];
    celije.forEach((v, k) => ed.set(a + 21 + k, (x) => cijeliPar(x, n(v))));
    ed.set(a + 28, (x) => cijeliPar(x, n(o.povrsina > 0 ? uk / o.povrsina : 0)));
    celije.forEach((v, k) => ed.set(a + 30 + k, (x) => cijeliPar(x, `${uk > 0 ? Math.round((v / uk) * 100) : 0}%`)));
    ed.set(b.b, (x) => cijeliPar(x, intenzitetTekst(o, ind, p)));
    let izlaz = "";
    for (let i = a; i <= b.b; i++) {
      if (i > a) izlaz += s.doc.slice(s.pars[i - 1]!.b, s.pars[i]!.a);
      izlaz += ed.get(i)?.(par(s, i)) ?? par(s, i);
    }
    return klon ? bezId(izlaz) : izlaz;
  };
  const zamijeniBlok = (a: number, b: number, tekst: string): void => { segmenti.push({ a: s.pars[a]!.a, b: s.pars[b]!.b, tekst }); };

  zamijeniBlok(BLOK1.a, BLOK1.b, blok(BLOK1, u.odsjeci[0]!, 0, false));
  zamijeniBlok(BLOK2.a, BLOK2.b, u.odsjeci.slice(1).map((o, k) => blok(BLOK2, o, k + 1, k > 0)).join(""));

  const opisi = (i: number): string => u.odsjeci.map((o, k) => cijeliPar(k === 0 ? par(s, i) : bezId(par(s, i)), opisOdsjeka(u, o, gjn, p))).join("");
  for (const i of [98, 126]) { const r = s.pars[i]!; segmenti.push({ a: r.a, b: r.b, tekst: opisi(i) }); }
  for (const i of [99, 127]) { const r = s.pars[i]!; segmenti.push({ a: r.a, b: r.b, tekst: "" }); }

  const unutra = (i: number): boolean => [BLOK1, BLOK2].some((b) => i >= b.a && i <= b.b) || [98, 99, 126, 127].includes(i);
  const gl = (x: string): string => globalno(x, u.odjel, u.gj);
  s.pars.forEach((r, i) => { if (!unutra(i)) segmenti.push({ a: r.a, b: r.b, tekst: gl(edit.get(i)?.(par(s, i)) ?? par(s, i)) }); });
  segmenti.sort((x, y) => x.a - y.a);

  let doc = "", poz = 0;
  for (const sg of segmenti) { doc += s.doc.slice(poz, sg.a) + sg.tekst; poz = sg.b; }
  doc += s.doc.slice(poz);

  const datoteke: Record<string, Uint8Array> = { ...s.datoteke, "word/document.xml": strToU8(doc) };
  for (const ime of Object.keys(datoteke)) {
    if (!/^word\/header\d*\.xml$/.test(ime)) continue;
    const h = strFromU8(datoteke[ime]!);
    datoteke[ime] = strToU8(h.replace(/<w:p[ >][\s\S]*?<\/w:p>/g, (x) => gl(x)));
  }
  return zipSync(datoteke);
}
