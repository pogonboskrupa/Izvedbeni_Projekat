// Šta je za izabrani odjel uneseno: isti izvor za kvačice u navigaciji i za Pregled odjela.
import { kolona } from "../calc/taksacija";
import { zbir } from "../calc/vals";
import { citajSpisak, prosjekVlaka } from "../calc/vlake";
import { brojZona, zicaraZone } from "../calc/zone";
import type { Ctx } from "./context";
import { poljaObrasca } from "./dokument";
import { kategorizacijaGotova } from "./kategorizacijaView";
import { stavkeOdjela } from "./odjel";

export interface Korak { readonly tab: string; readonly gotovo: boolean; readonly opis: string }

export function spremnost(ctx: Ctx): Korak[] {
  const stavke = stavkeOdjela(ctx).filter((x) => zbir(kolona(x.t.redovi, "b")) > 0), p = poljaObrasca(ctx).polja();
  const doz = stavke.filter((x) => zbir(kolona(x.t.redovi, "c")) > 0).length, omj = stavke.filter((x) => x.om.grupe.some((g) => g.iskoristenje > 0)).length;
  const ima = (...k: string[]): boolean => k.every((x) => (p[x] ?? "").trim() !== "");
  const vlake = citajSpisak(p.vl), samoZicara = Array.from({ length: brojZona(p) }, (_, i) => zicaraZone(p, i + 1)).every(Boolean);
  return [
    { tab: "Taksacioni podaci", gotovo: stavke.length > 0 && doz === stavke.length, opis: `doznaka: ${doz} od ${stavke.length} odsjeka sa zalihom` },
    { tab: "Omjer sortimenata", gotovo: stavke.length > 0 && omj === stavke.length, opis: `sortimenti: ${omj} od ${stavke.length} odsjeka sa zalihom` },
    { tab: "Vlake", gotovo: samoZicara || prosjekVlaka(vlake) !== null, opis: samoZicara ? "žičara: vlake nisu potrebne" : vlake.length ? `vlaka: ${vlake.length}, prosjek ${prosjekVlaka(vlake) ?? "–"} m` : "spisak vlaka s dužinama" },
    { tab: "Kategorizacija", gotovo: kategorizacijaGotova(ctx), opis: "kategorije za sječu, izvoz i iznos" },
    { tab: "Prijava sječe", gotovo: ima("rok", "datum", "projektant"), opis: "rok, datum i projektant" },
    { tab: "Zapisnik", gotovo: ima("datumPregleda", "clan1", "uf1_2", "uo1_2"), opis: "datum, komisija i uslovi rada" },
    { tab: "Tekstualni dio", gotovo: ima("t_polozaj", "t_granice"), opis: "položaj i granice odjela" },
  ];
}
