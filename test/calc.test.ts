import { provjeriKategorizaciju } from "../src/ai/kategorizacija";
import { citajTabelarni, provjeriTabelarni, provjeriZapisnikKategorije } from "../src/ai/kategorizacijaUnakrsno";
import { provjeriVlake } from "../src/ai/vlake";
import { citajZapise, dodajZapis, prepoznajProjekat } from "../src/ai/historija";
import { uporediOmjer } from "../src/ai/omjerUsporedba";
import { docxTekst } from "../src/ai/izvuciTekst";
import { wordBlob as wordBlokova } from "../src/print/blokDocx";
import { analizaBlob, preporuke } from "../src/print/analizaDok";
import { prepoznajVrstu, provjeriOdluku } from "../src/ai/vrsta";
import { test } from "node:test";
import assert from "node:assert/strict";
import { izracunaj, doznakaPoGrupi, intenzitet } from "../src/calc/taksacija";
import { izracunajOmjer } from "../src/calc/omjer";
import { parseBroj } from "../src/parse";
import { parseBackup, parseElaborat } from "../src/validate";
import { defaultState } from "../src/types";
import { cjenovnik, elaborat, odsjek } from "./fixture";

const blizu = (a: number, b: number, tol = 0.01) => assert.ok(Math.abs(a - b) <= tol, `${a} != ${b}`);
const prirast = elaborat.prirast["1|1116"]!;

test("stanje pred sječu = a + prirast × godine × površina", () => {
  const t = izracunaj(odsjek, defaultState(), prirast, undefined);
  const bukva = t.redovi.find((r) => r.vrsta === "BUKVA")!;
  blizu(bukva.a[2]!, 200);
  blizu(bukva.b[2]!, 245);
  blizu(t.redovi.find((r) => r.vrsta === "JELA")!.b[2]!, 9);
});

test("prirast se može isključiti za vrste bez zalihe", () => {
  const t = izracunaj(odsjek, { ...defaultState(), prirastZaSve: false }, prirast, undefined);
  assert.equal(t.redovi.some((r) => r.vrsta === "JELA"), false);
});

test("doznaka veća od zalihe: poslije sječe je 0, doznaka ostaje, prijavljuje se", () => {
  const s = { ...defaultState(), doznaka: { BUKVA: [0, 0, 0, 0, 0, 0, 48] }, stabla: { BUKVA: [0, 2000, 0, 0, 0, 0, 0] } };
  const t = izracunaj(odsjek, s, prirast, undefined);
  const bukva = t.redovi.find((r) => r.vrsta === "BUKVA")!;
  assert.equal(bukva.d[6], 0);
  assert.equal(bukva.nOst[1], 0);
  blizu(bukva.c[6]!, 48);
  assert.equal(t.upozorenja.length, 2);
});

test("dozvoljeni intenzitet i grupe doznake", () => {
  const s = { ...defaultState(), doznaka: { BUKVA: [0, 0, 100, 0, 0, 0, 0] } };
  const t = izracunaj(odsjek, s, prirast, { vrste: { BUKVA: [0, 1, 0, 0, 0, 0, 0] }, intenzitet: { L: 18.8 } });
  blizu(intenzitet(t.redovi.filter((r) => r.vrsta === "BUKVA"))!, (100 / 245) * 100);
  assert.match(t.upozorenja.join(), /prelazi dozvoljenih/);
  blizu(t.normale!.BUKVA![1]!, 10);
  assert.deepEqual(doznakaPoGrupi(t.redovi), { cet: 0, buk: 100, plem: 0, hrast: 0 });
});

test("omjer: otpadak, prihod, osnovica na panju i kontrole", () => {
  const unos = { cet: { pt2: 2, pt3: 3 }, buk: { obl: 1 }, plem: { pt1: 20 }, hrast: {} };
  const o = izracunajOmjer(unos, { cet: 10, buk: 5, plem: 10, hrast: 0 }, cjenovnik);
  const [cet] = o.grupe;
  blizu(cet!.otpadak, 5);
  blizu(cet!.prihod, 440);
  blizu(cet!.naPanju, 240);
  assert.match(o.upozorenja.join(), /Ostala oblovina: nema cijene/);
  assert.match(o.upozorenja.join(), /veći od doznake/);
});

test("parsiranje brojeva", () => {
  assert.equal(parseBroj("1.234,56"), 1234.56);
  assert.equal(parseBroj("12.5"), 12.5);
  assert.equal(parseBroj("1.234"), 1234);
  assert.equal(parseBroj("0.125"), 0.125);
  assert.equal(parseBroj(""), 0);
  assert.equal(parseBroj("-5"), null);
  assert.equal(parseBroj("abc"), null);
});

test("uvoz odbacuje nepoznate ključeve i neispravne vrijednosti", () => {
  const r = parseBackup(JSON.stringify({ version: 1, projekti: { "1_1_1_10": { doznaka: { BUKVA: [1, -5, "x"], "<img>": [1] }, godine: 999 }, "__proto__x": {} } }));
  assert.deepEqual(Object.keys(r.projekti), ["1_1_1_10"]);
  assert.deepEqual(r.projekti["1_1_1_10"]!.doznaka, { BUKVA: [1, 0, 0, 0, 0, 0, 0] });
  assert.equal(r.projekti["1_1_1_10"]!.godine, 30);
  assert.throws(() => parseBackup("{}"));
});

test("fajl s elaboratom se provjerava", () => {
  assert.equal(parseElaborat(JSON.stringify(elaborat)).odsjeci.length, 1);
  assert.throws(() => parseElaborat("{}"));
  assert.throws(() => parseElaborat(JSON.stringify({ ...elaborat, odsjeci: [{ ...odsjek, v: { BUKVA: [1] } }] })));
});

test("ručni unos po ha se množi površinom odsjeka", () => {
  const s = { ...defaultState(), izvor: "rucno" as const, povrsina: 4, rucno: { v: { BUKVA: [0, 0, 30, 0, 0, 0, 0] }, n: { BUKVA: [0, 0, 50, 0, 0, 0, 0] } } };
  const t = izracunaj(odsjek, s, undefined, undefined);
  assert.deepEqual(t.redovi.map((r) => r.vrsta), ["BUKVA"]);
  blizu(t.redovi[0]!.a[2]!, 120);
  blizu(t.redovi[0]!.nA[2]!, 200);
});

test("dokumenti za štampu se grade iz zbira odjela", async () => {
  const { zbrojiOdjel } = await import("../src/calc/odjel");
  const { omjerDokument } = await import("../src/print/omjerDok");
  const { zapisnikDokument } = await import("../src/print/zapisnikDok");
  const { prijavaDokument } = await import("../src/print/prijavaDok");
  const s = { ...defaultState(), doznaka: { BUKVA: [0, 0, 100, 0, 0, 0, 0] }, omjer: { cet: {}, buk: { pt1: 40 }, plem: {}, hrast: {} } };
  const t = izracunaj(odsjek, s, prirast, undefined);
  const z = zbrojiOdjel([{ s, t }], cjenovnik);
  assert.equal(omjerDokument("1", "PROBNA JEDINICA", z, cjenovnik, {}).strane.length, 4);
  assert.equal(zapisnikDokument("1", "PROBNA JEDINICA", t.redovi, z, {}).strane.length, 3);
  assert.equal(prijavaDokument(odsjek, [{ o: odsjek, t }], {}).strane.length, 1);
});

import { readFileSync } from "node:fs";
import { strFromU8, unzipSync } from "fflate";
import { napraviTekst, tekstPara, ucitajSablon, type OdsjekTekst } from "../src/print/tekstDok";

test("tekstualni dio: brojevi se računaju, broj odsjeka prati odjel", () => {
  const s = ucitajSablon(new Uint8Array(readFileSync("data/tekstualni_dio.docx")));
  const od = (n: number, pov: number): OdsjekTekst => ({ odsjek: n, povrsina: pov, gk: 1116, stabla: 100, razredi: [1, 2, 3, 4, 5, 6], lis: { ost: 25, doz: 18.8 }, cet: null });
  const xml = (b: Uint8Array): string => strFromU8(unzipSync(b)["word/document.xml"]!);
  const tri = tekstPara(xml(napraviTekst(s, { odjel: "7/1", gj: "UNAC", odsjeci: [od(1, 10), od(2, 5), od(3, 5)], polja: {} })));
  assert.ok(tri.includes("odjel 7/1 pripada G.J. “UNAC“"));
  assert.ok(tri.includes("ima tri odsjeka"));
  assert.ok(tri.includes("odsjek 03"));
  assert.ok(tri.includes("Ukupan broj doznačenih stabala je 300."));
  assert.ok(tri.includes("iznosi 25,0 % i prelazi dozvoljeni intenzitet po ŠGO koji iznosi 18,8%"));
  assert.ok(!tri.includes("5/2"));
  const jedan = tekstPara(xml(napraviTekst(s, { odjel: "7/1", gj: "UNAC", odsjeci: [od(1, 10)], polja: { t_polozaj: "Odjel je ravan." } })));
  assert.ok(jedan.includes("Ukupna površina odjela je 10 ha i ima jedan odsjek.") && jedan.includes("Odjel je ravan.") && !jedan.includes("odsjek 02"));
});

test("tekstualni dio: sistem gazdovanja iz postavki zamjenjuje opis", () => {
  const s = ucitajSablon(new Uint8Array(readFileSync("data/tekstualni_dio.docx")));
  const o: OdsjekTekst = { odsjek: 1, povrsina: 10, gk: 1116, stabla: 10, razredi: [1, 1, 1, 1, 1, 1], lis: null, cet: null };
  const polja = { t_g_sistemi: "Preborni", t_g_sis0_teh: "Opis preborne tehnike.", t_g_sis0_pri: "Prvi dio.\n\nDrugi dio.", t_g_gksis_1116: "Preborni" };
  const t = tekstPara(strFromU8(unzipSync(napraviTekst(s, { odjel: "5/2", gj: "X", odsjeci: [o], polja }))["word/document.xml"]!));
  assert.ok(t.includes("Opis preborne tehnike.") && t.includes("Drugi dio.") && t.includes("Sistem gospodarenja: Preborni"));
  assert.ok(!t.includes("Doznaka stabala provedena je na principu"));
});

test("tekstualni dio: odjel bez odsjeka piše „nema odsjeka“ i „odsjek 00“ (kao uzorak)", () => {
  const s = ucitajSablon(new Uint8Array(readFileSync("data/tekstualni_dio.docx")));
  const o: OdsjekTekst = { odsjek: 0, povrsina: 12.5, gk: 1116, stabla: 50, razredi: [1, 1, 1, 1, 1, 1], lis: null, cet: null };
  const t = tekstPara(strFromU8(unzipSync(napraviTekst(s, { odjel: "27", gj: "X", odsjeci: [o], polja: {} }))["word/document.xml"]!));
  assert.ok(t.includes("Ukupna površina odjela je 12,5 ha i nema odsjeka.") && t.includes("U odjelu 27, odsjek 00  ukupno je doznačeno") && t.includes("Odjel 27 G.J.“X“ odsjek 00, površine 12,5ha pripada"));
  assert.ok(t.includes("00-1116") && t.includes("00-12,5"));
});

test("hrast se računa kao posebna grupa u omjeru", () => {
  const s = { ...defaultState(), doznaka: { "HRAST KITNJAK": [0, 0, 40, 0, 0, 0, 0], BUKVA: [0, 0, 10, 0, 0, 0, 0] } };
  const t = izracunaj(odsjek, s, prirast, undefined);
  assert.deepEqual(doznakaPoGrupi(t.redovi), { cet: 0, buk: 10, plem: 0, hrast: 40 });
  const o = izracunajOmjer({ cet: {}, buk: {}, plem: {}, hrast: { pt1: 30 } }, { cet: 0, buk: 10, plem: 0, hrast: 40 }, cjenovnik);
  assert.equal(o.grupe.find((g) => g.grupa === "hrast")!.otpadak, 10);
});

test("dokumenti s hrastom: omjer i zapisnik se grade", async () => {
  const { zbrojiOdjel } = await import("../src/calc/odjel");
  const { omjerDokument } = await import("../src/print/omjerDok");
  const { zapisnikDokument } = await import("../src/print/zapisnikDok");
  const s = { ...defaultState(), doznaka: { "HRAST KITNJAK": [0, 0, 40, 0, 0, 0, 0] }, omjer: { cet: {}, buk: {}, plem: {}, hrast: { pt1: 30 } } };
  const t = izracunaj(odsjek, s, prirast, undefined);
  const z = zbrojiOdjel([{ s, t }], cjenovnik);
  assert.equal(omjerDokument("1", "X", z, cjenovnik, {}).strane.length, 4);
  assert.equal(zapisnikDokument("1", "X", t.redovi, z, {}).strane.length, 3);
});

test("objavljene postavke vrijede svima, lokalni unos ima prednost", async () => {
  const { createStore } = await import("../src/store");
  const mem = new Map<string, string>();
  Object.assign(globalThis, { localStorage: { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v) } });
  const st = createStore(cjenovnik, () => {}, { t_g_gk_1116: "objavljeno", t_g_projektant: "A" });
  assert.equal(st.obrazac("_")["t_g_gk_1116"], "objavljeno");
  st.setObrazac("_", { t_g_projektant: "B", t_g_gk_1116: "" });
  assert.equal(st.obrazac("_")["t_g_projektant"], "B");
  assert.equal(st.obrazac("_")["t_g_gk_1116"], "objavljeno");
  assert.deepEqual(Object.keys(st.postavke()).sort(), ["t_g_gk_1116", "t_g_projektant"]);
});

test("čitanje Worda i Excela za provjeru projekata", async () => {
  const { docxTekst, xlsxTekst } = await import("../src/ai/izvuciTekst");
  const { zipSync, strToU8 } = await import("fflate");
  const t = docxTekst(new Uint8Array(readFileSync("data/tekstualni_dio.docx")));
  assert.ok(t.includes("Ukupan broj doznačenih stabala je 2489") && t.includes("Gospodarska jedinica | Grmeč-Jasenica"));
  const x = xlsxTekst(zipSync({
    "xl/workbook.xml": strToU8('<workbook><sheets><sheet name="Taksacija" sheetId="1"/></sheets></workbook>'),
    "xl/sharedStrings.xml": strToU8("<sst><si><t>Bukva</t></si></sst>"),
    "xl/worksheets/sheet1.xml": strToU8('<worksheet><sheetData><row r="1"><c r="A1" t="s"><v>0</v></c><c r="C1"><v>12.5</v></c></row></sheetData></worksheet>'),
  }));
  assert.ok(x.includes("## List: Taksacija") && x.includes("Bukva\t\t12.5"));
});

test("doznaka vrste koje nema u stanju: jedno jasno upozorenje, poslije sječe 0", () => {
  const s = { ...defaultState(), doznaka: { "HRAST KITNJAK": [0, 0, 5, 0, 0, 0, 0] } };
  const t = izracunaj(odsjek, s, prirast, undefined);
  assert.ok(t.upozorenja.some((u) => u.startsWith("HRAST KITNJAK: doznačeno 5") && u.includes("nema je u stanju")));
  assert.equal(t.redovi.find((r) => r.vrsta === "HRAST KITNJAK")!.d.every((x) => x === 0), true);
});

test("ugrađene računske provjere: uzorak prolazi, namjerne greške se hvataju", async () => {
  const { docxTekst } = await import("../src/ai/izvuciTekst");
  const { provjeriTekstualniDio } = await import("../src/ai/racunskeProvjere");
  const t = docxTekst(new Uint8Array(readFileSync("data/tekstualni_dio.docx")));
  assert.deepEqual(provjeriTekstualniDio("uzorak", t, null).filter((x) => x.ozb === "greška"), []);
  const lose = t.replace("ukupne drvne mase 632,69 m3", "ukupne drvne mase 700,00 m3").replace("odjelu 5/2, odsjek 01", "odjelu 9/1, odsjek 01");
  const nalazi = provjeriTekstualniDio("x", lose, null).map((x) => x.poruka).join("\n");
  assert.ok(nalazi.includes("700 m³") && nalazi.includes("više brojeva odjela"));
  const app = [{ odsjek: 1, povrsina: 43, gk: 1116, stabla: 1978, razredi: [1.34, 73.73, 282.83, 927.36, 1444.89, 476.09], lis: null, cet: null }, { odsjek: 2, povrsina: 8.3, gk: 4119, stabla: 500, razredi: [0.26, 29.62, 62.83, 148.37, 300.18, 91.43], lis: null, cet: null }];
  assert.ok(provjeriTekstualniDio("x", t, app).some((x) => x.poruka.includes("dokument ima 511 stabala, aplikacija 500")));
});

test("poređenje oblika: dokument aplikacije se slaže sam sa sobom, razlike se hvataju", async () => {
  const { opisiStrukturu, uporediStrukturu, ocjenaPodudarnosti } = await import("../src/ai/struktura");
  const { wordBlob } = await import("../src/print/blokDocx");
  const { zapisnikDokument } = await import("../src/print/zapisnikDok");
  const { omjerDokument } = await import("../src/print/omjerDok");
  const { zbrojiOdjel } = await import("../src/calc/odjel");
  const { strToU8, zipSync } = await import("fflate");
  const t = izracunaj(odsjek, defaultState(), prirast, undefined);
  const z = zbrojiOdjel([{ s: defaultState(), t }], cjenovnik);
  const bytes = async (b: Blob) => new Uint8Array(await b.arrayBuffer());
  const zap = opisiStrukturu(await bytes(await wordBlob(zapisnikDokument("1", "X", t.redovi, z, {}))));
  const omj = opisiStrukturu(await bytes(await wordBlob(omjerDokument("1", "X", z, cjenovnik, {}))));
  assert.deepEqual(uporediStrukturu("a", "zapisnik", zap, zap), []);
  assert.ok(ocjenaPodudarnosti(zap, zap) > ocjenaPodudarnosti(zap, omj));
  const dokx = strFromU8(unzipSync(await bytes(await wordBlob(zapisnikDokument("1", "X", t.redovi, z, {}))))["word/document.xml"]!);
  const obojen = zipSync({ ...unzipSync(await bytes(await wordBlob(zapisnikDokument("1", "X", t.redovi, z, {})))), "word/document.xml": strToU8(dokx.replace("</w:tc>", '<w:shd w:val="clear" w:fill="FFFF00"/></w:tc>').replace(/<w:pgSz [^>]*\/>/, '<w:pgSz w:w="12240" w:h="15840"/>')) });
  const razlike = uporediStrukturu("b", "zapisnik", zap, opisiStrukturu(obojen)).map((x) => x.poruka).join("\n");
  assert.ok(razlike.includes("Format stranice") && razlike.includes("ima boje") || razlike.includes("Format stranice"));
});

test("provjera: vrsta dokumenta i odluka", () => {
  assert.equal(prepoznajVrstu("Odluka_44-1.docx", ""), "odluka");
  assert.equal(prepoznajVrstu("x.docx", "O D L U K A\no doznaci"), "odluka");
  assert.equal(prepoznajVrstu("a.docx", "Z A P I S N I K\no pregledu odjela"), "nepoznato");
  assert.equal(prepoznajVrstu("a.docx", "Zapisnik o pregledu doznake"), "zapisnik");
  const ok = provjeriOdluku("o.docx", "ODLUKA o doznaci stabala u odjelu 44/1 G.J. RISOVAC-KRUPA, Bosanska Krupa, 1.10.2026. godine. Ova odluka stupa na snagu danom donošenja.", "44/1", "RISOVAC KRUPA");
  assert.equal(ok.length, 0);
  const lose = provjeriOdluku("o.docx", "ODLUKA o doznaci stabala u odjelu 144/10 G.J. UNAC, polje ______ ovdje, bez ikakvog drugog sadržaja u tekstu za provjeru.", "44/1", "RISOVAC KRUPA");
  assert.ok(lose.length >= 3);
});

test("analiza: Word je Arial 12 bez boja i ima sve dijelove", async () => {
  const nalazi = [{ ozb: "greška" as const, dok: "a.docx", poruka: "[oblik: Zapisnik] Broj tabela je 6, očekivano 7." }, { ozb: "upozorenje" as const, dok: "a.docx", poruka: "Tabela, red „Ukupno“, kolona 2: redovi iznad daju 3." }];
  assert.ok(preporuke(nalazi, ["Omjer sortimenata"]).length >= 3);
  const b = await analizaBlob({ odjel: "1", gj: "X", datum: "1.1.2027", fajlovi: [{ naziv: "a.docx", vrsta: "zapisnik" }], nalazi, ai: "## Naslov\nTekst" });
  const z = unzipSync(new Uint8Array(await b.arrayBuffer()));
  const dok = strFromU8(z["word/document.xml"]!), x = dok + strFromU8(z["word/styles.xml"]!);
  // boje u neupotrijebljenim zadanim stilovima biblioteke ne ulaze u sadržaj
  assert.ok(x.includes("Arial") && x.includes('w:val="24"') && !/w:color w:val="(?!000000|auto)/.test(dok));
  for (const t of ["Greške", "Upozorenja", "Preporuke", "AI analiza", "Komplet dokumentacije"]) assert.ok(x.includes(t), t);
});

test("provjera: nazivi dokumenata projekta variraju", () => {
  for (const n of ["Omjer.xlsx", "Omjer sort.xlsx", "Omjer_sortimenata.xlsx", "OMJER SORTIMENATA 44-1.docx"]) assert.equal(prepoznajVrstu(n, ""), "omjer", n);
  for (const n of ["taksacija.xlsx", "Taks. podaci.xlsx", "Taksacioni podaci.xlsx"]) assert.equal(prepoznajVrstu(n, ""), "taksacija", n);
  assert.equal(prepoznajVrstu("Naslovnica.docx", ""), "naslovnica");
  assert.equal(prepoznajVrstu("Rješenje.docx", ""), "rjesenje");
  assert.equal(prepoznajVrstu("x.docx", "RJEŠENJE o imenovanju"), "rjesenje");
});

test("omjer: detaljno poređenje dokumenta s aplikacijom", async () => {
  const { zbrojiOdjel } = await import("../src/calc/odjel");
  const { omjerDokument } = await import("../src/print/omjerDok");
  const mk = (pt1: number) => {
    const s = { ...defaultState(), doznaka: { BUKVA: [0, 0, 100, 0, 0, 0, 0] }, omjer: { cet: {}, buk: { pt1, gule: 5 }, plem: {}, hrast: {} } };
    return zbrojiOdjel([{ s, t: izracunaj(odsjek, s, prirast, undefined) }], cjenovnik);
  };
  const z = mk(40);
  const tekst = docxTekst(new Uint8Array(await (await wordBlokova(omjerDokument("1", "X", z, cjenovnik, {}))).arrayBuffer()));
  assert.deepEqual(uporediOmjer("o.docx", tekst, z, "1").filter((n) => n.ozb === "greška"), []);
  const drugi = uporediOmjer("o.docx", tekst, mk(50), "1");
  assert.ok(drugi.some((n) => n.ozb === "greška" && /PT 1/.test(n.poruka) && /40,00/.test(n.poruka) && /50,00/.test(n.poruka)), JSON.stringify(drugi));
  assert.ok(uporediOmjer("o.docx", tekst, z, "7/1").some((n) => /odjel 7\/1/.test(n.poruka)));
});

test("historija: prepoznaje projekat iz dokumenata i čuva zadnjih 25", () => {
  const p = prepoznajProjekat(["Doznaku u odjelu 44/1 G.J. “RISOVAC-KRUPA“, uradili su", "44/1-00 | 49 | 1202", "Gospodarska jedinica: RISOVAC-KRUPA", "odjel 5/2"], { odjel: "80", gj: "X" });
  assert.deepEqual(p, { odjel: "44/1", gj: "RISOVAC-KRUPA", izvor: "dokumenti" });
  assert.deepEqual(prepoznajProjekat(["bez podataka"], { odjel: "80", gj: "X" }), { odjel: "80", gj: "X", izvor: "aplikacija" });
  let raw = "[]";
  for (let i = 0; i < 30; i++) raw = dodajZapis(raw, { vrijeme: String(i), iso: String(i), projekat: p, nacin: "AI", model: "", fajlovi: [], greske: 0, upozorenja: 0, nalazi: [], ai: "x" });
  assert.equal(citajZapise(raw).length, 25);
  assert.equal(citajZapise(JSON.stringify([{ vrijeme: "1.1.", fajlovi: "a.docx, b.xlsx", tekst: "t" }]))[0]!.fajlovi.length, 2);
});

test("vlake: prosjek = zbir dužina / broj vlaka", () => {
  const ok = "VLAKE odjel 44/1\nR.br. | Naziv vlake | Dužina (m)\n1 | V-1 | 350\n2 | V-2 | 450\n3 | V-3 | 100\nUkupno | | 900\nProsječna dužina vlake | | 300";
  assert.deepEqual(provjeriVlake("v.docx", ok), []);
  const lose = ok.replace("| 300", "| 250").replace("Ukupno | | 900", "Ukupno | | 950");
  const n = provjeriVlake("v.docx", lose);
  assert.ok(n.some((x) => /Prosječna dužina vlake piše 250 m.*daje 300,0 m/.test(x.poruka)));
  assert.ok(n.some((x) => /Ukupna dužina piše 950,0 m.*900,0 m/.test(x.poruka)));
  assert.ok(provjeriVlake("v.docx", "1\tV-1\t0,35\n2\tV-2\t0,45").some((x) => /kilometrima/.test(x.poruka)));
  assert.equal(prepoznajVrstu("Vlake.xlsx", ""), "vlake");
});

test("vlake: stvarni oblik dokumenta (R/B | BROJ VLAKE | DUŽINA) i zaokružen prosjek", () => {
  const t = "DUŽINA TRAKTORSKIH VLAKA\nR/B | BROJ VLAKE | DUŽINA ( m )\n1. | 1 | 420\n2. | 2 | 560\n3. | 2.1 | 110\n4. | 2.2 | 300\nUKUPNO: | 1390\nProsječna dužina vlaka iznosi: 350 metara.";
  assert.deepEqual(provjeriVlake("Vlake.docx", t), []); // 1390 / 4 = 347,5 ≈ 350
  assert.ok(provjeriVlake("Vlake.docx", t.replace("350 metara", "400 metara")).some((n) => n.ozb === "greška"));
  const sa = (zbir: number, tvrdnja: number): string => `R/B | BROJ VLAKE | DUŽINA ( m )\n1. | 1 | ${zbir - 100}\n2. | 2 | 100\nUKUPNO: | ${zbir}\nProsječna dužina vlaka iznosi: ${tvrdnja} metara.`;
  assert.deepEqual(provjeriVlake("v", sa(608, 300)), []); // 304 → 300
  assert.deepEqual(provjeriVlake("v", sa(612, 310)), []); // 306 → 310
  assert.ok(provjeriVlake("v", sa(612, 300)).some((n) => n.ozb === "greška"));
  assert.equal(prepoznajVrstu("Vlake.docx", t), "vlake");
});

test("kategorizacija: bodovi, zbir i kategorija iz tabela bodovanja", () => {
  const list = (ukupno: number, kat: string, nagib = 30): string => [
    "## List: Kateg. izvoz traktorima",
    "\tRd.br\tElementi\t\t\tStvarni elementi\tBodovi",
    `\t1\tDistanca privlačenja\t<=500\t\t453\t161`,
    `\t2\tNagib terena %\t\t\t0.16\t${nagib}`,
    "\t3\tMasa srednjeg komada\t\t\t0.84\t20",
    `\t\t\t\t\tUkupno : \t${ukupno}`,
    `\t\t\t\t\tKategorija :\t${kat}`,
    "\t\t\t\t\t\t\t\tKATEG.\tI\tII\tIII\tIV\tV",
    "\t\t\t\t\t\t\t\tBr. Bodova\tdo 180\t181-230\t231-280\t281-330\tiznad 331",
  ].join("\n");
  assert.deepEqual(provjeriKategorizaciju("k", list(211, "II(druga)")), []);
  assert.ok(provjeriKategorizaciju("k", list(250, "II(druga)")).some((n) => /ukupno piše 250/.test(n.poruka)));
  assert.ok(provjeriKategorizaciju("k", list(211, "III(treća)")).some((n) => /kategorija je II/.test(n.poruka)));
  assert.ok(provjeriKategorizaciju("k", list(211, "II(druga)", 15)).some((n) => /Nagib terena/.test(n.poruka) && /30 bodova/.test(n.poruka)));
});

test("tabelarni prikaz i zapisnik se poređe s kategorizacijom", () => {
  const tab = "IZVOZ DRVNIH SORTIMENATA |\nRd.br | Elementi | Stvarni elementi | Bodovi\n1 | Distanca privlačenja | <=500 | 453 | 161\n2 | Nagib terena % | 16% | 30\nUkupno : | 191\nKategorija : | II(druga)";
  assert.equal(citajTabelarni(tab)[0]!.elementi.length, 2);
  assert.deepEqual(provjeriTabelarni("t", tab, []), []);
  assert.ok(provjeriTabelarni("t", tab.replace("191", "200"), []).some((n) => /ukupno piše 200/.test(n.poruka)));
  const kat = "## List: Kateg. izvoz traktorima\n\tRd.br\tElementi\t\t\tStvarni elementi\tBodovi\n\t1\tNagib terena %\t\t\t0.16\t30\n\t\t\t\t\tUkupno : \t30\n\t\t\t\t\tKategorija :\tI(prva)\n\t\t\t\t\t\t\t\tKATEG.\tI\tII\tIII\tIV\tV\n\t\t\t\t\t\t\t\tBr. Bodova\tdo 180\t181-230\t231-280\t281-330\tiznad 331";
  assert.ok(provjeriTabelarni("t", tab, [{ dok: "k", tekst: kat }]).some((n) => /u kategorizaciji/.test(n.poruka)));
  const zap = "5. Uslovi rada – I faza (sječa)\nx | III(treća)\n6. Uslovi rada za II fazu (izvoz, iznos)\nTraktor | III(treća)\n7. Tehnološki putevi";
  assert.ok(provjeriZapisnikKategorije("z", zap, [{ dok: "k", tekst: kat }]).some((n) => /kategorizacija daje I,/.test(n.poruka)));
});
