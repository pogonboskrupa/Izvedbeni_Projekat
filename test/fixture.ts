// Izmišljeni podaci za testove (stvarni elaborat nije u repou).
import type { Cjenovnik, Elaborat, Odsjek } from "../src/types";
import { prazanCjenovnik } from "../src/calc/omjer";

export const odsjek: Odsjek = {
  gjBr: 1, gj: "PROBNA JEDINICA", odjel: "1", odsjek: 1, povrsina: 10, gk: 1116, sklop: 90,
  v: { BUKVA: [0, 0, 20, 0, 0, 0, 0], VOĆKARICE: [0, 0, 0, 1, 0, 0, 0] }, n: { BUKVA: [0, 100, 0, 0, 0, 0, 0] },
};
export const cjenovnik: Cjenovnik = {
  ...prazanCjenovnik(), "cet.pt2": { prodaja: 100, panj: 60 }, "cet.pt3": { prodaja: 80, panj: 40 }, "plem.pt1": { prodaja: 100, panj: 50 },
};
export const elaborat: Elaborat = {
  odsjeci: [odsjek], prirast: { "1|1116": { BUKVA: [0, 0, 0.5, 0, 0, 0, 0], JELA: [0, 0, 0.1, 0, 0, 0, 0] } }, normale: {}, cjenovnik,
};
