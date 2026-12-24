import { IZNOS_DODATAK_M, nazivKategorije, SKALE, type Ocjena, type Skala, type Stavka } from "../calc/kategorizacija";
import { izracunajTroskove, type UsloviZone } from "../calc/troskovi";
import { usluge } from "../calc/cjenovnikFajl";
import { brojZona, distancaVlaka, izPodataka, MAX_ZONA, nazivZone, poljeZone, zone, type Zona } from "../calc/zone";
import { cjenovnikZa } from "../cjenovnikDb";
import { parseBroj } from "../parse";
import { kategorizacijaDokument } from "../print/kategorizacijaDok";
import { godinaOdjela, type Ctx } from "./context";
import { dokumentAkcije, imeFajla, poljaObrasca } from "./dokument";
import { fmt, h } from "./dom";
import { odjelUpozorenja, stavkeOdjela, zbirOdjela } from "./odjel";

const prikaz = { zona: 1, odjel: "" };
const fmtKratko = (x: number): string => fmt(x).replace(/,00$/, "").replace(/(,\d)0$/, "$1");

export function kategorizacijaView(ctx: Ctx): HTMLElement {
  const p = poljaObrasca(ctx), stavkeO = stavkeOdjela(ctx), zbirO = zbirOdjela(ctx, stavkeO);
  const racunsko = izPodataka(stavkeO, zbirO.doznaka, zbirO.unos);
  const kljuc = `${ctx.odsjek.gjBr}/${ctx.odsjek.odjel}`;
  if (prikaz.odjel !== kljuc) { prikaz.odjel = kljuc; prikaz.zona = 1; }
  const sve = (): Zona[] => zone(p.polja(), racunsko);
  const napravi = () => kategorizacijaDokument(ctx.odsjek.odjel, ctx.odsjek.gj,
    sve().filter((z) => !z.unos.zicara).map((z) => ({ zona: sve().length > 1 ? nazivZone(z) : z.ime, animal: z.unos.animal, sjeca: z.sjeca, izvoz: z.izvoz, iznos: z.iznos })));
  const dok = dokumentAkcije(ctx, napravi, imeFajla("Tabelarni prikaz elemenata", ctx));
  const tijelo = h("div", { className: "stack" });

  // Crtanje se odgađa da preglednik prvo prebaci fokus (Tab), pa se fokus vrati na isto polje u novom prikazu.
  const osvjezi = (): void => {
    setTimeout(() => {
      const id = document.activeElement?.id ?? "";
      crtaj(); dok.osvjezi();
      const el = id ? document.getElementById(id) : null;
      if (el) { el.focus({ preventScroll: true }); if (el instanceof HTMLInputElement && el.type === "text") el.select(); }
    }, 0);
  };
  const postavi = (br: number, ime: string, v: string): void => { p.postavi(poljeZone(br, ime), v); osvjezi(); };

  // ---- jedan element: unos vrijednosti ili izbor razreda ----
  function redElementa(z: Zona, s: Stavka, dio: string): HTMLElement {
    const vlastita = p.polja()[poljeZone(z.br, `v_${s.mjera}`)] ?? "";
    const razred = (): HTMLElement => {
      const skala = SKALE[s.skala!] as Skala, vlastiti = p.polja()[poljeZone(z.br, `r_${s.mjera}`)] ?? "";
      const bira = h("select", { id: `kz-r-${dio}-${s.mjera}`, ariaLabel: `${s.naziv}, razred` },
        h("option", { value: "" }, vlastiti === "" && s.razred ? `kao izvoz: ${s.razred}` : "izaberi"), ...skala.map((r, i) => h("option", { value: String(i) }, r.opis)));
      bira.value = vlastiti;
      bira.onchange = () => postavi(z.br, `r_${s.mjera}`, bira.value);
      return bira;
    };
    const poIzboru = s.skala !== null && (SKALE[s.skala] as Skala).every((r) => r.do === undefined);
    let unos: Node | string;
    if (poIzboru) unos = razred();
    else if (s.mjera === "distanca" && dio === "iznos") unos = s.vrijednost === null ? "–" : `${fmtKratko(s.vrijednost)} (izvoz + ${IZNOS_DODATAK_M})`;
    else {
      const polje = h("input", { type: "text", id: `kz-v-${dio}-${s.mjera}`, inputMode: "decimal", autocomplete: "off", value: vlastita, ariaLabel: s.naziv,
        placeholder: vlastita === "" && s.vrijednost !== null ? fmtKratko(s.vrijednost) : "" });
      polje.onchange = () => {
        const t = polje.value.replace(/[%\s]|m$/g, "");
        if (t !== "" && parseBroj(t) === null) { polje.classList.add("bad"); return ctx.toast(`"${polje.value}" nije broj (${s.naziv}).`); }
        postavi(z.br, `v_${s.mjera}`, t);
      };
      unos = polje;
    }
    const vlake = s.mjera === "distanca" && dio === "izvoz" && !z.unos.zicara ? distancaVlaka(p.polja(), z.br) : null;
    const izvor = vlastita === "" ? (vlake !== null ? " iz spiska vlaka" : racunsko[s.mjera] !== undefined ? " iz doznake i omjera" : "")
      : vlake !== null && vlake !== s.vrijednost ? ` upisano; prosjek vlaka je ${vlake} m` : "";
    return h("tr", { className: s.bodovi === null ? "fali" : "" }, h("th", { scope: "row" }, s.naziv, izvor !== "" && h("small", {}, izvor)),
      ...(poIzboru ? [h("td", { colSpan: 2, className: "tekst" }, unos)] : [h("td", {}, unos), h("td", { className: "tekst" }, s.rucno ? razred() : s.razred)]), h("td", { className: "bod" }, s.bodovi === null ? "–" : fmtKratko(s.bodovi)));
  }

  const kartica = (z: Zona, naslov: string, o: Ocjena, dio: string, ...dodatno: (HTMLElement | false)[]): HTMLElement => h("section", { className: "block kat" },
    h("div", { className: "blockhead" }, h("h3", {}, naslov),
      h("span", { className: o.kategorija === null ? "kat-znak prazan" : "kat-znak" }, h("b", {}, nazivKategorije(o.kategorija)), h("small", {}, `${fmtKratko(o.ukupno)} bodova`))),
    h("div", { className: "scroll" }, h("table", { className: "unos" },
      h("thead", {}, h("tr", {}, ...["Element", "Vrijednost", "Razred", "Bodovi"].map((t) => h("th", { scope: "col" }, t)))),
      h("tbody", {}, ...o.stavke.map((s) => redElementa(z, s, dio)),
        o.dodatak > 0 && h("tr", {}, h("th", { scope: "row" }, "Vuča animalom"), h("td"), h("td"), h("td", { className: "bod" }, `+${o.dodatak}`)),
        h("tr", { className: "total" }, h("th", { scope: "row" }, "Ukupno"), h("td"), h("td"), h("td", { className: "bod" }, fmtKratko(o.ukupno)))))),
    ...dodatno, o.nedostaje.length > 0 && h("p", { className: "note" }, `Kategorija se određuje kad upišeš: ${o.nedostaje.map((x) => x.replace(/ \(.*?\)$/, "").toLowerCase()).join(", ")}.`));

  const kvacica = (z: Zona, ime: string, naslov: string, ukljuceno: boolean): HTMLElement => {
    const c = h("input", { type: "checkbox", id: `kz-c-${ime}`, checked: ukljuceno });
    c.onchange = () => postavi(z.br, ime, c.checked ? "1" : "");
    return h("label", { className: "inline" }, c, naslov);
  };

  // ---- upis u zapisnik (tačke 5 i 6) ----
  const uZapisnik = (): void => {
    const z = sve(), masina = p.polja().kz_mas !== "0" && z.length * 2 <= MAX_ZONA;
    const bez = z.filter((x) => x.sjeca.kategorija === null || x.izvoz.kategorija === null || (!x.unos.zicara && x.iznos.kategorija === null));
    if (bez.length) return ctx.toast(`Kategorija nije određena za: ${bez.map(nazivZone).join(", ")}.`);
    const redovi = z.flatMap((x) => {
      const pre = z.length > 1 ? `${nazivZone(x)}: ` : "", m = (o: Ocjena): string => `${fmtKratko(o.stavke.find((s) => s.mjera === "distanca")!.vrijednost ?? 0)}m`;
      const kat = (o: Ocjena): string => nazivKategorije(o.kategorija, false), prostorno = x.unos.zicara ? x.izvoz : x.iznos;
      const red = (sjeca: string, obla: string, pr: string) => ({ uf: [pre + sjeca, kat(x.sjeca)], uo: [pre + obla, kat(x.izvoz), m(x.izvoz)], up: [pre + pr, kat(prostorno), m(prostorno)] });
      if (x.unos.zicara) return [red("Manuelna sječa", "Žičara", "Žičara")];
      return [red("Manuelna sječa", x.unos.animal ? "Animal" : "Traktor", "Animal"), ...(masina ? [red("Harvester", "Forvarder", "Forvarder")] : [])];
    });
    for (const pre of ["uf", "uo", "up"] as const) for (let r = 0; r < MAX_ZONA; r++) for (let k = 0; k < (pre === "uf" ? 2 : 3); k++)
      p.postavi(`${pre}${r + 1}_${k + 1}`, redovi[r]?.[pre][k] ?? "");
    ctx.toast("Kategorije i udaljenosti su upisane u Zapisnik (tačke 5 i 6).");
    ctx.idi("Zapisnik");
  };

  // ---- troškovi po cjenovniku usluga ----
  const troskovi = (z: readonly Zona[]): HTMLElement => {
    const fajl = cjenovnikZa(godinaOdjela(ctx));
    if (!fajl) {
      const b = h("button", { type: "button", className: "ghost" }, "Otvori Cjenovnik");
      b.onclick = () => ctx.idi("Cjenovnik");
      return h("section", { className: "block" }, h("h3", {}, "Troškovi sječe i izvoza"), h("p", { className: "note" }, "Učitaj Excel cjenovnik u kartici Cjenovnik, pa se troškovi računaju po kategoriji uslova rada i količinama iz omjera."), b);
    }
    const obicne = usluge(fajl, false), zicne = usluge(fajl, true), ukUdio = z.reduce((a, x) => a + x.udio, 0);
    const t = izracunajTroskove(zbirO.unos, z.map((x): UsloviZone => ({ naziv: nazivZone(x), udio: x.udio, usluge: x.unos.zicara ? zicne : obicne, zicara: x.unos.zicara,
      sjeca: x.sjeca.kategorija, izvoz: x.izvoz.kategorija, iznos: x.iznos.kategorija })));
    const upoz = [...(Math.abs(ukUdio - 1) > 0.001 ? [`Udjeli mase po zonama daju ${fmtKratko(ukUdio * 100)} %, a treba 100 %.`] : []),
      ...z.filter((x) => x.unos.animal && !x.unos.zicara).map((x) => `${nazivZone(x)}: vuča animalom ima posebne cijene (list „Animal“), pa izvoz oblovine ovdje nije tačan. Upiši troškove ručno.`), ...t.upozorenja];
    const upisi = h("button", { type: "button", className: "ghost", disabled: upoz.length > 0 || !t.redovi.length }, "Upiši u rekapitulaciju troškova");
    upisi.onclick = () => { p.postavi("tr3", fmt(t.sjeca)); p.postavi("tr4", fmt(t.izvoz)); ctx.toast("Upisano u Omjer: „Sječa i izrada“ i „Primicanje i privlačenje“."); };
    return h("section", { className: "block" }, h("div", { className: "blockhead" }, h("h3", {}, "Troškovi sječe i izvoza (KM bez PDV)"), upisi),
      h("p", { className: "note" }, `Cijene: ${fajl.naziv}. Izvoz uključuje iznos i preradu samaricom za cijepano drvo.`),
      upoz.length > 0 && h("ul", { className: "warn" }, ...upoz.map((x) => h("li", {}, x))),
      t.redovi.length ? h("div", { className: "scroll" }, h("table", {},
        h("thead", {}, h("tr", {}, ...["Sortiment", "Količina (m³)", "Sječa", "Izvoz i iznos", "Ukupno", "KM/m³"].map((x) => h("th", {}, x)))),
        h("tbody", {}, ...t.redovi.map((r) => h("tr", {}, h("th", { scope: "row" }, r.naziv), ...[r.kolicina, r.sjeca, r.izvoz, r.sjeca + r.izvoz, (r.sjeca + r.izvoz) / r.kolicina].map((x) => h("td", {}, fmt(x))))),
          (() => { const q = t.redovi.reduce((a, r) => a + r.kolicina, 0); return h("tr", { className: "total" }, h("th", { scope: "row" }, "UKUPNO"), ...[q, t.sjeca, t.izvoz, t.sjeca + t.izvoz, (t.sjeca + t.izvoz) / q].map((x) => h("td", {}, fmt(x)))); })())))
        : h("p", { className: "note" }, "Omjer sortimenata za odjel nije unesen."));
  };

  function crtaj(): void {
    const z = sve();
    prikaz.zona = Math.min(prikaz.zona, z.length);
    const a = z[prikaz.zona - 1]!;
    const nav = h("nav", { className: "pod" }, ...z.map((x) => {
      const b = h("button", { type: "button", role: "tab" }, nazivZone(x));
      b.setAttribute("aria-selected", String(x.br === a.br));
      b.onclick = () => { prikaz.zona = x.br; crtaj(); };
      return b;
    }));
    if (z.length < MAX_ZONA) {
      const dodaj = h("button", { type: "button" }, "+ Dodaj zonu");
      dodaj.onclick = () => { p.postavi("kz_n", String(z.length + 1)); prikaz.zona = z.length + 1; osvjezi(); };
      nav.append(dodaj);
    }
    const tekst = (ime: string, naslov: string, pomoc: string): HTMLElement => {
      const i = h("input", { type: "text", id: `kz-t-${ime}`, maxLength: 30, value: p.polja()[poljeZone(a.br, ime)] ?? "", placeholder: pomoc });
      i.onchange = () => {
        if (ime === "udio" && i.value.trim() !== "" && parseBroj(i.value.replace("%", "")) === null) { i.classList.add("bad"); return ctx.toast("Udio mora biti broj."); }
        postavi(a.br, ime, ime === "udio" ? i.value.replace("%", "").trim() : i.value.trim());
      };
      return h("label", {}, naslov, i);
    };
    const nacin = h("select", { id: "kz-nacin" }, h("option", { value: "" }, "Traktor / animal / samarica"), h("option", { value: "zicara" }, "Žičara"));
    nacin.value = a.unos.zicara ? "zicara" : "";
    nacin.onchange = () => postavi(a.br, "nacin", nacin.value);
    const ukloni = h("button", { type: "button", className: "ghost" }, "Ukloni zadnju zonu");
    ukloni.onclick = () => {
      const pre = poljeZone(z.length, "");
      if (!confirm(`Ukloniti zonu „${nazivZone(z[z.length - 1]!)}“ i njen unos?`)) return;
      for (const k of Object.keys(p.polja())) if (k.startsWith(pre)) p.postavi(k, "");
      p.postavi("kz_n", String(z.length - 1)); osvjezi();
    };
    const zapisnik = h("button", { type: "button", className: "primary" }, "Upiši u Zapisnik");
    zapisnik.onclick = uZapisnik;
    const mas = h("input", { type: "checkbox", id: "kz-mas", checked: p.polja().kz_mas !== "0" });
    mas.onchange = () => p.postavi("kz_mas", mas.checked ? "" : "0");
    tijelo.replaceChildren(
      h("section", { className: "block" }, nav,
        h("div", { className: "forma" }, tekst("ime", "Naziv transportne zone", "nije obavezno"), h("label", {}, "Način rada", nacin),
          z.length > 1 && tekst("udio", "Udio doznačene mase (%)", fmtKratko(100 / z.length))),
        z.length > 1 && ukloni),
      h("div", { className: "kat-mreza" },
        kartica(a, "Sječa i izrada", a.sjeca, "sjeca", kvacica(a, "cista", "Čista sastojina (puni bodovi za jednu grupu trupaca)", a.unos.cista)),
        kartica(a, a.unos.zicara ? "Izvoz žičarom" : "Izvoz", a.izvoz, "izvoz", !a.unos.zicara && kvacica(a, "animal", "Vuča trupaca animalom (+20 bodova)", a.unos.animal)),
        !a.unos.zicara && kartica(a, "Iznos", a.iznos, "iznos")),
      h("section", { className: "block stampa" }, h("label", { className: "inline" }, mas, "U zapisnik upiši i harvester i forvarder"), h("span", {}, zapisnik)),
      troskovi(z));
    const imaObicnih = z.some((x) => !x.unos.zicara);
    stampa.hidden = !imaObicnih; dok.pregled.hidden = !imaObicnih; bezUzorka.hidden = z.every((x) => !x.unos.zicara);
  }
  const stampa = h("section", { className: "block blockhead" }, h("h3", {}, "Tabelarni prikaz elemenata"), dok.akcije);
  const bezUzorka = h("p", { className: "note" }, "Za žičaru nema uzorka obrasca, pa se te zone ne štampaju.");
  crtaj();
  return h("div", { className: "stack" },
    h("p", { className: "note" }, "Bodovanje po Odluci br. 011-576-2/06. Sivi brojevi u poljima su izračunati ili preuzeti; upiši svoju vrijednost samo ako je drugačija."),
    odjelUpozorenja(stavkeO, true), tijelo, stampa, bezUzorka, dok.pregled);
}

// Za pregled spremnosti odjela: kategorije su određene u svim zonama.
export function kategorizacijaGotova(ctx: Ctx): boolean {
  const p = poljaObrasca(ctx).polja();
  if (brojZona(p) === 1 && !Object.keys(p).some((k) => /^kz1_[vr]_/.test(k) && p[k] !== "")) return false;
  const st = stavkeOdjela(ctx), zb = zbirOdjela(ctx, st);
  return zone(p, izPodataka(st, zb.doznaka, zb.unos)).every((z) => z.sjeca.kategorija !== null && z.izvoz.kategorija !== null && (z.unos.zicara || z.iznos.kategorija !== null));
}
