// Unos postoji samo u pregledniku: podsjetnik izlazi kad izmjene sedam dana nisu snimljene u kopiju.
export interface StanjeKopije { readonly zadnja: number; readonly izmjenaOd: number; readonly odgodjenoDo: number } // 0 = nema
const KEY = "izvedbeni.kopija", DAN = 86_400_000;
export const ROK_DANA = 7;
const PRAZNO: StanjeKopije = { zadnja: 0, izmjenaOd: 0, odgodjenoDo: 0 };

export const trebaKopija = (s: StanjeKopije, sad: number): boolean => s.izmjenaOd > 0 && sad - s.izmjenaOd >= ROK_DANA * DAN && sad >= s.odgodjenoDo;
export const nakonIzmjene = (s: StanjeKopije, kad: number): StanjeKopije => (s.izmjenaOd ? s : { ...s, izmjenaOd: kad });
export const nakonKopije = (sad: number): StanjeKopije => ({ ...PRAZNO, zadnja: sad });
export const odgodi = (s: StanjeKopije, sad: number): StanjeKopije => ({ ...s, odgodjenoDo: sad + ROK_DANA * DAN });

export function citajStanje(): StanjeKopije {
  try {
    const x = JSON.parse(localStorage.getItem(KEY) ?? "{}") as Partial<Record<keyof StanjeKopije, unknown>> | null;
    const n = (v: unknown): number => (typeof v === "number" && Number.isFinite(v) && v > 0 ? v : 0);
    return { zadnja: n(x?.zadnja), izmjenaOd: n(x?.izmjenaOd), odgodjenoDo: n(x?.odgodjenoDo) };
  } catch { return PRAZNO; }
}
export const spremiStanje = (s: StanjeKopije): void => { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* podsjetnik se samo ne pamti */ } };
export const imeKopije = (sad: number): string => { const d = new Date(sad), dva = (x: number): string => String(x).padStart(2, "0"); return `izvedbeni-projekti-kopija-${d.getFullYear()}-${dva(d.getMonth() + 1)}-${dva(d.getDate())}.json`; };
