import { preuzmi } from "./download";
import { pokreniPwa } from "./pwa/instalacija";
import { citajElaborat, spremiElaborat } from "./elaboratDb";
import { createStore, type Store } from "./store";
import { cijeneSortimenata } from "./calc/cjenovnikFajl";
import { cjenovnikZa, objavljeniCjenovnik, rasponGodina, ucitajObjavljene } from "./cjenovnikDb";
import { defaultState, odsjekId, type Cjenovnik, type Elaborat, type Obrazac, type Odsjek } from "./types";
import { citajStanje, imeKopije, nakonIzmjene, nakonKopije, odgodi, ROK_DANA, spremiStanje, trebaKopija, type StanjeKopije } from "./kopija";
import { parseBroj } from "./parse";
import { parseBackup, parseElaborat, parseObrasci } from "./validate";
import { jeAdmin } from "./admin";
import { cijeneView } from "./ui/cijeneView";
import type { Ctx } from "./ui/context";
import { fmt, h } from "./ui/dom";
import { omjerView } from "./ui/omjerView";
import { provjeraView } from "./ui/provjeraView";
import { gkView } from "./ui/gkView";
import { kategorizacijaView } from "./ui/kategorizacijaView";
import { spremnost } from "./ui/spremnost";
import { postavkeView } from "./ui/postavkeView";
import { prijavaView } from "./ui/prijavaView";
import { recapView } from "./ui/recapView";
import { taksacijaView } from "./ui/taksacijaView";
import { tekstView } from "./ui/tekstView";
import { vlakeView } from "./ui/vlakeView";
import { zapisnikView } from "./ui/zapisnikView";

import { VERZIJA } from "./version";

type Prikaz = (ctx: Ctx) => HTMLElement;
// Redoslijed prati izradu projekta: podaci, pa dokumenti, pa šifarnici.
const GRUPE_TABOVA: readonly (readonly [string, readonly (readonly [string, Prikaz])[]])[] = [
  ["Podaci", [["Pregled odjela", recapView], ["Taksacioni podaci", taksacijaView], ["Omjer sortimenata", omjerView], ["Vlake", vlakeView], ["Kategorizacija", kategorizacijaView]]],
  ["Dokumenti", [["Prijava sječe", prijavaView], ["Zapisnik", zapisnikView], ["Tekstualni dio", tekstView]]],
  ["Šifarnici", [["Gazdinske klase", gkView], ["Cjenovnik", cijeneView], ["Postavke", postavkeView]]],
  ...(jeAdmin() ? [["Admin", [["Provjera projekata", provjeraView]]] as const] : []),
];
const TABS = GRUPE_TABOVA.flatMap(([, t]) => t);
const SEL = "izvedbeni.izbor";
const $ = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;

let toastTimer: ReturnType<typeof setTimeout>;
const toast = (msg: string): void => {
  const el = $("toast");
  el.textContent = msg;
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.hidden = true; }, 5000);
};

const lastSelection = (): string => { try { return localStorage.getItem(SEL) ?? ""; } catch { return ""; } };
const TAB = "izvedbeni.tab";
const lastTab = (): string => { try { return localStorage.getItem(TAB) ?? ""; } catch { return ""; } };
const remember = (id: string): void => { try { localStorage.setItem(SEL, id); } catch { /* izbor se samo ne pamti */ } };

function app(data: Elaborat, store: Store): void {
  const byId = new Map(data.odsjeci.map((o) => [odsjekId(o), o]));
  let current: Odsjek = byId.get(lastSelection()) ?? data.odsjeci.find((o) => o.gjBr === 10 && o.odjel === "80") ?? data.odsjeci[0]!;
  // Pamti se naziv kartice, ne redni broj: nova kartica ne smije pomjeriti izbor.
  let tab = Math.max(TABS.findIndex(([n]) => n === lastTab()), TABS.findIndex(([n]) => n === "Taksacioni podaci") * Number(!TABS.some(([n]) => n === lastTab())));

  const gjSel = $<HTMLSelectElement>("gj"), odjelSel = $<HTMLSelectElement>("odjel"), odsjekSel = $<HTMLSelectElement>("odsjek");
  const povrsina = $<HTMLInputElement>("povrsina"), godine = $<HTMLSelectElement>("godine"), prirast = $<HTMLInputElement>("prirast");
  godine.append(...Array.from({ length: 21 }, (_, i) => h("option", { value: String(i) }, String(i))));
  gjSel.append(...[...new Map(data.odsjeci.map((o) => [o.gjBr, o.gj]))].sort((a, b) => a[0] - b[0])
    .map(([br, naziv]) => h("option", { value: String(br) }, `${br} ${naziv}`)));

  const uGj = (gj: number): Odsjek[] => data.odsjeci.filter((o) => o.gjBr === gj)
    .sort((a, b) => a.odjel.localeCompare(b.odjel, "bs", { numeric: true }) || a.odsjek - b.odsjek);

  const napraviCtx = (): Ctx => ({ data, store, odsjek: current, toast, rerender: render, idi });
  const renderView = (): void => {
    const ctx = napraviCtx();
    try {
      $("view").replaceChildren(TABS[tab]![1](ctx));
    } catch (e) {
      $("view").replaceChildren(h("p", { className: "note" }, `Prikaz nije uspio: ${e instanceof Error ? e.message : String(e)}`));
    }
  };
  const render = (): void => {
    const lista = uGj(current.gjBr), s = store.get(odsjekId(current));
    gjSel.value = String(current.gjBr);
    odjelSel.replaceChildren(...[...new Set(lista.map((o) => o.odjel))].map((v) => h("option", { value: v }, v)));
    odjelSel.value = current.odjel;
    odsjekSel.replaceChildren(...lista.filter((o) => o.odjel === current.odjel)
      .map((o) => h("option", { value: odsjekId(o) }, `${o.odsjek} (${fmt(o.povrsina, 1)} ha)`)));
    odsjekSel.value = odsjekId(current);
    povrsina.value = fmt(s.povrsina ?? current.povrsina);
    godine.value = String(s.godine);
    prirast.checked = s.prirastZaSve;
    $("gk").replaceChildren(...[`GK ${current.gk}`, `sklop ${current.sklop ?? "–"} %`, `površina u elaboratu ${fmt(current.povrsina, 1)} ha`].map((t) => h("span", { className: "cip" }, t)));
    remember(odsjekId(current));
    renderView();
    oznaciSpremno();
  };
  const select = (o: Odsjek | undefined): void => { if (o) { current = o; render(); } };
  const update = (patch: Partial<ReturnType<typeof defaultState>>): void => {
    store.set(odsjekId(current), { ...store.get(odsjekId(current)), ...patch });
    render();
  };

  gjSel.onchange = () => select(uGj(Number(gjSel.value))[0]);
  odjelSel.onchange = () => select(uGj(current.gjBr).find((o) => o.odjel === odjelSel.value));
  odsjekSel.onchange = () => select(byId.get(odsjekSel.value));
  godine.onchange = () => update({ godine: Number(godine.value) });
  prirast.onchange = () => update({ prirastZaSve: prirast.checked });
  povrsina.onchange = () => {
    const v = parseBroj(povrsina.value);
    if (v === null) return toast("Površina mora biti broj.");
    update({ povrsina: v === 0 || Math.abs(v - current.povrsina) < 0.001 ? null : v });
  };

  const otvori = (i: number): void => {
    tab = i;
    try { localStorage.setItem(TAB, TABS[i]![0]); } catch { /* tab se samo ne pamti */ }
    buttons.forEach((x, j) => x.setAttribute("aria-selected", String(j === i)));
    buttons[i]?.scrollIntoView({ block: "nearest", inline: "nearest" });
    renderView();
    scrollTo({ top: 0 });
  };
  function idi(naziv: string): void { const i = TABS.findIndex(([n]) => n === naziv); if (i >= 0) otvori(i); }
  const buttons = TABS.map(([naziv], i) => {
    const b = h("button", { type: "button", role: "tab" }, h("span", {}, naziv), h("span", { className: "znak" }));
    b.onclick = () => otvori(i);
    b.setAttribute("aria-selected", String(i === tab));
    return b;
  });
  $("tabs").append(...GRUPE_TABOVA.map(([grupa, t]) => h("div", { className: "nav-grupa" }, h("small", {}, grupa), ...t.map(([n]) => buttons[TABS.findIndex(([x]) => x === n)]!))));

  // Kvačica uz karticu kad je njen dio za ovaj odjel unesen.
  let zakazano = 0;
  function oznaciSpremno(): void {
    cancelAnimationFrame(zakazano);
    zakazano = requestAnimationFrame(() => {
      for (const d of spremnost(napraviCtx())) {
        const z = buttons[TABS.findIndex(([n]) => n === d.tab)]?.querySelector(".znak");
        if (z) { z.textContent = d.gotovo ? "✓" : ""; (z as HTMLElement).title = d.gotovo ? "uneseno" : ""; }
      }
    });
  }
  const traka = $("podsjetnik");
  let stanjeKopije = citajStanje();
  const zapisi = (s: StanjeKopije): void => { stanjeKopije = s; spremiStanje(s); podsjeti(); };
  function podsjeti(): void {
    traka.hidden = !trebaKopija(stanjeKopije, Date.now());
    if (traka.hidden) return;
    const datum = stanjeKopije.zadnja ? `Zadnja kopija unosa: ${new Date(stanjeKopije.zadnja).toLocaleDateString("bs-BA")}.` : "Kopija unosa još nije napravljena.";
    const snimi = h("button", { type: "button", className: "primary" }, "Preuzmi kopiju"), kasnije = h("button", { type: "button", className: "ghost" }, `Podsjeti za ${ROK_DANA} dana`);
    snimi.onclick = preuzmiKopiju;
    kasnije.onclick = () => zapisi(odgodi(stanjeKopije, Date.now()));
    traka.replaceChildren(h("span", {}, `${datum} Unos postoji samo u ovom pregledniku.`), snimi, kasnije);
  }
  function preuzmiKopiju(): void {
    const sad = Date.now();
    preuzmi(imeKopije(sad), new Blob([store.backup()], { type: "application/json" }));
    zapisi(nakonKopije(sad));
  }
  store.naIzmjenu(() => { oznaciSpremno(); if (!stanjeKopije.izmjenaOd) zapisi(nakonIzmjene(stanjeKopije, Date.now())); });
  // Unos nastao prije ovog podsjetnika: rok teče od najstarije izmjene.
  if (!stanjeKopije.zadnja && !stanjeKopije.izmjenaOd) {
    const izmjene = data.odsjeci.map((o) => store.get(odsjekId(o)).updatedAt).filter((x) => x > 0);
    if (izmjene.length) { stanjeKopije = nakonIzmjene(stanjeKopije, Math.min(...izmjene)); spremiStanje(stanjeKopije); }
  }
  podsjeti();

  const ocisti = $<HTMLButtonElement>("ocisti");
  ocisti.onclick = () => {
    if (ocisti.dataset.potvrda !== current.gj + odsjekId(current)) {
      ocisti.dataset.potvrda = current.gj + odsjekId(current);
      ocisti.textContent = "Klikni još jednom za brisanje";
      setTimeout(() => { delete ocisti.dataset.potvrda; ocisti.textContent = "Obriši unos odsjeka"; }, 4000);
      return;
    }
    delete ocisti.dataset.potvrda;
    ocisti.textContent = "Obriši unos odsjeka";
    store.set(odsjekId(current), defaultState());
    render();
  };

  const kopija = $<HTMLButtonElement>("kopija");
  kopija.onclick = preuzmiKopiju;
  const fajl = $<HTMLInputElement>("fajl");
  fajl.onchange = async () => {
    const f = fajl.files?.[0];
    if (!f) return;
    try {
      if (f.size > 20_000_000) throw new Error("Fajl je prevelik.");
      const k = parseBackup(await f.text());
      const noviji = Object.entries(k.projekti).filter(([id, s]) => store.get(id).updatedAt > s.updatedAt).length;
      if (noviji && !confirm(`Odsjeka s novijim unosom nego u kopiji: ${noviji}. Zamijeniti ih starijim podacima iz kopije?`)) return;
      store.restore(k);
      toast(`Učitano odsjeka: ${Object.keys(k.projekti).length}.`);
      render();
    } catch (e) {
      toast(`Kopija nije učitana: ${e instanceof Error ? e.message : "neispravan fajl"}`);
    } finally {
      fajl.value = "";
    }
  };

  $("uvod").hidden = true;
  $("app").hidden = false;
  render();
}

// Objavljeni cjenovnik je noviji od cijena upisanih u elaborat; sortiment kojeg u njemu nema zadržava staru cijenu.
const cijeneZa = (osnovne: Cjenovnik) => (godina: string): Cjenovnik => {
  // Vlastiti fajl iste godine ne mijenja cijene sam (prvo se pokažu razlike), pa objavljeni ima prednost.
  const f = objavljeniCjenovnik(godina) ?? cjenovnikZa(godina) ?? objavljeniCjenovnik(rasponGodina().zadnja);
  return f ? { ...osnovne, ...cijeneSortimenata(f) } : osnovne;
};
const pokreni = (text: string): void => {
  const data = parseElaborat(text);
  app(data, createStore(data.cjenovnik, (m) => { $("status").textContent = m; }, zajednickePostavke, { raspon: rasponGodina, osnovne: cijeneZa(data.cjenovnik) }));
};
const poruka = (e: unknown): string => (e instanceof Error ? e.message : "nepoznata greška");

function uvod(): void {
  const izbor = $<HTMLInputElement>("elaborat");
  $("zamijeni").onclick = () => izbor.click();
  izbor.onchange = async () => {
    const f = izbor.files?.[0];
    if (!f) return;
    try {
      if (f.size > 10_000_000) throw new Error("Fajl je prevelik.");
      const text = await f.text();
      parseElaborat(text);
      await spremiElaborat(text);
      location.reload();
    } catch (e) {
      toast(`Elaborat nije učitan: ${poruka(e)}`);
      izbor.value = "";
    }
  };
}

// Zajedničke postavke (data/postavke.json) objavljene uz aplikaciju; svi ih vide kad otvore link.
let zajednickePostavke: Obrazac = {};
async function objavljenePostavke(): Promise<void> {
  try {
    const r = await fetch("postavke.json", { cache: "no-cache" });
    if (r.ok && (r.headers.get("content-type") ?? "").includes("json")) zajednickePostavke = parseObrasci({ _: await r.json() })["_"] ?? {};
  } catch { /* bez objavljenih postavki aplikacija radi s lokalnim */ }
}

// Elaborat objavljen uz aplikaciju; ako ga nema ili je neispravan, ide se na ručno učitani.
async function objavljeniElaborat(): Promise<string | null> {
  try {
    const r = await fetch("elaborat.json", { cache: "no-cache" });
    if (!r.ok || !(r.headers.get("content-type") ?? "").includes("json")) return null;
    const text = await r.text();
    parseElaborat(text);
    return text;
  } catch {
    return null;
  }
}

async function start(): Promise<void> {
  uvod();
  await Promise.all([objavljenePostavke(), ucitajObjavljene()]);
  const objavljen = await objavljeniElaborat();
  if (objavljen) return pokreni(objavljen);
  try {
    const text = await citajElaborat();
    if (text) return pokreni(text);
  } catch (e) {
    toast(`Spremljeni elaborat se ne može pročitati: ${poruka(e)}`);
  }
  $("uvod").hidden = false;
  $("status").textContent = "";
}
pokreniPwa($("pwa"), toast);
$("verzija").textContent = `v${VERZIJA}`;
void start();
