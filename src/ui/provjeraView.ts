import { MODELI, pitajClaude } from "../ai/claude";
import { tekstFajla } from "../ai/izvuciTekst";
import type { Ctx } from "./context";
import { fmt, h, kopiraj } from "./dom";
import { stavkeOdjela } from "./odjel";
import { odsjekTekst } from "./tekstView";

const LS_KLJUC = "izvedbeni.apikljuc", LS_PRAVILA = "izvedbeni.provjera", LS_MODEL = "izvedbeni.model", LS_ISTORIJA = "izvedbeni.provjere";
const MAX_ZNAKOVA = 600_000;
const ls = (k: string): string => { try { return localStorage.getItem(k) ?? ""; } catch { return ""; } };
const spremi = (k: string, v: string): void => { try { localStorage.setItem(k, v); } catch { /* samo se ne pamti */ } };
interface Pravilo { readonly t: string; readonly a: boolean }
interface Zapis { readonly vrijeme: string; readonly fajlovi: string; readonly tekst: string }
const citajPravila = (): Pravilo[] => {
  try {
    const p = JSON.parse(ls(LS_PRAVILA) || "[]") as unknown;
    return Array.isArray(p) ? p.flatMap((x): Pravilo[] => (typeof x === "string" ? [{ t: x, a: true }] : typeof (x as Pravilo)?.t === "string" ? [{ t: (x as Pravilo).t, a: (x as Pravilo).a !== false }] : [])) : [];
  } catch { return []; }
};
const citajIstoriju = (): Zapis[] => { try { const p = JSON.parse(ls(LS_ISTORIJA) || "[]") as unknown; return Array.isArray(p) ? (p as Zapis[]).filter((z) => typeof z?.tekst === "string") : []; } catch { return []; } };
const kb = (n: number): string => `${Math.max(1, Math.round(n / 1024))} KB`;

const SISTEM = `Ti si strogi kontrolor izvedbenih projekata za šumarstvo (ŠPD "Unsko-sanske šume", Bosna i Hercegovina). Dobijaš tekst dokumenata jednog projekta (Word/Excel) i, ako su priloženi, kontrolne podatke iz aplikacije.
Pronađi stvarne greške: računske (zbirovi, procenti, m³/ha, stabla/ha, intenzitet), nedosljednosti između dokumenata i unutar njih (broj odjela, GJ, odsjek, površina, gazdinska klasa, mase, broj stabala, godine), tekst koji je očito preostao iz drugog odjela, te očite pravopisne i terminološke greške.
Odgovaraj na bosanskom. Za svaku grešku napiši: dokument, mjesto (poglavlje/tabela), šta piše, šta bi trebalo biti i zašto. Poredaj od najozbiljnije. Ako nisi siguran, označi "provjeriti" i objasni sumnju. Ne izmišljaj greške; ako nešto izgleda u redu, nemoj to navoditi. Na kraju daj kratak sažetak (broj grešaka po ozbiljnosti).
Pravila korisnika ispod imaju prednost: opisuju na šta posebno paziti i šta se na prvi pogled čini nelogičnim, a ispravno je.`;

const kontrolniPodaci = (ctx: Ctx): string => {
  const s = stavkeOdjela(ctx).map(odsjekTekst);
  return `Kontrolni podaci iz aplikacije za odjel ${ctx.odsjek.odjel}, GJ ${ctx.odsjek.gj}:\n` + s.map((o) =>
    `- odsjek ${o.odsjek}: površina ${fmt(o.povrsina)} ha, GK ${o.gk}, doznačeno stabala ${o.stabla}, doznačena masa po razredima (5-10, 11-20, 21-30, 31-50, 51-80, >80) ${o.razredi.map((x) => fmt(x)).join(" / ")} m³, ukupno ${fmt(o.razredi.reduce((a, b) => a + b, 0))} m³, intenzitet lišćari ${o.lis ? `${fmt(o.lis.ost, 1)} % (dozvoljeno ${o.lis.doz === null ? "n/a" : fmt(o.lis.doz, 1)})` : "n/a"}, četinari ${o.cet ? `${fmt(o.cet.ost, 1)} % (dozvoljeno ${o.cet.doz === null ? "n/a" : fmt(o.cet.doz, 1)})` : "n/a"}`).join("\n");
};

export function provjeraView(ctx: Ctx): HTMLElement {
  const kljuc = h("input", { type: "password", value: ls(LS_KLJUC), placeholder: "sk-ant-…", autocomplete: "off", ariaLabel: "API ključ" });
  kljuc.onchange = () => spremi(LS_KLJUC, kljuc.value.trim());
  const model = h("select", {}, ...MODELI.map(([id, naziv]) => h("option", { value: id }, naziv)));
  model.value = ls(LS_MODEL) || MODELI[0][0];
  model.onchange = () => spremi(LS_MODEL, model.value);

  // ---- pravila: uključivanje/isključivanje, izmjena, brisanje ----
  const pravilaEl = h("div", { className: "stack" });
  let pravila = citajPravila();
  const snimiPravila = (): void => { spremi(LS_PRAVILA, JSON.stringify(pravila)); crtajPravila(); };
  function crtajPravila(): void {
    pravilaEl.replaceChildren(...(pravila.length ? pravila.map((p, i) => {
      const t = h("textarea", { rows: 2, maxLength: 1500, value: p.t, ariaLabel: `Pravilo ${i + 1}` });
      t.onchange = () => { pravila = pravila.flatMap((x, j) => (j !== i ? [x] : t.value.trim() ? [{ ...x, t: t.value.trim() }] : [])); snimiPravila(); };
      const aktivno = h("input", { type: "checkbox", checked: p.a });
      aktivno.onchange = () => { pravila = pravila.map((x, j) => (j === i ? { ...x, a: aktivno.checked } : x)); snimiPravila(); };
      const ukloni = h("button", { type: "button", className: "ghost" }, "Ukloni");
      ukloni.onclick = () => { pravila = pravila.filter((_, j) => j !== i); snimiPravila(); };
      return h("div", { className: "siroko" }, h("div", { className: "alati" }, h("b", {}, `Pravilo ${i + 1}`), h("label", { className: "inline" }, aktivno, " uključeno"), ukloni), t);
    }) : [h("p", { className: "note" }, "Još nema pravila: provjera radi samo s općim kriterijima.")]));
  }
  crtajPravila();
  const novo = h("textarea", { rows: 2, maxLength: 1500, placeholder: "Nova uputa, npr. „Intenzitet iznad ŠGO je dozvoljen u GK 4119 ako je obrazložen.“" });
  const dodaj = h("button", { type: "button", className: "ghost" }, "Dodaj pravilo");
  dodaj.onclick = () => { if (!novo.value.trim()) return; pravila = [...pravila, { t: novo.value.trim(), a: true }]; novo.value = ""; snimiPravila(); };

  // ---- fajlovi: odabir ili prevlačenje, popis s uklanjanjem ----
  let fajlovi: File[] = [];
  const popis = h("div", { className: "stack" });
  const unos = h("input", { type: "file", multiple: true, accept: ".docx,.xlsx" });
  const dodajFajlove = (lista: Iterable<File>): void => {
    const dobri = [...lista].filter((f) => /\.(docx|xlsx)$/i.test(f.name));
    fajlovi = [...fajlovi.filter((x) => !dobri.some((n) => n.name === x.name)), ...dobri];
    crtajPopis();
  };
  function crtajPopis(): void {
    popis.replaceChildren(...fajlovi.map((f, i) => {
      const x = h("button", { type: "button", className: "ghost" }, "Ukloni");
      x.onclick = () => { fajlovi = fajlovi.filter((_, j) => j !== i); crtajPopis(); };
      return h("div", { className: "alati" }, h("span", {}, `${f.name} (${kb(f.size)})`), x);
    }));
  }
  unos.onchange = () => { dodajFajlove(unos.files ?? []); unos.value = ""; };
  const zona = h("div", { className: "ai-zona" }, "Prevuci .docx / .xlsx ovdje ili ", unos);
  zona.ondragover = (e) => { e.preventDefault(); zona.classList.add("preko"); };
  zona.ondragleave = () => zona.classList.remove("preko");
  zona.ondrop = (e) => { e.preventDefault(); zona.classList.remove("preko"); dodajFajlove(e.dataTransfer?.files ?? []); };

  const saPodacima = h("input", { type: "checkbox", checked: true });
  const status = h("p", { className: "note" });
  const rezultat = h("pre", { className: "ai-rezultat" });
  const pokreni = h("button", { type: "button", className: "primary" }, "Provjeri projekat");
  const prekini = h("button", { type: "button", className: "ghost" }, "Prekini");
  prekini.hidden = true;
  const kopija = h("button", { type: "button", className: "ghost" }, "Kopiraj rezultat");
  kopija.onclick = () => void kopiraj(rezultat.textContent ?? "", kopija);
  const istorijaEl = h("div", { className: "stack" });
  const crtajIstoriju = (): void => {
    const z = citajIstoriju();
    istorijaEl.replaceChildren(...(z.length ? z.map((r) => {
      const b = h("button", { type: "button", className: "ghost" }, `${r.vrijeme} · ${r.fajlovi}`);
      b.onclick = () => { rezultat.textContent = r.tekst; status.textContent = `Prikazana ranija provjera (${r.vrijeme}).`; };
      return b;
    }) : [h("p", { className: "note" }, "Nema ranijih provjera.")]));
  };
  crtajIstoriju();

  let kontrola: AbortController | null = null;
  prekini.onclick = () => kontrola?.abort();
  pokreni.onclick = async () => {
    if (!kljuc.value.trim()) return ctx.toast("Upiši API ključ.");
    if (!fajlovi.length) return ctx.toast("Dodaj bar jedan .docx ili .xlsx fajl.");
    pokreni.disabled = true; prekini.hidden = false; rezultat.textContent = "";
    kontrola = new AbortController();
    const start = Date.now();
    try {
      status.textContent = "Čitam fajlove…";
      const dijelovi = await Promise.all(fajlovi.map(async (f) => `<fajl naziv="${f.name}">\n${tekstFajla(f.name, new Uint8Array(await f.arrayBuffer()))}\n</fajl>`));
      let korisnik = dijelovi.join("\n\n");
      if (saPodacima.checked) korisnik = `${kontrolniPodaci(ctx)}\n\n${korisnik}`;
      if (korisnik.length > MAX_ZNAKOVA) throw new Error(`Fajlovi su preveliki (${Math.round(korisnik.length / 1000)}k znakova, najviše ${MAX_ZNAKOVA / 1000}k). Provjeri po dio.`);
      const aktivna = pravila.filter((p) => p.a);
      const sistem = aktivna.length ? `${SISTEM}\n\nPravila korisnika:\n${aktivna.map((p, i) => `${i + 1}. ${p.t}`).join("\n")}` : SISTEM;
      status.textContent = `Šaljem ${Math.round(korisnik.length / 1000)}k znakova na provjeru (${aktivna.length} pravila)…`;
      const tekst = (await pitajClaude({ kljuc: kljuc.value.trim(), model: model.value, sistem, korisnik, signal: kontrola.signal })) || "(prazan odgovor)";
      rezultat.textContent = tekst;
      status.textContent = `Gotovo za ${Math.round((Date.now() - start) / 1000)} s.`;
      spremi(LS_ISTORIJA, JSON.stringify([{ vrijeme: new Date().toLocaleString("bs"), fajlovi: fajlovi.map((f) => f.name).join(", ").slice(0, 120), tekst }, ...citajIstoriju()].slice(0, 5)));
      crtajIstoriju();
    } catch (e) {
      status.textContent = e instanceof DOMException && e.name === "AbortError" ? "Provjera prekinuta." : `Provjera nije uspjela: ${e instanceof Error ? e.message : String(e)}`;
    } finally { pokreni.disabled = false; prekini.hidden = true; }
  };

  return h("div", { className: "stack" },
    h("p", { className: "note" }, "Samo za admina. Sadržaj fajlova se šalje Anthropic API-ju radi provjere; API ključ i pravila se čuvaju samo u ovom pregledniku."),
    h("section", { className: "block" }, h("h3", {}, "Postavke provjere"),
      h("div", { className: "forma" }, h("label", {}, "API ključ", kljuc), h("label", {}, "Model", model))),
    h("section", { className: "block" }, h("h3", {}, "Upute: na šta paziti"),
      h("p", { className: "note" }, "Dodaj pravila postepeno (šta tražiti, šta izgleda nelogično a ispravno je). Isključeno pravilo se ne šalje."),
      pravilaEl, novo, dodaj),
    h("section", { className: "block" }, h("h3", {}, "Fajlovi projekta"),
      zona, popis,
      h("div", { className: "alati" }, h("label", { className: "inline" }, saPodacima, ` priloži podatke odjela ${ctx.odsjek.odjel} iz aplikacije`)),
      h("div", { className: "alati" }, pokreni, prekini, kopija), status, rezultat),
    h("section", { className: "block" }, h("h3", {}, "Ranije provjere (zadnjih 5)"), istorijaEl));
}
