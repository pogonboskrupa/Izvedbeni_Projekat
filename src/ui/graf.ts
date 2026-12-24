// Uporedni stupci (dvije serije po razredu). Vrijednosti su i u tabeli pored grafikona, pa boja nikad nije jedini nosilac podatka.
import { fmt, h } from "./dom";

export interface Serija { readonly naziv: string; readonly vrijednosti: readonly number[] }

export function stupci(naslov: string, jedinica: string, razredi: readonly string[], serije: readonly [Serija, Serija]): HTMLElement {
  const maks = Math.max(1e-9, ...serije.flatMap((s) => s.vrijednosti));
  const opis = h("div", { className: "graf-opis", role: "status" });
  const pocetni = "Pređi preko stupca ili ga odaberi tipkom Tab za tačnu vrijednost.";
  opis.textContent = pocetni;
  const grupe = razredi.map((r, i) => h("div", { className: "graf-grupa" },
    h("div", { className: "graf-stupci" }, ...serije.map((s, j) => {
      const v = s.vrijednosti[i] ?? 0, tekst = `${r}: ${s.naziv} ${fmt(v)} ${jedinica}`;
      const st = h("div", { className: `graf-meta s${j + 1}`, tabIndex: 0, ariaLabel: tekst, title: tekst }, h("i", {}));
      st.setAttribute("role", "img");
      (st.firstElementChild as HTMLElement).style.height = `${(Math.max(0, v) / maks) * 100}%`;
      st.onpointerenter = st.onfocus = () => { opis.textContent = tekst; };
      st.onpointerleave = st.onblur = () => { opis.textContent = pocetni; };
      return st;
    })), h("small", {}, r)));
  return h("figure", { className: "block graf" },
    h("figcaption", { className: "blockhead" }, h("h3", {}, naslov),
      h("span", { className: "graf-legenda" }, ...serije.map((s, j) => h("span", {}, h("i", { className: `s${j + 1}` }), s.naziv)))),
    h("div", { className: "graf-polje" }, h("small", { className: "graf-maks" }, `${fmt(maks, 0)} ${jedinica}`), ...grupe), opis);
}
