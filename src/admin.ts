// Admin pristup je samo skrivanje taba u pregledniku (aplikacija je statična): šifra se provjerava preko SHA-256 otiska,
// a stvarna zaštita je što se API ključ čuva samo u pregledniku admina. Ne koristiti za povjerljive podatke.
const OTISAK = "8125f1e20b3043ef2145f6829d76521b6489e87b4bc82861b12578ea909ba1b4";
const KEY = "izvedbeni.admin";

const sha256 = async (s: string): Promise<string> =>
  Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s))), (b) => b.toString(16).padStart(2, "0")).join("");

export const jeAdmin = (): boolean => { try { return localStorage.getItem(KEY) === OTISAK; } catch { return false; } };
export async function prijaviAdmina(sifra: string): Promise<boolean> {
  if ((await sha256(sifra)) !== OTISAK) return false;
  try { localStorage.setItem(KEY, OTISAK); } catch { return false; }
  return true;
}
export const odjaviAdmina = (): void => { try { localStorage.removeItem(KEY); } catch { /* već odjavljen */ } };
