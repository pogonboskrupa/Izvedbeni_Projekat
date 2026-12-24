// Transportne zone odjela: unos kategorizacije se čuva kao tekst u obrascu odjela (kz1_v_nagib, kz1_r_smjer …).
import { citajSpisak, prosjekZone } from "./vlake";
import { SORTIMENTI } from "./omjer";
import { kolona } from "./taksacija";
import { zbir } from "./vals";
import type { Taksacija } from "./taksacija";
import { ocijeniIznos, ocijeniIzvoz, ocijeniSjecu, type Mjera, type Ocjena, type Unos } from "./kategorizacija";
import { parseBroj } from "../parse";
import { GRUPE, type Grupa, type OdsjekState } from "../types";

export const MAX_ZONA = 4;
export type Racunsko = Readonly<Partial<Record<Mjera, number>>>;
type Tekstovi = Readonly<Record<string, string>>;
export interface Zona { readonly br: number; readonly ime: string; readonly udio: number; readonly unos: Unos; readonly sjeca: Ocjena; readonly izvoz: Ocjena; readonly iznos: Ocjena }

export const poljeZone = (br: number, ime: string): string => `kz${br}_${ime}`;
export const zicaraZone = (p: Tekstovi, br: number): boolean => p[poljeZone(br, "nacin")] === "zicara";
export const brojZona = (p: Tekstovi): number => Math.min(MAX_ZONA, Math.max(1, Number(p.kz_n) || 1));

// Srednja udaljenost izvoza = prosječna dužina vlaka zone; žičara nema vlaka.
export const distancaVlaka = (p: Tekstovi, br: number): number | null => prosjekZone(citajSpisak(p.vl), br, brojZona(p));

// Vrijednosti koje aplikacija već ima za odjel (doznaka i omjer); upis u zoni ima prednost.
export function izPodataka(stavke: readonly { readonly s: OdsjekState; readonly t: Taksacija }[], doznaka: Readonly<Record<Grupa, number>>, unos: OdsjekState["omjer"]): Racunsko {
  const sa = stavke.filter((x) => zbir(kolona(x.t.redovi, "c")) > 0);
  const P = sa.reduce((a, x) => a + x.t.povrsina, 0);
  const masa = GRUPE.reduce((a, g) => a + doznaka[g], 0), stabla = sa.reduce((a, x) => a + zbir(kolona(x.t.redovi, "nDoz")), 0);
  if (P <= 0 || masa <= 0) return {};
  const obla = (g: Grupa): number => SORTIMENTI[g].filter((s) => s.kat === "Oblovina").reduce((a, s) => a + (unos[g][s.id] ?? 0), 0);
  const lis = GRUPE.filter((g) => g !== "cet"), dozLis = masa - doznaka.cet;
  const oblaLis = lis.reduce((a, g) => a + obla(g), 0);
  const imaOmjer = GRUPE.some((g) => Object.values(unos[g]).some((q) => q > 0));
  return {
    doznaka: masa / P, ...(stabla > 0 ? { stablo: masa / stabla } : {}),
    ...(imaOmjer ? {
      trupciCet: doznaka.cet > 0 ? (obla("cet") / doznaka.cet) * 100 : 0, trupciLis: dozLis > 0 ? (oblaLis / dozLis) * 100 : 0,
      trupciHa: (obla("cet") + oblaLis) / P, ogrjevHa: GRUPE.reduce((a, g) => a + (unos[g].cij ?? 0), 0) / P,
    } : {}),
  };
}

export function citajZonu(p: Tekstovi, br: number, racunsko: Racunsko, ukupnoZona: number): Zona {
  const v: Partial<Record<Mjera, number>> = { ...racunsko }, raz: Partial<Record<Mjera, number>> = {};
  const pre = poljeZone(br, ""), vlake = zicaraZone(p, br) ? null : distancaVlaka(p, br);
  if (vlake !== null) v.distanca = vlake;
  for (const [k, t] of Object.entries(p)) {
    if (!k.startsWith(pre) || t.trim() === "") continue;
    const m = /^([vr])_(\w+)$/.exec(k.slice(pre.length));
    if (!m) continue;
    const n = m[1] === "v" ? parseBroj(t) : Number(t);
    if (n !== null && Number.isFinite(n)) (m[1] === "v" ? v : raz)[m[2] as Mjera] = n;
  }
  const polje = (ime: string): string => p[poljeZone(br, ime)] ?? "";
  const unos: Unos = { zicara: zicaraZone(p, br), animal: polje("animal") === "1", cista: polje("cista") === "1", vrijednosti: v, razredi: raz };
  const udio = parseBroj(polje("udio"));
  return { br, ime: polje("ime").trim(), udio: udio !== null && polje("udio").trim() !== "" ? udio / 100 : 1 / ukupnoZona, unos,
    sjeca: ocijeniSjecu(unos), izvoz: ocijeniIzvoz(unos), iznos: ocijeniIznos(unos) };
}
export const zone = (p: Tekstovi, racunsko: Racunsko): Zona[] =>
  Array.from({ length: brojZona(p) }, (_, i) => citajZonu(p, i + 1, racunsko, brojZona(p)));
export const nazivZone = (z: Zona): string => z.ime || `Zona ${z.br}`;
