import { MODELI, pitajClaude } from "../ai/claude";
import { tekstFajla } from "../ai/izvuciTekst";
import type { Ctx } from "./context";
import { fmt, h, kopiraj } from "./dom";
import { stavkeOdjela } from "./odjel";
import { odsjekTekst } from "./tekstView";

const LS_KLJUC = "izvedbeni.apikljuc", LS_PRAVILA = "izvedbeni.provjera", LS_MODEL = "izvedbeni.model";
const MAX_ZNAKOVA = 600_000;
const ls = (k: string): string => { try { return localStorage.getItem(k) ?? ""; } catch { return ""; } };
const spremi = (k: string, v: string): void => { try { localStorage.setItem(k, v); } catch { /* samo se ne pamti */ } };
const citajPravila = (): string[] => { try { const p = JSON.parse(ls(LS_PRAVILA) || "[]") as unknown; return Array.isArray(p) ? p.filter((x): x is string => typeof x === "string") : []; } catch { return []; } };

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

  const pravilaEl = h("div", { className: "stack" });
  let pravila = citajPravila();
  const crtajPravila = (): void => {
    pravilaEl.replaceChildren(...pravila.map((p, i) => {
      const t = h("textarea", { rows: 2, maxLength: 1500, value: p, ariaLabel: `Pravilo ${i + 1}` });
      t.onchange = () => { pravila = pravila.map((x, j) => (j === i ? t.value.trim() : x)).filter((x) => x !== ""); spremi(LS_PRAVILA, JSON.stringify(pravila)); crtajPravila(); };
      return h("label", { className: "siroko" }, `Pravilo ${i + 1}`, t);
    }));
  };
  crtajPravila();
  const novo = h("textarea", { rows: 2, maxLength: 1500, placeholder: "Nova uputa, npr. „Intenzitet iznad ŠGO je dozvoljen u GK 4119 ako je obrazložen.“" });
  const dodaj = h("button", { type: "button", className: "ghost" }, "Dodaj pravilo");
  dodaj.onclick = () => { if (!novo.value.trim()) return; pravila = [...pravila, novo.value.trim()]; novo.value = ""; spremi(LS_PRAVILA, JSON.stringify(pravila)); crtajPravila(); };

  const fajlovi = h("input", { type: "file", multiple: true, accept: ".docx,.xlsx" });
  const saPodacima = h("input", { type: "checkbox", checked: true });
  const status = h("p", { className: "note" });
  const rezultat = h("pre", { className: "ai-rezultat" });
  const pokreni = h("button", { type: "button", className: "primary" }, "Provjeri projekat");
  const kopija = h("button", { type: "button", className: "ghost" }, "Kopiraj rezultat");
  kopija.onclick = () => void kopiraj(rezultat.textContent ?? "", kopija);

  pokreni.onclick = async () => {
    const lista = [...(fajlovi.files ?? [])];
    if (!kljuc.value.trim()) return ctx.toast("Upiši API ključ.");
    if (!lista.length) return ctx.toast("Odaberi bar jedan .docx ili .xlsx fajl.");
    pokreni.disabled = true; rezultat.textContent = "";
    try {
      status.textContent = "Čitam fajlove…";
      const dijelovi = await Promise.all(lista.map(async (f) => `<fajl naziv="${f.name}">\n${tekstFajla(f.name, new Uint8Array(await f.arrayBuffer()))}\n</fajl>`));
      let korisnik = dijelovi.join("\n\n");
      if (saPodacima.checked) korisnik = `${kontrolniPodaci(ctx)}\n\n${korisnik}`;
      if (korisnik.length > MAX_ZNAKOVA) throw new Error(`Fajlovi su preveliki (${Math.round(korisnik.length / 1000)}k znakova, najviše ${MAX_ZNAKOVA / 1000}k). Provjeri po dio.`);
      status.textContent = `Šaljem ${Math.round(korisnik.length / 1000)}k znakova na provjeru…`;
      const sistem = pravila.length ? `${SISTEM}\n\nPravila korisnika:\n${pravila.map((p, i) => `${i + 1}. ${p}`).join("\n")}` : SISTEM;
      rezultat.textContent = (await pitajClaude({ kljuc: kljuc.value.trim(), model: model.value, sistem, korisnik })) || "(prazan odgovor)";
      status.textContent = "Gotovo.";
    } catch (e) {
      status.textContent = `Provjera nije uspjela: ${e instanceof Error ? e.message : String(e)}`;
    } finally { pokreni.disabled = false; }
  };

  return h("div", { className: "stack" },
    h("p", { className: "note" }, "Samo za admina. Sadržaj fajlova se šalje Anthropic API-ju radi provjere; API ključ se čuva samo u ovom pregledniku."),
    h("section", { className: "block" }, h("h3", {}, "Postavke provjere"),
      h("div", { className: "forma" }, h("label", {}, "API ključ", kljuc), h("label", {}, "Model", model))),
    h("section", { className: "block" }, h("h3", {}, "Upute: na šta paziti"),
      h("p", { className: "note" }, "Dodaj pravila postepeno (šta tražiti, šta izgleda nelogično a ispravno je). Pamte se u ovom pregledniku."),
      pravilaEl, novo, dodaj),
    h("section", { className: "block" }, h("h3", {}, "Fajlovi projekta"),
      h("div", { className: "alati" }, fajlovi, h("label", { className: "inline" }, saPodacima, ` priloži podatke odjela ${ctx.odsjek.odjel} iz aplikacije`)),
      h("div", { className: "alati" }, pokreni, kopija), status, rezultat));
}
