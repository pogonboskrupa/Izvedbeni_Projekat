import { opisiStrukturu, type Struktura } from "../ai/struktura";
import { omjerDokument } from "../print/omjerDok";
import { citajSpisak } from "../calc/vlake";
import { vlakeDokument } from "../print/vlakeDok";
import { prijavaDokument } from "../print/prijavaDok";
import { zapisnikDokument } from "../print/zapisnikDok";
import { wordBlob } from "../print/blokDocx";
import { wordBlob as obrazacBlob } from "../print/docx";
import { obrazac, sistemZa } from "../print/model";
import { napraviTekst } from "../print/tekstDok";
import { zbir } from "../calc/vals";
import { kolona } from "../calc/taksacija";
import { cijeneOdjela, type Ctx } from "./context";
import { poljaObrasca } from "./dokument";
import { stavkeOdjela, zbirOdjela } from "./odjel";
import { odsjekTekst, ucitaj } from "./tekstView";

export interface Referenca { readonly naziv: string; readonly struktura: Struktura }
const bajtovi = async (b: Blob): Promise<Uint8Array> => new Uint8Array(await b.arrayBuffer());

// Dokumenti koje aplikacija sama pravi (Word/štampa) za odabrani odjel: uzorak oblika za provjeru.
export async function reference(ctx: Ctx): Promise<Referenca[]> {
  const polja = poljaObrasca(ctx).polja(), stavke = stavkeOdjela(ctx), z = zbirOdjela(ctx, stavke);
  const o = ctx.odsjek;
  const lista: [string, () => Promise<Uint8Array>][] = [
    ["Prijava sječe", async () => bajtovi(await wordBlob(prijavaDokument(o, stavke.filter((x) => zbir(kolona(x.t.redovi, "c")) > 0), polja)))],
    ["Zapisnik o pregledu doznake", async () => bajtovi(await wordBlob(zapisnikDokument(o.odjel, o.gj, stavke.flatMap((x) => x.t.redovi), z, polja)))],
    ["Omjer sortimenata", async () => bajtovi(await wordBlob(omjerDokument(o.odjel, o.gj, z, cijeneOdjela(ctx), polja)))],
    // Bez unesenog spiska oblik se poredi s jednim redom, da rečenica o prosjeku ima broj.
    ["Vlake", async () => { const v = citajSpisak(polja.vl); return bajtovi(await wordBlob(vlakeDokument(o.odjel, o.gj, v.length ? v : [{ broj: "1", duzina: 100, zona: 0 }]))); }],
    ["Taksacioni elementi (obrazac)", async () => bajtovi(await obrazacBlob(obrazac(stavke[0]!.o, stavke[0]!.t, sistemZa(o.gk))))],
    ["Tekstualni dio", async () => napraviTekst(await ucitaj(), { odjel: o.odjel, gj: o.gj, odsjeci: stavke.map(odsjekTekst), polja })],
  ];
  const r: Referenca[] = [];
  for (const [naziv, napravi] of lista) {
    try { r.push({ naziv, struktura: opisiStrukturu(await napravi()) }); } catch { /* referenca se preskače ako se ne može napraviti */ }
  }
  return r;
}
