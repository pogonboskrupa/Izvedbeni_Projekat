export const KLASE = ["0–5", "6–10", "11–20", "21–30", "31–50", "51–80", ">80"] as const;
export type Vals = readonly number[]; // uvijek KLASE.length elemenata
export type PoVrstama = Readonly<Record<string, Vals>>;

export interface Odsjek {
  readonly gjBr: number; readonly gj: string; readonly odjel: string; readonly odsjek: number;
  readonly povrsina: number; readonly gk: number; readonly sklop: number | null;
  readonly v: PoVrstama; // zaliha m³/ha
  readonly n: PoVrstama; // broj stabala /ha
}
// `ukupno` (m³/ha po vrsti) postoji i kad raspodjela po debljinskim klasama nije poznata (klase starosti).
export interface Normala { readonly vrste: PoVrstama; readonly ukupno?: Readonly<Record<string, number>>; readonly intenzitet: { readonly Č?: number; readonly L?: number } }
export interface Elaborat {
  readonly odsjeci: readonly Odsjek[];
  readonly prirast: Readonly<Record<string, PoVrstama>>; // ključ "gjBr|gk", m³/ha/god
  readonly normale: Readonly<Record<string, Normala>>;
  readonly cjenovnik: Cjenovnik;
}

export const GRUPE = ["cet", "buk", "plem", "hrast"] as const;
export type Grupa = (typeof GRUPE)[number];

export interface OdsjekState {
  readonly povrsina: number | null; // null = iz elaborata
  readonly godine: number;
  readonly prirastZaSve: boolean;
  readonly doznaka: PoVrstama; // m³
  readonly stabla: PoVrstama; // doznačena stabla, kom
  readonly omjer: Readonly<Record<Grupa, Readonly<Record<string, number>>>>; // m³ po sortimentu
  readonly updatedAt: number;
  readonly sistem: string | null; // sistem gospodarenja na obrascu; null = podrazumijevani
  readonly izvor: Izvor; // odakle dolaze taksacioni podaci po ha
  readonly rucno: { readonly v: PoVrstama; readonly n: PoVrstama }; // ručni unos po ha (m³/ha, kom/ha)
}
export type Izvor = "elaborat" | "rucno";
// Ručno upisani tekst obrazaca (prijava sječe, zapisnik, troškovi), po odjelu; ključ "_" vrijedi za sve odjele.
export type Obrazac = Readonly<Record<string, string>>;
export type Obrasci = Readonly<Record<string, Obrazac>>;
export interface Cijena { readonly prodaja: number | null; readonly panj: number | null }
export type Cjenovnik = Readonly<Record<string, Cijena>>; // ključ "grupa.sortiment"

export const defaultState = (): OdsjekState => ({
  povrsina: null, godine: 9, prirastZaSve: true, doznaka: {}, stabla: {},
  omjer: { cet: {}, buk: {}, plem: {}, hrast: {} }, updatedAt: 0, sistem: null,
  izvor: "elaborat", rucno: { v: {}, n: {} },
});
export const odsjekId = (o: Odsjek): string => `${o.gjBr}_${o.odjel.replace(/\//g, "~")}_${o.odsjek}_${o.povrsina}`;
