import { sistemi, sistemUzorak, zadano, type Sistem } from "../print/tekstDok";
import type { Ctx } from "./context";
import { jeAdmin, odjaviAdmina, prijaviAdmina } from "../admin";
import { preuzmi } from "../download";
import { h } from "./dom";
import { ucitaj } from "./tekstView";

// Isti ključevi kao u tabu Tekstualni dio: što se upiše ovdje ulazi u tekst svakog odjela te gazdinske klase.
const kljuc = (gk: number): string => `t_g_gk_${gk}`;
const kljucSistema = (gk: number): string => `t_g_gksis_${gk}`;

// Pamti se između ponovnih crtanja prikaza (svaka izmjena sistema crta prikaz iznova).
const POD = [["gk", "Gazdinske klase"], ["sis", "Sistemi gazdovanja"], ["adm", "Admin"]] as const;
const stanje = { pod: "gk" as (typeof POD)[number][0], sistem: 0, trazi: "", samoBez: false };

export function postavkeView(ctx: Ctx): HTMLElement {
  const gkovi = [...new Set(ctx.data.odsjeci.map((o) => o.gk))].sort((a, b) => a - b);
  const broj = (gk: number): number => ctx.data.odsjeci.filter((o) => o.gk === gk).length;
  const opisi = (): Readonly<Record<string, string>> => ctx.store.obrazac("_");
  const sviSistemi = (): Sistem[] => sistemi(opisi());
  const spremiSisteme = (lista: readonly Sistem[]): void => {
    const patch: Record<string, string> = { t_g_sistemi: lista.map((x) => x.naziv.replace(/\|/g, "/")).join("|") };
    for (let i = 0; i < Math.max(lista.length, sviSistemi().length); i++) { patch[`t_g_sis${i}_teh`] = lista[i]?.teh ?? ""; patch[`t_g_sis${i}_pri`] = lista[i]?.pri ?? ""; }
    ctx.store.setObrazac("_", patch);
    ctx.rerender();
  };
  const zadaniOpisi = { v: {} as Readonly<Record<string, string>> };

  // ---- podtab: gazdinske klase ----
  const gkPodtab = (): HTMLElement => {
    const redovi = h("div", { className: "gk-redovi" });
    const traka = h("p", { className: "note" });
    const imaOpis = (g: number): boolean => ((opisi()[kljuc(g)] ?? "") || (zadaniOpisi.v[kljuc(g)] ?? "")).trim() !== "";
    const crtaj = (): void => {
      traka.textContent = `Opis je unesen za ${gkovi.filter(imaOpis).length} od ${gkovi.length} gazdinskih klasa.`;
      const prikaz = gkovi.filter((g) => String(g).includes(stanje.trazi.trim()) && !(stanje.samoBez && imaOpis(g)));
      redovi.replaceChildren(...(prikaz.length ? prikaz.map((gk) => {
        const spremljeno = opisi()[kljuc(gk)] ?? "", def = zadaniOpisi.v[kljuc(gk)] ?? "";
        const unos = h("textarea", { rows: 3, maxLength: 1500, value: spremljeno || def, placeholder: "Npr. sekundarne šume bukve u pojasu šuma bukve i jele na …", ariaLabel: `Opis GK ${gk}` });
        unos.onchange = () => { const v = unos.value.trim(); ctx.store.setObrazac("_", { [kljuc(gk)]: v === def ? "" : v }); crtaj(); };
        const sis = h("select", { ariaLabel: `Sistem gazdovanja za GK ${gk}` }, h("option", { value: "" }, "– nije odabran –"), ...sviSistemi().map((x) => h("option", { value: x.naziv }, x.naziv)));
        sis.value = opisi()[kljucSistema(gk)] ?? "";
        sis.onchange = () => ctx.store.setObrazac("_", { [kljucSistema(gk)]: sis.value });
        return h("div", { className: "gk-red" },
          h("div", { className: "gk-oznaka" }, h("b", {}, `GK ${gk}`), h("small", {}, `${broj(gk)} odsjeka`), h("label", {}, "Sistem", sis)),
          unos);
      }) : [h("p", { className: "note" }, "Nema klasa za ovaj filter.")]));
    };
    const trazi = h("input", { type: "search", placeholder: "Traži GK (npr. 41)", value: stanje.trazi, ariaLabel: "Traži gazdinsku klasu" });
    trazi.oninput = () => { stanje.trazi = trazi.value; crtaj(); };
    const samoBez = h("input", { type: "checkbox", checked: stanje.samoBez });
    samoBez.onchange = () => { stanje.samoBez = samoBez.checked; crtaj(); };
    crtaj();
    // Opisi koji već postoje u uzorku tekstualnog dijela nude se kao početna vrijednost.
    ucitaj().then((s) => {
      if (!sviSistemi().length) { spremiSisteme([sistemUzorak(s)]); ctx.store.setObrazac("_", { [kljucSistema(1116)]: sistemUzorak(s).naziv }); return; }
      zadaniOpisi.v = Object.fromEntries(Object.entries(zadano(s, "5/2", "", gkovi)).filter(([k, v]) => k.startsWith("t_g_gk_") && !v.startsWith("[")));
      crtaj();
    }).catch(() => { /* bez uzorka se opisi samo upisuju ručno */ });
    return h("section", { className: "block" },
      h("p", { className: "note" }, "Opis upiši jednom za svaku gazdinsku klasu (dio rečenice poslije „tj.“) i odaberi sistem gazdovanja. Tekstualni dio ih ispisuje sam, prema klasi odsjeka."),
      traka, h("div", { className: "alati" }, trazi, h("label", { className: "inline" }, samoBez, " samo klase bez opisa")), redovi);
  };

  // ---- podtab: sistemi gazdovanja (lista lijevo, uređivač desno) ----
  const sistemiPodtab = (): HTMLElement => {
    const lista = sviSistemi();
    stanje.sistem = Math.max(0, Math.min(stanje.sistem, lista.length - 1));
    const dodaj = h("button", { type: "button", className: "primary" }, "+ Novi sistem");
    dodaj.onclick = () => { stanje.sistem = lista.length; spremiSisteme([...lista, { naziv: `Sistem ${lista.length + 1}`, teh: "", pri: "" }]); };
    const stavke = lista.map((x, i) => {
      const b = h("button", { type: "button", role: "option", className: "ms-stavka" }, x.naziv || "(bez naziva)", h("small", {}, x.teh.trim() || x.pri.trim() ? "opis unesen" : "prazno"));
      b.setAttribute("aria-selected", String(i === stanje.sistem));
      b.onclick = () => { stanje.sistem = i; ctx.rerender(); };
      return b;
    });
    const sis = lista[stanje.sistem];
    let uredjivac: HTMLElement = h("p", { className: "note" }, "Nema sistema. Dodaj prvi dugmetom „Novi sistem“.");
    if (sis) {
      const i = stanje.sistem;
      const sa = (p: Partial<Sistem>): void => spremiSisteme(lista.map((x, j) => (j === i ? { ...x, ...p } : x)));
      const naziv = h("input", { type: "text", maxLength: 60, value: sis.naziv });
      naziv.onchange = () => { if (naziv.value.trim()) sa({ naziv: naziv.value.trim() }); else naziv.value = sis.naziv; };
      const teh = h("textarea", { rows: 9, maxLength: 3000, value: sis.teh }), pri = h("textarea", { rows: 20, maxLength: 3900, value: sis.pri });
      teh.onchange = () => sa({ teh: teh.value.trim() });
      pri.onchange = () => sa({ pri: pri.value.trim() });
      const paragrafa = sis.pri.split(/\n\s*\n/).filter((d) => d.trim() !== "").length;
      const klase = gkovi.filter((g) => opisi()[kljucSistema(g)] === sis.naziv);
      const ukloni = h("button", { type: "button", className: "ghost" }, "Ukloni sistem");
      ukloni.onclick = () => { if (confirm(`Ukloniti sistem „${sis.naziv}“?`)) { stanje.sistem = Math.max(0, i - 1); spremiSisteme(lista.filter((_, j) => j !== i)); } };
      uredjivac = h("div", { className: "stack" },
        h("div", { className: "blockhead" }, h("h3", {}, "Uređivanje sistema"), ukloni),
        h("label", {}, "Naziv sistema ", naziv),
        h("label", { className: "siroko" }, h("span", {}, "Sistem i tehnika gazdovanja ", h("small", {}, `${sis.teh.length}/3000 znakova`)), teh),
        h("label", { className: "siroko" }, h("span", {}, "Princip provedene doznake ", h("small", {}, `${paragrafa} paragrafa (razdvoji ih praznim redom; uzorak ima 6, višak se spaja u zadnji)`)), pri),
        h("p", { className: "note" }, klase.length ? `Koristi se za gazdinske klase: ${klase.join(", ")}.` : "Nijedna gazdinska klasa još ne koristi ovaj sistem (veže se u podtabu Gazdinske klase)."));
    }
    return h("section", { className: "block" },
      h("p", { className: "note" }, "Tekstovi sistema se ispisuju u Tekstualnom dijelu: „Sistem gospodarenja“, „Sistem i tehnika gazdovanja“ i „Princip provedene doznake“."),
      h("div", { className: "ms" }, h("div", { className: "ms-lista", role: "listbox" }, ...stavke, dodaj), uredjivac));
  };

  // ---- podtab: admin (otključava tab Provjera projekata) ----
  const adminPodtab = (): HTMLElement => {
    if (jeAdmin()) {
      const odjava = h("button", { type: "button", className: "ghost" }, "Odjavi admina");
      odjava.onclick = () => { odjaviAdmina(); location.reload(); };
      return h("section", { className: "block" }, h("p", { className: "note" }, "Prijavljen si kao admin: tab „Provjera projekata“ je uključen."), odjava);
    }
    const sifra = h("input", { type: "password", autocomplete: "off", ariaLabel: "Šifra admina" });
    const prijava = h("button", { type: "button", className: "primary" }, "Prijavi");
    const poruka = h("p", { className: "note" });
    const udji = async (): Promise<void> => { if (await prijaviAdmina(sifra.value)) location.reload(); else { poruka.textContent = "Pogrešna šifra."; sifra.value = ""; } };
    prijava.onclick = () => void udji();
    sifra.onkeydown = (e) => { if (e.key === "Enter") void udji(); };
    return h("section", { className: "block" }, h("label", {}, "Šifra admina", sifra), h("p", { className: "note" }, "Hint: reversenamejmb"), prijava, poruka);
  };

  const pod = h("nav", { className: "pod" }), sadrzaj = h("div", {});
  const crtajPod = (): void => {
    pod.replaceChildren(...POD.map(([id, naziv]) => {
      const b = h("button", { type: "button", role: "tab" }, naziv);
      b.setAttribute("aria-selected", String(id === stanje.pod));
      b.onclick = () => { stanje.pod = id; crtajPod(); };
      return b;
    }));
    sadrzaj.replaceChildren(stanje.pod === "gk" ? gkPodtab() : stanje.pod === "sis" ? sistemiPodtab() : adminPodtab());
  };
  crtajPod();
  const objavi = h("button", { type: "button", className: "primary" }, "Preuzmi postavke.json");
  objavi.onclick = () => preuzmi("postavke.json", new Blob([JSON.stringify(ctx.store.postavke(), null, 1)], { type: "application/json" }));
  return h("div", { className: "stack" },
    h("div", { className: "blockhead" }, h("p", { className: "note" }, "Postavke se pamte u ovom pregledniku, vrijede za sve odjele i uključene su u sigurnosnu kopiju."), objavi),
    h("p", { className: "note" }, "Kad završiš unos: preuzmi postavke.json i ubaci ga u repo kao data/postavke.json. Nakon objave ga svi učitavaju automatski; izmjene u pojedinom pregledniku imaju prednost."),
    pod, sadrzaj);
}
