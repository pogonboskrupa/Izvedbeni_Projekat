import { readFileSync } from "node:fs";
import { izJsona } from "../src/calc/cjenovnikJson";
import { test } from "node:test";
import assert from "node:assert/strict";
import { zipSync, strToU8 } from "fflate";
import { bodoviDistance, ocijeniIznos, ocijeniIzvoz, ocijeniSjecu, type Unos } from "../src/calc/kategorizacija";
import { cijeneSortimenata, citajCjenovnik, usluge } from "../src/calc/cjenovnikFajl";
import { izracunajTroskove } from "../src/calc/troskovi";
import { normalaGk, opisGk } from "../src/calc/gazdinskeKlase";
import { zone } from "../src/calc/zone";
import { KLASE_ZALIHA } from "../src/data/gazdinskeKlase";
import { xlsxTekst } from "../src/ai/izvuciTekst";
import { unesc } from "../src/xml";
import { defaultState } from "../src/types";

const unos: Unos = { zicara: false, animal: false, cista: false,
  vrijednosti: { nagib: 16, kamen: 15, doznaka: 62.52, stablo: 2.53, trupciCet: 77, trupciLis: 70, distanca: 453, komad: 0.84, trupciHa: 50, ogrjevHa: 10 },
  razredi: { podmladak: 1, podloga: 0, smjer: 0 } };

test("kategorizacija: sječa po uzorku daje 85 bodova i II kategoriju", () => {
  const s = ocijeniSjecu({ ...unos, vrijednosti: { ...unos.vrijednosti, nagib: 16 } });
  assert.equal(s.ukupno, 15 + 5 + 5 + 40 + 10 + 5 + 5);
  assert.equal(s.kategorija, 2);
});

test("kategorizacija: iznos ide 50 m dalje, animal dodaje 20 bodova, bez podatka nema kategorije", () => {
  assert.equal(bodoviDistance(500), 170);
  assert.equal(bodoviDistance(453), 162);
  assert.equal(ocijeniIznos(unos).stavke[0]!.vrijednost, 503);
  assert.equal(ocijeniIzvoz({ ...unos, animal: true }).ukupno - ocijeniIzvoz(unos).ukupno, 20);
  const bez = ocijeniIzvoz({ ...unos, razredi: {} });
  assert.equal(bez.kategorija, null);
  assert.equal(bez.nedostaje.length, 2);
});

test("zone: upis ima prednost nad izračunatim, udio se dijeli jednako dok nije upisan", () => {
  const z = zone({ kz_n: "2", kz1_v_doznaka: "35", kz2_nacin: "zicara", kz1_udio: "60" }, { doznaka: 62 });
  assert.equal(z.length, 2);
  assert.equal(z[0]!.unos.vrijednosti.doznaka, 35);
  assert.equal(z[1]!.unos.vrijednosti.doznaka, 62);
  assert.equal(z[0]!.udio, 0.6);
  assert.equal(z[1]!.udio, 0.5);
  assert.ok(z[1]!.unos.zicara);
});

// Cijene su izmišljene: stvarni cjenovnik ne ide u javni repo.
const tekst = [
  "## List: Sortimenti", "TRUPCI ZA REZANJE\t\t\t\t\t\t\t", "Jela\tI klasa\tm³\t10\t0\t0\t0\t20", "Bukva\tI klasa\tm³\t11\t0\t0\t0\t21", "",
  "## List: Sječa i izvoz", "ČETINARI – TRUPCI\t", "Sječa\t1\t0\t2\t0\t3\t0\t4\t0\t5\t0", "Izvoz\t10\t0\t20\t0\t30\t0\t40\t0\t50\t0",
  "LIŠĆARI – OGRIJEV\t", "Sječa\t1\t0\t2\t0\t3\t0\t4\t0\t5\t0", "Iznos\t6\t0\t7\t0\t8\t0\t9\t0\t10\t0", "Prerada (samarica)\t1\t0\t1\t0\t1\t0\t1\t0\t1\t0",
].join("\n");

test("cjenovnik: cijene sortimenata i troškovi po kategorijama i zonama", () => {
  const f = citajCjenovnik("x.xlsx", tekst, 0);
  assert.deepEqual(cijeneSortimenata(f), { "cet.pt1": { panj: 10, prodaja: 20 }, "buk.pt1": { panj: 11, prodaja: 21 } });
  const omjer = { ...defaultState().omjer, cet: { pt1: 100 }, buk: { cij: 50 } }, u = usluge(f, false);
  const z = { naziv: "A", udio: 0.5, usluge: u, zicara: false, sjeca: 2, izvoz: 3, iznos: 1 };
  const t = izracunajTroskove(omjer, [z, { ...z, naziv: "B", sjeca: 4 }]);
  assert.equal(t.sjeca, 100 * 0.5 * (2 + 4) + 50 * 0.5 * (2 + 4));
  assert.equal(t.izvoz, 100 * 30 + 50 * (6 + 1));
  assert.deepEqual(t.upozorenja, []);
  assert.ok(izracunajTroskove(omjer, [{ ...z, udio: 1, sjeca: null }]).upozorenja.length > 0);
  assert.throws(() => citajCjenovnik("x", "## List: Nešto\na", 0));
});

test("gazdinske klase: zbir normale po klasama odgovara ukupnoj", () => {
  assert.equal(KLASE_ZALIHA.length, 12);
  for (const k of KLASE_ZALIHA) for (const [v, x] of Object.entries(k.vrste))
    assert.ok(Math.abs(x.reduce((a, b) => a + b, 0) - (k.ukupno[v] ?? 0)) < 0.06, `${k.gk} ${v}`);
  assert.equal(normalaGk(1116)?.intenzitet.Č, 16.87);
  assert.equal(opisGk(9999), "");
});

test("xlsx: brojni entiteti i redoslijed listova iz relacija", () => {
  assert.equal(unesc("Me&#273;ustovari&#x161;te &amp;lt;"), "Međustovarište &lt;");
  const list = (t: string) => strToU8(`<worksheet><sheetData><row r="1"><c r="A1" t="inlineStr"><is><t>${t}</t></is></c></row></sheetData></worksheet>`);
  const t = xlsxTekst(zipSync({
    "xl/workbook.xml": strToU8('<workbook><sheets><sheet name="Prvi" sheetId="1" r:id="rId2"/><sheet name="Drugi" sheetId="2" r:id="rId1"/></sheets></workbook>'),
    "xl/_rels/workbook.xml.rels": strToU8('<Relationships><Relationship Id="rId1" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Target="worksheets/sheet2.xml"/></Relationships>'),
    "xl/worksheets/sheet1.xml": list("dva"), "xl/worksheets/sheet2.xml": list("Sje&#269;a"),
  }));
  assert.match(t, /## List: Prvi\nSječa\n\n## List: Drugi\ndva/);
});

test("cjenovnik 2026 iz repoa: sve cijene iz elaborata su iste, dodani su hrast, jamsko i TT", () => {
  const f = izJsona(JSON.parse(readFileSync("Pregled_po_odsjecima/CJENOVNIK_2026_KOMPLETAN.json", "utf8")), 0);
  const nove = cijeneSortimenata(f), stare = JSON.parse(readFileSync("data/elaborat.json", "utf8")).cjenovnik as typeof nove;
  assert.equal(f.godina, 2026);
  for (const [k, v] of Object.entries(stare)) if (v.prodaja !== null) assert.deepEqual(nove[k], v, k);
  for (const k of ["cet.jam", "cet.tt", "hrast.fl", "hrast.pt1", "hrast.pt3", "hrast.cij", "hrast.dugo", "hrast.gule", "plem.cij"]) assert.ok((nove[k]?.prodaja ?? 0) > 0, k);
  // Zbir faza mora dati red UKUPNO iz cjenovnika (tolerancija su njihova zaokruženja).
  const redovi = f.listovi.find((l) => l.naziv === "Sječa i izvoz")!.redovi, u = Object.values(usluge(f, false));
  const ukupno = redovi.filter((r) => r[0] === "UKUPNO");
  assert.equal(u.length, 10);
  u.forEach((x, i) => { for (let k = 0; k < 5; k++) {
    const zbir = Object.values(x).reduce((a, v) => a + (v?.[k] ?? 0), 0);
    assert.ok(Math.abs(zbir - Number(ukupno[i]![1 + 2 * k])) < 0.3, `${i}/${k}: ${zbir}`);
  } });
  assert.throws(() => izJsona({ dokument: { naziv: "nešto" } }, 0));
});
