// Model dokumenta (odlomci i tabele) koji se iz jednog izvora crta u HTML (štampa) i u Word.
// Mjere tabela su u twipovima (1/20 tačke), kao u Wordu.
export type Por = "l" | "c" | "r" | "j";
export interface Tekst { readonly t: string; readonly b?: boolean; readonly u?: boolean; readonly sup?: boolean; readonly i?: boolean; readonly serif?: boolean }
export interface Par {
  readonly vrsta: "par"; readonly tekst: readonly Tekst[]; readonly por?: Por;
  readonly uvlaka?: number; readonly prva?: number; readonly poslije?: number; readonly pt?: number;
}
export interface Celija {
  readonly t?: string | readonly Tekst[]; readonly span?: number; readonly redova?: number; readonly b?: boolean; readonly por?: Por;
  readonly pt?: number; readonly okomito?: boolean; readonly bez?: boolean; readonly logo?: boolean; readonly gore?: boolean; readonly dno?: boolean;
  readonly i?: boolean; readonly serif?: boolean; // Times New Roman
  readonly dvostruko?: string; // strane s dvostrukom linijom: g(ore) d(olje) l(ijevo) r (desno)
}
export interface Tab {
  readonly vrsta: "tab"; readonly sirine: readonly number[]; readonly redovi: readonly (readonly Celija[])[];
  readonly pt?: number; readonly visina?: number; readonly visine?: readonly number[]; readonly uvlaka?: number; readonly isprekidano?: boolean; readonly bezOkvira?: boolean; readonly zbijeno?: boolean;
}
export type Blok = Par | Tab;
export interface Dokument {
  readonly zaglavlje: string | null; // naziv obrasca u zaglavlju s logom; null = bez zaglavlja
  readonly glava?: (stranica: readonly Tekst[] | null) => Tab; // obrazac s drugačijim zaglavljem od uobičajenog
  readonly strane: readonly (readonly Blok[])[];
  readonly tok?: readonly Blok[]; // isti sadržaj bez ručnog preloma strana, za Word
}

export const tx = (t: string, o: Partial<Omit<Tekst, "t">> = {}): Tekst => ({ t, ...o });
export const par = (tekst: string | readonly Tekst[], o: Partial<Omit<Par, "vrsta" | "tekst">> = {}): Par =>
  ({ vrsta: "par", tekst: typeof tekst === "string" ? [tx(tekst)] : tekst, ...o });
export const prazanPar = (pt?: number): Par => par("", pt ? { pt } : {});
export const tab = (sirine: readonly number[], redovi: Tab["redovi"], o: Partial<Omit<Tab, "vrsta" | "sirine" | "redovi">> = {}): Tab =>
  ({ vrsta: "tab", sirine, redovi, ...o });
// Font i stil ćelije važe za sav njen tekst.
export const stilovani = (c: Celija): readonly Tekst[] => runs(c.t).map((r) => ({ ...r, b: c.b || r.b, i: c.i || r.i, serif: c.serif || r.serif }));
export const linija = (t: string, n = 20): string => (t.trim() === "" ? "_".repeat(n) : t);
export const runs = (t: Celija["t"]): readonly Tekst[] => (t === undefined ? [] : typeof t === "string" ? [tx(t)] : t);
export const A4 = { sirina: 11906, visina: 16838, gore: 567, desno: 567, dolje: 1021, lijevo: 1418, zaglavlje: 737 } as const;
export const SIRINA_TEKSTA = A4.sirina - A4.desno - A4.lijevo;

// Zaglavlje obrasca: logo, naziv obrasca, revizija, broj stranice i oznaka (kao u uzorcima).
export const ZAGLAVLJE_SIRINE = [1980, 720, 3600, 720, 720, 555, 525, 1080] as const;
export const zaglavljeTabela = (naziv: string, stranica: readonly Tekst[] | null): Tab => tab(ZAGLAVLJE_SIRINE, [
  [{ logo: true, span: 2 }, { t: "Obrazac", b: true, por: "c", span: 1, pt: 14 }, { t: "", span: 2 }, { t: "Revizija: 0", por: "c", span: 2 },
    { t: stranica ?? "{{stranica}}", por: "c" }],
  [{ t: "" }, { t: naziv, por: "c", span: 3 }, { t: "Oznaka:", span: 4 }],
], { pt: 10, visine: [806, 402] });
export const glavaDokumenta = (d: Dokument, stranica: readonly Tekst[] | null): Tab | null =>
  d.glava?.(stranica) ?? (d.zaglavlje ? zaglavljeTabela(d.zaglavlje, stranica) : null);
