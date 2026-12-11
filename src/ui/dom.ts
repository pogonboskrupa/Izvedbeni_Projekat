type Child = Node | string | null | undefined | false;
type Props<K extends keyof HTMLElementTagNameMap> = Partial<Omit<HTMLElementTagNameMap[K], "style" | "children">>;

// Sav tekst ide kroz text node-ove, nikad kroz innerHTML (zaštita od XSS preko uvezenih podataka).
export function h<K extends keyof HTMLElementTagNameMap>(tag: K, props: Props<K> = {}, ...children: Child[]): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  Object.assign(el, props);
  el.append(...children.filter((c): c is Node | string => c !== null && c !== undefined && c !== false));
  return el;
}
export const fmt = (x: number, dec = 2): string => {
  const v = Math.abs(x) < 0.005 ? 0 : x;
  return v.toLocaleString("de-DE", { minimumFractionDigits: dec, maximumFractionDigits: dec });
};
export const pct = (x: number | null): string => (x === null ? "–" : `${fmt(x, 1)} %`);

export async function kopiraj(text: string, btn: HTMLButtonElement): Promise<void> {
  const label = btn.textContent;
  try {
    await navigator.clipboard.writeText(text);
    btn.textContent = "Kopirano";
  } catch {
    btn.textContent = "Kopiranje nije dozvoljeno";
  }
  setTimeout(() => { btn.textContent = label; }, 1800);
}
