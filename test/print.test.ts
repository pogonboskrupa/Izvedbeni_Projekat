import { test } from "node:test";
import assert from "node:assert/strict";
import { Packer } from "docx";
import { izracunaj } from "../src/calc/taksacija";
import { obrazac } from "../src/print/model";
import { napraviDokument } from "../src/print/docx";
import { defaultState } from "../src/types";
import { elaborat, odsjek } from "./fixture";

test("obrazac: redovi, zbirovi i Word dokument", async () => {
  const s = { ...defaultState(), doznaka: { BUKVA: [0, 0, 3.5, 0, 0, 0, 0] } };
  const ob = obrazac(odsjek, izracunaj(odsjek, s, elaborat.prirast["1|1116"], undefined), "Skupinasto-preborni s.g.");
  const a = ob.strane[0][0]!;
  assert.deepEqual(a.redovi.map((r) => r.label), ["JELA", "SMRČA", "SUMA ČET.", "BUKVA", "PLEM.LIŠĆ.", "OST.TVRD.L", "OST.MEK.L", "VOĆKARICE", "SUMA LIŠĆ.", "UKUPNO"]);
  assert.equal(a.redovi.at(-1)!.cells[6], "210,00");
  assert.equal(a.redovi.at(-1)!.cells[7], "21,00");
  assert.equal(ob.strane[0][2]!.redovi[0]!.cells[0], "");
  assert.equal(ob.strane[1].length, 5);
  assert.ok((await Packer.toBuffer(napraviDokument(ob))).length > 1000);
});
