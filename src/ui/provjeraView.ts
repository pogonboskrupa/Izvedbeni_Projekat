import { MODELI, pitajClaude } from "../ai/claude";
import { citajZapise, dodajZapis, prepoznajProjekat, type Zapis } from "../ai/historija";
import { provjeriKategorizaciju } from "../ai/kategorizacija";
import { provjeriTabelarni, provjeriZapisnikKategorije } from "../ai/kategorizacijaUnakrsno";
import { provjeriVlake } from "../ai/vlake";
import { uporediOmjer } from "../ai/omjerUsporedba";
import { KOMPLET, LAGANI, nazivVrste, prepoznajVrstu, provjeriOdluku, type Vrsta } from "../ai/vrsta";
import { GEMINI_MODELI, pitajGemini } from "../ai/gemini";
import { tekstFajla } from "../ai/izvuciTekst";
import { sveProvjere, type Nalaz } from "../ai/racunskeProvjere";
import { ocjenaPodudarnosti, opisiStrukturu, uporediStrukturu } from "../ai/struktura";
import { analizaBlob, preporuke } from "../print/analizaDok";
import { preuzmi } from "../download";
import { reference } from "./referenca";
import type { Ctx } from "./context";
import { fmt, h, kopiraj } from "./dom";
import { stavkeOdjela, zbirOdjela } from "./odjel";
import { odsjekTekst } from "./tekstView";

const LS_KLJUC = "izvedbeni.apikljuc", LS_PRAVILA = "izvedbeni.provjera", LS_MODEL = "izvedbeni.model", LS_ISTORIJA = "izvedbeni.provjere", LS_GKLJUC = "izvedbeni.geminikljuc", LS_GMODEL = "izvedbeni.geminimodel", LS_DAV = "izvedbeni.davatelj";
// Dokumenti s vlastitom provjerom (opći provjeravač zbirova bi davao lažne nalaze).
const VLASTITE: readonly Vrsta[] = ["kategorizacija", "tabelarni", "vlake"];
const jeGemini = (): boolean => ls(LS_DAV) === "gemini";
const MAX_ZNAKOVA = 600_000;
const ls = (k: string): string => { try { return localStorage.getItem(k) ?? ""; } catch { return ""; } };
const spremi = (k: string, v: string): void => { try { localStorage.setItem(k, v); } catch { /* samo se ne pamti */ } };
interface Pravilo { readonly t: string; readonly a: boolean }
const citajPravila = (): Pravilo[] => {
  try {
    const p = JSON.parse(ls(LS_PRAVILA) || "[]") as unknown;
    return Array.isArray(p) ? p.flatMap((x): Pravilo[] => (typeof x === "string" ? [{ t: x, a: true }] : typeof (x as Pravilo)?.t === "string" ? [{ t: (x as Pravilo).t, a: (x as Pravilo).a !== false }] : [])) : [];
  } catch { return []; }
};
const citajIstoriju = (): Zapis[] => citajZapise(ls(LS_ISTORIJA));
const kb = (n: number): string => `${Math.max(1, Math.round(n / 1024))} KB`;

const SISTEM = `Ti si strogi kontrolor izvedbenih projekata za šumarstvo (ŠPD "Unsko-sanske šume", Bosna i Hercegovina). Dobijaš tekst dokumenata jednog projekta (Word/Excel). Projekat čine: naslovnica, rješenje, odluka, taksacioni podaci, omjer sortimenata, kategorizacija uslova rada (sječa, izvoz, iznos; bodovi → kategorija I–V, upisuje se u zapisnik, može se raditi po transportnim zonama), tabelarni prikaz elemenata, vlake (spisak svih vlaka s dužinama; prosječna dužina = zbir dužina u metrima / broj vlaka), tekstualni dio, prijava sječe i zapisnik. Nazivi variraju (npr. „Omjer“, „Omjer sort.“, „Omjer sortimenata“), pa dokument prepoznaj po sadržaju; atribut vrsta je samo procjena aplikacije. Naslovnica, rješenje i odluka su uglavnom formalni: provjeri samo odjel, GJ, datume i očite greške i, ako su priloženi, kontrolne podatke iz aplikacije.
Pronađi stvarne greške: računske (zbirovi, procenti, m³/ha, stabla/ha, intenzitet), nedosljednosti između dokumenata i unutar njih (broj odjela, GJ, odsjek, površina, gazdinska klasa, mase, broj stabala, godine), tekst koji je očito preostao iz drugog odjela, te očite pravopisne i terminološke greške.
Odgovaraj na bosanskom. Za svaku grešku napiši: dokument, mjesto (poglavlje/tabela), šta piše, šta bi trebalo biti i zašto. Poredaj od najozbiljnije. Ako nisi siguran, označi "provjeriti" i objasni sumnju. Ne izmišljaj greške; ako nešto izgleda u redu, nemoj to navoditi. Na kraju daj kratak sažetak (broj grešaka po ozbiljnosti).
Pravila korisnika ispod imaju prednost: opisuju na šta posebno paziti i šta se na prvi pogled čini nelogičnim, a ispravno je.`;

const kontrolniPodaci = (ctx: Ctx): string => {
  const s = stavkeOdjela(ctx).map(odsjekTekst);
  return `Kontrolni podaci iz aplikacije za odjel ${ctx.odsjek.odjel}, GJ ${ctx.odsjek.gj}:\n` + s.map((o) =>
    `- odsjek ${o.odsjek}: površina ${fmt(o.povrsina)} ha, GK ${o.gk}, doznačeno stabala ${o.stabla}, doznačena masa po razredima (5-10, 11-20, 21-30, 31-50, 51-80, >80) ${o.razredi.map((x) => fmt(x)).join(" / ")} m³, ukupno ${fmt(o.razredi.reduce((a, b) => a + b, 0))} m³, intenzitet lišćari ${o.lis ? `${fmt(o.lis.ost, 1)} % (dozvoljeno ${o.lis.doz === null ? "n/a" : fmt(o.lis.doz, 1)})` : "n/a"}, četinari ${o.cet ? `${fmt(o.cet.ost, 1)} % (dozvoljeno ${o.cet.doz === null ? "n/a" : fmt(o.cet.doz, 1)})` : "n/a"}`).join("\n");
};

// Stanje se pamti između ponovnih crtanja (promjena podtaba).
const st = { pod: "provjera" as "provjera" | "analiza" | "pravila" | "kljuc" | "istorija", fajlovi: [] as File[], nalazi: null as Nalaz[] | null, ai: "", status: "", saPodacima: true, filter: "sve" as "sve" | "greška" | "upozorenje", vrste: {} as Record<string, Vrsta>, histFilter: "", tekstovi: [] as string[], aiModel: "" };
const POD = [["provjera", "Provjera"], ["analiza", "Analiza"], ["pravila", "Pravila"], ["kljuc", "API ključ"], ["istorija", "Historija pregleda"]] as const;
const maska = (k: string): string => (k ? `${k.slice(0, 7)}…${k.slice(-4)}` : "nije sačuvan");

export function provjeraView(ctx: Ctx): HTMLElement {
  const podaciApp = () => stavkeOdjela(ctx).map(odsjekTekst);
  let pravila = citajPravila();
  const korijen = h("div", { className: "stack pv-wide" });
  const crtaj = (): void => {
    const nav = h("nav", { className: "pod" }, ...POD.map(([id, naziv]) => {
      const b = h("button", { type: "button", role: "tab" }, naziv);
      b.setAttribute("aria-selected", String(id === st.pod));
      b.onclick = () => { st.pod = id; crtaj(); };
      return b;
    }));
    korijen.replaceChildren(
      h("p", { className: "note" }, "Samo za admina. Računske provjere rade u pregledniku; AI provjera šalje sadržaj fajlova izabranom AI davatelju (Claude ili Gemini). Ključ i pravila se čuvaju samo u ovom pregledniku."),
      nav, st.pod === "provjera" ? provjeraPod() : st.pod === "analiza" ? analizaPod() : st.pod === "pravila" ? pravilaPod() : st.pod === "kljuc" ? kljucPod() : historijaPod());
  };

  // ---- podtab: API ključ s dugmetom Sačuvaj ----
  function kljucPod(): HTMLElement {
    const davatelj = h("select", { ariaLabel: "AI davatelj" }, h("option", { value: "claude" }, "Claude (Anthropic)"), h("option", { value: "gemini" }, "Gemini (Google)"));
    davatelj.value = jeGemini() ? "gemini" : "claude";
    davatelj.onchange = () => { spremi(LS_DAV, davatelj.value); crtaj(); ctx.toast("AI davatelj je sačuvan."); };
    const g = jeGemini();
    const lsKljuc = g ? LS_GKLJUC : LS_KLJUC, lsModel = g ? LS_GMODEL : LS_MODEL, modeli = g ? GEMINI_MODELI : MODELI, prefiks = g ? "AIza" : "sk-ant-";
    const unos = h("input", { type: "password", placeholder: g ? "Gemini API ključ" : "sk-ant-…", autocomplete: "off", ariaLabel: "API ključ" });
    const stanjeKljuca = h("p", { className: "note" }, `Sačuvan ključ: ${maska(ls(lsKljuc))}`);
    const prikazi = h("button", { type: "button", className: "ghost" }, "Prikaži");
    prikazi.onclick = () => { unos.type = unos.type === "password" ? "text" : "password"; prikazi.textContent = unos.type === "password" ? "Prikaži" : "Sakrij"; };
    const sacuvaj = h("button", { type: "button", className: "primary" }, "Sačuvaj ključ");
    const spremiKljuc = (): void => {
      const v = unos.value.trim();
      // Gemini ključevi nemaju stalan prefiks (novi ne počinju sa „AIza“), pa se provjerava samo oblik.
      if (g ? !/^[\w.\-]{20,}$/.test(v) : !v.startsWith(prefiks)) return ctx.toast(g ? "Ključ izgleda neispravno (bez razmaka, najmanje 20 znakova)." : `Ključ treba počinjati sa ${prefiks}.`);
      spremi(lsKljuc, v); unos.value = "";
      stanjeKljuca.textContent = `Sačuvan ključ: ${maska(v)}`;
      ctx.toast("API ključ je sačuvan u ovom pregledniku.");
    };
    sacuvaj.onclick = spremiKljuc;
    unos.onkeydown = (e) => { if (e.key === "Enter") spremiKljuc(); };
    const obrisi = h("button", { type: "button", className: "ghost" }, "Obriši ključ");
    obrisi.onclick = () => { spremi(lsKljuc, ""); stanjeKljuca.textContent = `Sačuvan ključ: ${maska("")}`; ctx.toast("Ključ je obrisan."); };
    const model = h("select", { ariaLabel: "Model" }, ...modeli.map(([id, naziv]) => h("option", { value: id }, naziv)));
    model.value = ls(lsModel) || modeli[0][0];
    model.onchange = () => { spremi(lsModel, model.value); ctx.toast("Model je sačuvan."); };
    const rucni = h("input", { type: "text", placeholder: "npr. gemini-3.5-flash-lite", ariaLabel: "Naziv modela", value: (/^gemini-2/.test(ls(lsModel)) ? "" : ls(lsModel)) || modeli[0][0], maxLength: 60 });
    rucni.onchange = () => { const v = rucni.value.trim(); if (!/^[\w.\-]{3,60}$/.test(v)) return ctx.toast("Neispravan naziv modela."); spremi(lsModel, v); ctx.toast("Model je sačuvan."); };
    return h("section", { className: "block stack" }, h("h3", {}, "AI davatelj, API ključ i model"), h("label", {}, "Davatelj", davatelj), stanjeKljuca,
      h("label", {}, "Novi ključ", h("div", { className: "alati" }, unos, prikazi)),
      h("div", { className: "alati" }, sacuvaj, obrisi), h("label", {}, "Model", g ? rucni : model),
      h("p", { className: "note" }, "Ključevi se čuvaju samo u ovom pregledniku. Dokumenti se šalju izabranom davatelju (Anthropic ili Google)."));
  }

  // ---- podtab: pravila ----
  function pravilaPod(): HTMLElement {
    const snimi = (): void => { spremi(LS_PRAVILA, JSON.stringify(pravila)); crtaj(); };
    const lista = pravila.length ? pravila.map((p, i) => {
      const t = h("textarea", { rows: 3, maxLength: 1500, value: p.t, ariaLabel: `Pravilo ${i + 1}` });
      t.onchange = () => { pravila = pravila.flatMap((q, j) => (j !== i ? [q] : t.value.trim() ? [{ ...q, t: t.value.trim() }] : [])); snimi(); };
      const aktivno = h("input", { type: "checkbox", checked: p.a });
      aktivno.onchange = () => { pravila = pravila.map((q, j) => (j === i ? { ...q, a: aktivno.checked } : q)); snimi(); };
      const ukloni = h("button", { type: "button", className: "ghost" }, "Ukloni");
      ukloni.onclick = () => { pravila = pravila.filter((_, j) => j !== i); snimi(); };
      return h("div", { className: "block stack" }, h("div", { className: "alati" }, h("b", {}, `Pravilo ${i + 1}`), h("label", { className: "inline" }, aktivno, " uključeno"), ukloni), t);
    }) : [h("p", { className: "note" }, "Još nema pravila: AI provjera radi samo s općim kriterijima.")];
    const novo = h("textarea", { rows: 3, maxLength: 1500, placeholder: "Nova uputa, npr. „Intenzitet iznad ŠGO je dozvoljen u GK 4119 ako je obrazložen.“" });
    const dodaj = h("button", { type: "button", className: "primary" }, "Dodaj pravilo");
    dodaj.onclick = () => { if (!novo.value.trim()) return; pravila = [...pravila, { t: novo.value.trim(), a: true }]; snimi(); };
    return h("section", { className: "block stack" }, h("h3", {}, "Na šta paziti"),
      h("p", { className: "note" }, "Dodaj pravila postepeno: šta tražiti i šta izgleda nelogično, a ispravno je. Isključeno pravilo se ne šalje AI-ju."),
      ...lista, novo, dodaj);
  }

  // ---- podtab: istorija ----
  function historijaPod(): HTMLElement {
    const z = citajIstoriju();
    const trazi = h("input", { type: "search", placeholder: "Filtriraj po odjelu, GJ ili fajlu…", ariaLabel: "Filter historije", value: st.histFilter });
    const lista = h("div", { className: "stack" });
    const crtajListu = (): void => {
      const q = st.histFilter.trim().toLowerCase();
      const prikaz = z.filter((r) => !q || `${r.projekat.odjel} ${r.projekat.gj} ${r.fajlovi.map((f) => f.naziv).join(" ")} ${r.vrijeme}`.toLowerCase().includes(q));
      lista.replaceChildren(...(prikaz.length ? prikaz.map((r) => {
        const ukloni = h("button", { type: "button", className: "ghost" }, "Obriši zapis");
        ukloni.onclick = () => { spremi(LS_ISTORIJA, JSON.stringify(citajIstoriju().filter((x) => x.iso !== r.iso || x.vrijeme !== r.vrijeme))); crtaj(); };
        const stanje = r.nalazi.length || r.greske || r.upozorenja ? h("span", { className: "alati" }, h("span", { className: `bedz ${r.greske ? "greska" : "ok"}` }, `${r.greske} grešaka`), h("span", { className: `bedz ${r.upozorenja ? "upoz" : "ok"}` }, `${r.upozorenja} upozorenja`)) : h("span", {});
        return h("details", { className: "block pv-hist" },
          h("summary", {}, h("b", {}, `Odjel ${r.projekat.odjel} · G.J. ${r.projekat.gj}`), h("span", { className: "bedz vrsta" }, r.nacin), h("small", {}, r.vrijeme), stanje),
          h("div", { className: "stack" },
            h("p", { className: "note" }, `Projekat prepoznat ${r.projekat.izvor === "dokumenti" ? "iz sadržaja dokumenata" : "prema odjelu odabranom u aplikaciji"}${r.model ? ` · model: ${r.model}` : ""}.`),
            h("ul", { className: "nalazi" }, ...r.fajlovi.map((f) => h("li", {}, h("span", { className: "bedz vrsta" }, nazivVrste(f.vrsta)), h("span", {}, f.naziv)))),
            ...(r.nalazi.length ? [h("ul", { className: "nalazi" }, ...r.nalazi.map((x) => h("li", { className: x.ozb === "greška" ? "greska" : "upoz" }, h("span", { className: `bedz ${x.ozb === "greška" ? "greska" : "upoz"}` }, x.ozb), h("span", {}, `${x.dok}: ${x.poruka}`))))] : []),
            ...(r.ai ? [h("pre", { className: "ai-rezultat" }, r.ai)] : []), ukloni));
      }) : [h("p", { className: "note" }, z.length ? "Nema zapisa za ovaj filter." : "Još nema pregleda. Svaka provjera se ovdje bilježi s projektom i vremenom.")]));
    };
    trazi.oninput = () => { st.histFilter = trazi.value; crtajListu(); };
    crtajListu();
    const obrisiSve = h("button", { type: "button", className: "ghost" }, "Obriši sve");
    obrisiSve.onclick = () => { if (confirm("Obrisati cijelu historiju pregleda?")) { spremi(LS_ISTORIJA, "[]"); crtaj(); } };
    return h("section", { className: "block stack" }, h("div", { className: "blockhead" }, h("h3", {}, `Historija pregleda (${z.length})`), obrisiSve), trazi, lista);
  }

  // ---- podtab: analiza (greške, preporuke, AI) s preuzimanjem u Wordu ----
  function analizaPod(): HTMLElement {
    const n = st.nalazi ?? [];
    const fajlovi = st.fajlovi.map((f) => ({ naziv: f.name, vrsta: st.vrste[f.name] ?? ("nepoznato" as Vrsta) }));
    const nedostaje = KOMPLET.filter(([id]) => !fajlovi.some((f) => f.vrsta === id)).map(([, naziv]) => naziv);
    const g = n.filter((x) => x.ozb === "greška"), u = n.filter((x) => x.ozb === "upozorenje"), pr = preporuke(n, st.nalazi ? nedostaje : []);
    const lista = (naslov: string, stavke: readonly Nalaz[], klasa: string): HTMLElement => h("section", { className: "block stack" }, h("h3", {}, `${naslov} (${stavke.length})`),
      stavke.length ? h("ul", { className: "nalazi" }, ...stavke.map((x) => h("li", { className: klasa }, h("span", { className: `bedz ${klasa}` }, x.dok.length > 28 ? `${x.dok.slice(0, 26)}…` : x.dok), h("span", {}, x.poruka)))) : h("p", { className: "note" }, "Nema."));
    const preuzmiWord = h("button", { type: "button", className: "primary" }, "Preuzmi analizu (Word)");
    preuzmiWord.disabled = !st.nalazi && !st.ai;
    preuzmiWord.onclick = () => {
      void analizaBlob({ odjel: ctx.odsjek.odjel, gj: ctx.odsjek.gj, datum: new Date().toLocaleDateString("bs"), fajlovi, nalazi: st.nalazi, ai: st.ai })
        .then((b) => preuzmi(`Analiza provjere ${ctx.odsjek.odjel.replace(/[^\w-]+/g, "_")}.docx`, b)).catch((e: unknown) => ctx.toast(`Word nije napravljen: ${e instanceof Error ? e.message : String(e)}`));
    };
    if (!st.nalazi && !st.ai) return h("section", { className: "block stack" }, h("h3", {}, "Analiza"), h("p", { className: "note" }, "Još nema rezultata. U podtabu „Provjera“ dodaj fajlove i pokreni provjeru; ovdje će se skupiti greške, preporuke i AI analiza."));
    return h("div", { className: "stack" },
      h("section", { className: "block stack pv-vrh" }, h("div", { className: "blockhead" }, h("h3", {}, `Analiza, odjel ${ctx.odsjek.odjel}`), preuzmiWord),
        h("div", { className: "pv-stats" }, h("div", { className: "pv-stat" }, h("b", {}, String(fajlovi.length)), h("span", {}, "fajlova")), h("div", { className: `pv-stat ${g.length ? "greska" : "ok"}` }, h("b", {}, String(g.length)), h("span", {}, "grešaka")), h("div", { className: `pv-stat ${u.length ? "upoz" : "ok"}` }, h("b", {}, String(u.length)), h("span", {}, "upozorenja")))),
      lista("Greške", g, "greska"), lista("Upozorenja", u, "upoz"),
      h("section", { className: "block stack" }, h("h3", {}, `Preporuke (${pr.length})`), pr.length ? h("ol", { className: "nalazi" }, ...pr.map((x) => h("li", {}, x))) : h("p", { className: "note" }, "Nema preporuka.")),
      h("section", { className: "block stack" }, h("h3", {}, "AI analiza"), st.ai ? h("pre", { className: "ai-rezultat" }, st.ai) : h("p", { className: "note" }, "AI provjera nije pokrenuta.")));
  }

  // ---- podtab: provjera ----
  function provjeraPod(): HTMLElement {
    const dodajFajlove = (lista: Iterable<File>): void => {
      const dobri = [...lista].filter((f) => /\.(docx|xlsx|xls|doc)$/i.test(f.name));
      st.fajlovi = [...st.fajlovi.filter((x) => !dobri.some((d) => d.name === x.name)), ...dobri]; st.nalazi = null; crtaj();
      void odredi(dobri);
    };
    const odredi = async (lista: readonly File[]): Promise<void> => {
      for (const f of lista) {
        try { st.vrste[f.name] = prepoznajVrstu(f.name, tekstFajla(f.name, new Uint8Array(await f.arrayBuffer()))); } catch { st.vrste[f.name] = prepoznajVrstu(f.name, ""); }
      }
      crtaj();
    };
    const unos = h("input", { type: "file", multiple: true, accept: ".docx,.xlsx,.doc,.xls" });
    unos.onchange = () => { dodajFajlove(unos.files ?? []); };
    const zona = h("div", { className: "ai-zona" }, h("div", {}, "Prevuci .docx / .xlsx / .doc / .xls ovdje"), unos);
    zona.ondragover = (e) => { e.preventDefault(); zona.classList.add("preko"); };
    zona.ondragleave = () => zona.classList.remove("preko");
    zona.ondrop = (e) => { e.preventDefault(); zona.classList.remove("preko"); dodajFajlove(e.dataTransfer?.files ?? []); };

    const saPodacima = h("input", { type: "checkbox", checked: st.saPodacima });
    saPodacima.onchange = () => { st.saPodacima = saPodacima.checked; };
    const status = h("p", { className: "note" }, st.status);
    const nalaziEl = h("div", { className: "stack" }), aiEl = h("pre", { className: "ai-rezultat" }, st.ai);
    aiEl.hidden = !st.ai;
    // Svaki učitani fajl je kartica, jedna ispod druge; nalazi su odmah ispod fajla na koji se odnose.
    const crtajNalaze = (): void => {
      const n = st.nalazi;
      const kartica = (t: string, v: number, klasa: string, f: typeof st.filter): HTMLElement => {
        const k = h("button", { type: "button", className: `pv-stat ${klasa}${st.filter === f ? " aktivna" : ""}` }, h("b", {}, String(v)), h("span", {}, t));
        k.onclick = () => { st.filter = f; crtajNalaze(); };
        return k;
      };
      const g = n ? n.filter((x) => x.ozb === "greška").length : 0, u = n ? n.length - g : 0;
      const sazetak = n ? [h("div", { className: "pv-stats" }, kartica("svih nalaza", n.length, "", "sve"), kartica("grešaka", g, g ? "greska" : "ok", "greška"), kartica("upozorenja", u, u ? "upoz" : "ok", "upozorenje"))] : [];
      const kartice = st.fajlovi.map((f, i) => {
        const svi = n ? n.filter((x) => x.dok === f.name) : [];
        const lista = svi.filter((x) => st.filter === "sve" || x.ozb === st.filter);
        const gf = svi.filter((x) => x.ozb === "greška").length, uf = svi.length - gf;
        const ukloni = h("button", { type: "button", className: "ghost" }, "Ukloni");
        ukloni.onclick = () => { st.fajlovi = st.fajlovi.filter((_, j) => j !== i); st.nalazi = null; crtaj(); };
        const stanje = !n ? h("span", { className: "bedz" }, "nije provjeren") : svi.length ? h("span", { className: "alati" }, h("span", { className: `bedz ${gf ? "greska" : "ok"}` }, `${gf} grešaka`), h("span", { className: `bedz ${uf ? "upoz" : "ok"}` }, `${uf} upozorenja`)) : h("span", { className: "bedz ok" }, "bez nalaza");
        return h("section", { className: "block stack pv-fajl" },
          h("div", { className: "blockhead" }, h("span", { className: "ai-fajl" }, `${/\.xlsx?$/i.test(f.name) ? "📊" : "📄"} ${f.name}`), h("small", {}, kb(f.size)), h("span", { className: `bedz vrsta${st.vrste[f.name] === "nepoznato" ? " upoz" : ""}` }, nazivVrste(st.vrste[f.name] ?? "nepoznato")), stanje, ukloni),
          ...(lista.length ? [h("ul", { className: "nalazi" }, ...lista.map((x) => h("li", { className: x.ozb === "greška" ? "greska" : "upoz" }, h("span", { className: `bedz ${x.ozb === "greška" ? "greska" : "upoz"}` }, x.ozb), h("span", {}, x.poruka))))]
            : n ? [h("p", { className: "note" }, svi.length ? "Nema nalaza za izabrani filter." : "Računske provjere nisu našle ništa u ovom fajlu.")] : []));
      });
      nalaziEl.replaceChildren(...sazetak, ...(kartice.length ? kartice : [h("p", { className: "note" }, "Još nema fajlova: dodaj ih gore.")]));
    };
    crtajNalaze();

    const procitaj = async (): Promise<{ dok: string; tekst: string }[]> => {
      const r = await Promise.all(st.fajlovi.map(async (f) => ({ dok: f.name, tekst: tekstFajla(f.name, new Uint8Array(await f.arrayBuffer())) })));
      st.tekstovi = r.map((x) => x.tekst);
      return r;
    };
    // Oblik: svaki .docx se poredi s dokumentom koji aplikacija sama pravi (prijava, zapisnik, omjer, taksacija, tekstualni dio).
    const oblik = async (): Promise<Nalaz[]> => {
      const docx = st.fajlovi.filter((f) => /\.docx$/i.test(f.name));
      if (!docx.length) return [];
      const refs = await reference(ctx);
      const out: Nalaz[] = [];
      for (const f of docx) {
        if (LAGANI.includes(st.vrste[f.name] ?? "nepoznato")) continue; // nemaju uzorak oblika; vidi provjeriOdluku
        const up = opisiStrukturu(new Uint8Array(await f.arrayBuffer()));
        const ocjene = refs.map((r) => ({ r, o: ocjenaPodudarnosti(r.struktura, up) })).sort((a, b) => b.o - a.o);
        const najbolja = ocjene[0];
        if (!najbolja || najbolja.o < 0.25) { out.push({ ozb: "upozorenje", dok: f.name, poruka: `[oblik] Dokument nije prepoznat kao nijedan od dokumenata aplikacije (najbolje poklapanje ${Math.round((najbolja?.o ?? 0) * 100)} %), oblik nije provjeren.` }); continue; }
        out.push(...uporediStrukturu(f.name, `${najbolja.r.naziv}, poklapanje oznaka ${Math.round(najbolja.o * 100)} %`, najbolja.r.struktura, up));
      }
      return out;
    };
    const racunske = async (): Promise<Nalaz[]> => {
      const procitano = await procitaj();
      for (const d of procitano) st.vrste[d.dok] ??= prepoznajVrstu(d.dok, d.tekst);
      // Omjer: detaljno poređenje količina s omjerom koji aplikacija računa (u Excelu list „ODJEL“, ako postoji).
      const omjeri = st.saPodacima ? procitano.filter((d) => st.vrste[d.dok] === "omjer").flatMap((d) => {
        const odjelList = /(^|\n)## List: ODJEL\n([\s\S]*?)(?=\n## List: |$)/.exec(d.tekst)?.[2];
        const stavke = stavkeOdjela(ctx);
        return stavke.length ? uporediOmjer(d.dok, odjelList ?? d.tekst, zbirOdjela(ctx, stavke), ctx.odsjek.odjel) : [];
      }) : [];
      const vlake = procitano.filter((d) => st.vrste[d.dok] === "vlake").flatMap((d) => provjeriVlake(d.dok, d.tekst));
      const odVrste = (v: Vrsta): { dok: string; tekst: string }[] => procitano.filter((d) => st.vrste[d.dok] === v);
      const kateg = [...odVrste("kategorizacija").flatMap((d) => provjeriKategorizaciju(d.dok, d.tekst)), ...odVrste("tabelarni").flatMap((d) => provjeriTabelarni(d.dok, d.tekst, odVrste("kategorizacija"))),
        ...odVrste("zapisnik").flatMap((d) => provjeriZapisnikKategorije(d.dok, d.tekst, odVrste("kategorizacija")))];
      const nalazi = [...omjeri, ...vlake, ...kateg, ...procitano.flatMap((d) => (VLASTITE.includes(st.vrste[d.dok] ?? "nepoznato") ? [] : LAGANI.includes(st.vrste[d.dok] ?? "nepoznato") ? provjeriOdluku(d.dok, d.tekst, ctx.odsjek.odjel, ctx.odsjek.gj, nazivVrste(st.vrste[d.dok]!).toLowerCase()) : sveProvjere(d.dok, d.tekst, st.saPodacima ? podaciApp() : null))), ...(await oblik())];
      st.nalazi = nalazi; crtajNalaze();
      return nalazi;
    };
    const dugme = (t: string, klasa: string): HTMLButtonElement => h("button", { type: "button", className: klasa }, t);
    const bRacun = dugme("Računske provjere", "primary"), bAi = dugme("AI provjera", "ghost"), bSve = dugme("Provjeri sve", "ghost"), bStop = dugme("Prekini", "ghost");
    bStop.hidden = true;
    let kontrola: AbortController | null = null;
    bStop.onclick = () => kontrola?.abort();
    const zauzet = (b: boolean): void => { [bRacun, bAi, bSve].forEach((x) => { x.disabled = b; }); bStop.hidden = !b; };
    const prijavi = (t: string): void => { st.status = t; status.textContent = t; };

    const aiProvjera = async (nalazi: Nalaz[] | null): Promise<void> => {
      const g = jeGemini(), kljuc = ls(g ? LS_GKLJUC : LS_KLJUC);
      if (!kljuc) { st.pod = "kljuc"; crtaj(); return ctx.toast("Prvo sačuvaj API ključ."); }
      kontrola = new AbortController();
      const start = Date.now();
      const dijelovi = (await procitaj()).map((d) => `<fajl naziv="${d.dok}" vrsta="${nazivVrste(st.vrste[d.dok] ?? prepoznajVrstu(d.dok, d.tekst))}">\n${d.tekst}\n</fajl>`);
      let korisnik = dijelovi.join("\n\n");
      if (st.saPodacima) korisnik = `${kontrolniPodaci(ctx)}\n\n${korisnik}`;
      if (nalazi?.length) korisnik = `Ugrađene računske provjere su već pronašle (ne ponavljaj, ali ih uzmi u obzir):\n${nalazi.map((x) => `- [${x.ozb}] ${x.dok}: ${x.poruka}`).join("\n")}\n\n${korisnik}`;
      if (korisnik.length > MAX_ZNAKOVA) throw new Error(`Fajlovi su preveliki (${Math.round(korisnik.length / 1000)}k znakova, najviše ${MAX_ZNAKOVA / 1000}k). Provjeri po dio.`);
      const aktivna = pravila.filter((p) => p.a);
      const sistem = aktivna.length ? `${SISTEM}\n\nPravila korisnika:\n${aktivna.map((p, i) => `${i + 1}. ${p.t}`).join("\n")}` : SISTEM;
      prijavi(`Šaljem ${Math.round(korisnik.length / 1000)}k znakova AI provjeri (${aktivna.length} pravila)…`);
      const tekst = (await (g ? pitajGemini : pitajClaude)({ kljuc, model: g ? (/^gemini-2/.test(ls(LS_GMODEL)) ? "" : ls(LS_GMODEL)) || GEMINI_MODELI[0][0] : ls(LS_MODEL) || MODELI[0][0], sistem, korisnik, signal: kontrola.signal })) || "(prazan odgovor)";
      st.ai = tekst; st.aiModel = `${g ? "Gemini" : "Claude"} ${g ? (/^gemini-2/.test(ls(LS_GMODEL)) ? "" : ls(LS_GMODEL)) || GEMINI_MODELI[0][0] : ls(LS_MODEL) || MODELI[0][0]}`; aiEl.textContent = tekst; aiEl.hidden = false;
      prijavi(`AI provjera gotova za ${Math.round((Date.now() - start) / 1000)} s.`);
    };
    const pokreniAkciju = (a: "racun" | "ai" | "sve") => async (): Promise<void> => {
      if (!st.fajlovi.length) return ctx.toast("Dodaj bar jedan .docx, .xlsx, .doc ili .xls fajl.");
      zauzet(true);
      try {
        let nalazi: Nalaz[] | null = st.nalazi;
        if (a !== "ai") { prijavi("Računam…"); nalazi = await racunske(); prijavi(`Računske provjere gotove: ${nalazi.length} nalaza.`); }
        if (a !== "racun") await aiProvjera(nalazi);
        // Svaki pregled se bilježi: koji projekat (iz sadržaja dokumenata), kada i s kakvim rezultatom.
        const n = nalazi ?? [];
        const sada = new Date();
        const zapis: Zapis = {
          vrijeme: sada.toLocaleString("bs"), iso: sada.toISOString(), projekat: prepoznajProjekat(st.tekstovi, { odjel: ctx.odsjek.odjel, gj: ctx.odsjek.gj }),
          nacin: a === "racun" ? "računske" : a === "ai" ? "AI" : "računske + AI", model: a === "racun" ? "" : st.aiModel,
          fajlovi: st.fajlovi.map((f) => ({ naziv: f.name, vrsta: st.vrste[f.name] ?? "nepoznato" })),
          greske: n.filter((x) => x.ozb === "greška").length, upozorenja: n.filter((x) => x.ozb === "upozorenje").length,
          nalazi: n.slice(0, 120), ai: a === "racun" ? "" : st.ai.slice(0, 30_000),
        };
        spremi(LS_ISTORIJA, dodajZapis(ls(LS_ISTORIJA), zapis));
      } catch (e) {
        prijavi(e instanceof DOMException && e.name === "AbortError" ? "Provjera prekinuta." : `Provjera nije uspjela: ${e instanceof Error ? e.message : String(e)}`);
      } finally { zauzet(false); }
    };
    bRacun.onclick = () => void pokreniAkciju("racun")();
    bAi.onclick = () => void pokreniAkciju("ai")();
    bSve.onclick = () => void pokreniAkciju("sve")();
    const aiWord = dugme("Preuzmi Word (Arial 12)", "ghost");
    aiWord.onclick = () => {
      if (!st.ai) return ctx.toast("Nema AI rezultata za preuzimanje.");
      void analizaBlob({ odjel: ctx.odsjek.odjel, gj: ctx.odsjek.gj, datum: new Date().toLocaleDateString("bs"), fajlovi: st.fajlovi.map((f) => ({ naziv: f.name, vrsta: st.vrste[f.name] ?? "nepoznato" })), nalazi: null, ai: st.ai, samoAi: true })
        .then((b) => preuzmi(`AI provjera ${ctx.odsjek.odjel.replace(/[^\w-]+/g, "_")}.docx`, b)).catch((e: unknown) => ctx.toast(`Word nije napravljen: ${e instanceof Error ? e.message : String(e)}`));
    };
    const kopija = dugme("Kopiraj AI rezultat", "ghost");
    kopija.onclick = () => void kopiraj(aiEl.textContent ?? "", kopija);

    return h("div", { className: "stack" },
      h("section", { className: "block stack pv-vrh" }, h("h3", {}, "Provjera fajlova"), zona,
        h("div", { className: "alati" }, bRacun, bAi, bSve, bStop, h("label", { className: "inline" }, saPodacima, ` uporedi s podacima odjela ${ctx.odsjek.odjel} iz aplikacije`)), status),
      h("section", { className: "block stack" }, h("h3", {}, `Komplet dokumentacije, odjel ${ctx.odsjek.odjel}`),
        h("div", { className: "pv-komplet" }, ...KOMPLET.map(([id, naziv]) => {
          const fajlovi = st.fajlovi.filter((f) => st.vrste[f.name] === id);
          return h("div", { className: `pv-dokstavka ${fajlovi.length ? "ima" : ""}` }, h("b", {}, `${fajlovi.length ? "✓" : "○"} ${naziv}`),
            h("small", {}, fajlovi.length ? fajlovi.map((f) => f.name).join(", ") : LAGANI.includes(id) ? "nije dodan (skoro bez provjere)" : "nije dodan"));
        }))),
      h("h3", {}, "Nalazi po fajlovima"), nalaziEl,
      h("section", { className: "block stack" }, h("div", { className: "blockhead" }, h("h3", {}, "AI provjera"), h("div", { className: "alati" }, aiWord, kopija)), aiEl));
  }

  crtaj();
  return korijen;
}
