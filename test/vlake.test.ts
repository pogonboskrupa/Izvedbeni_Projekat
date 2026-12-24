import { test } from "node:test";
import assert from "node:assert/strict";
import { docxTekst } from "../src/ai/izvuciTekst";
import { opisiStrukturu } from "../src/ai/struktura";
import { provjeriVlake } from "../src/ai/vlake";
import { citajSpisak, MAX_VLAKA, prosjekVlaka, prosjekZone, provjeriSpisak, vlakeIzTeksta, zapisiVlake, type Vlaka } from "../src/calc/vlake";
import { zone } from "../src/calc/zone";
import { wordBlob } from "../src/print/blokDocx";
import { vlakeDokument } from "../src/print/vlakeDok";

const v = (broj: string, duzina: number | null, zona = 0): Vlaka => ({ broj, duzina, zona });
const niz = (n: number): Vlaka[] => Array.from({ length: n }, (_, i) => v(`${i + 1}.1`, 340 + (i % 3) * 10));

test("vlake: prosjek se zaokružuje na najbližih 10 m", () => {
  assert.equal(prosjekVlaka([v("1", 304)]), 300);
  assert.equal(prosjekVlaka([v("1", 306)]), 310);
  assert.equal(prosjekVlaka([v("1", 200), v("2", 400), v("3", null)]), 300);
  assert.equal(prosjekVlaka([]), null);
});

test("vlake: najduži spisak stane u polje obrasca i vrati se isti", () => {
  const s = Array.from({ length: MAX_VLAKA }, (_, i) => v(`123456789${100 + i}`, 99999.99, 4));
  assert.ok(zapisiVlake(s).length <= 4000);
  assert.deepEqual(citajSpisak(zapisiVlake([v("2.3.1", 580, 2), v("3", null)])), [v("2.3.1", 580, 2), v("3", null)]);
});

test("vlake: prosjek ide u distancu izvoza po zoni, ručni upis ima prednost, žičara je bez vlaka", () => {
  const vl = zapisiVlake([v("1", 304, 1), v("2", 500, 2)]);
  const m = (p: Record<string, string>): (number | null)[] => zone(p, {}).map((z) => z.izvoz.stavke.find((s) => s.mjera === "distanca")!.vrijednost);
  assert.deepEqual(m({ vl, kz_n: "2" }), [300, 500]);
  assert.deepEqual(m({ vl, kz_n: "2", kz2_v_distanca: "450" }), [300, 450]);
  assert.deepEqual(m({ vl }), [400]);
  assert.equal(m({ vl, kz1_nacin: "zicara" })[0], null);
  assert.equal(prosjekZone([v("1", 100), v("2", 200)], 2, 2), 150);
});

test("vlake: spisak iz Excela i upozorenja", () => {
  assert.deepEqual(vlakeIzTeksta("2.1\t110\n2.2\t1.300\n\n"), [v("2.1", 110), v("2.2", 1300)]);
  assert.deepEqual(vlakeIzTeksta("R/B\tBROJ VLAKE\tDUŽINA ( m )\n1.\t2.3\t230\nUKUPNO:\t230"), [v("2.3", 230)]);
  assert.equal(provjeriSpisak([v("1", 1.2), v("1", 0.4)], 1).length, 2);
  assert.equal(provjeriSpisak(niz(5), 1).length, 0);
});

test("vlake: Word se čita nazad bez nalaza, bez boja, i prelom strana ne gubi redove", async () => {
  const spisak = niz(51), b = new Uint8Array(await (await wordBlob(vlakeDokument("44/1", "RISOVAC KRUPA", spisak))).arrayBuffer());
  assert.deepEqual(provjeriVlake("Vlake.docx", docxTekst(b)), []);
  assert.deepEqual(vlakeIzTeksta(docxTekst(b)), spisak);
  assert.deepEqual(opisiStrukturu(b).boje, []);
  for (const n of [0, 1, 41, 42, 43, 44, 45, 88, 91, 92, 160]) {
    const strane = vlakeDokument("1", "X", niz(n)).strane;
    const redova = strane.flat().reduce((a, x) => a + (x.vrsta === "tab" ? x.redovi.length : 0), 0);
    assert.equal(redova, n + 2, `n=${n}`);
    assert.ok(strane.length === 1 || strane.at(-1)!.some((x) => x.vrsta === "tab" && x.redovi.length > 1), `n=${n}: zbir sam na strani`);
  }
});
