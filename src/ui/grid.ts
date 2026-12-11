import { parseBroj, parseTsv } from "../parse";
import { fmt, h } from "./dom";

export interface GridOpts {
  readonly id: string;
  readonly kutak: string;
  readonly redovi: readonly string[];
  readonly kolone: readonly string[];
  readonly get: (r: number, c: number) => number;
  readonly set: (changes: readonly { r: number; c: number; v: number }[]) => void;
  readonly onError: (msg: string) => void;
}

const prikaz = (v: number): string => (v === 0 ? "" : fmt(v, Number.isInteger(v) ? 0 : 2));

export function grid(o: GridOpts): HTMLElement {
  const inputs = o.redovi.map((red, r) => o.kolone.map((kol, c) => {
    const input = h("input", { id: `${o.id}-${r}-${c}`, inputMode: "decimal", autocomplete: "off", value: prikaz(o.get(r, c)), ariaLabel: `${red}, ${kol}` });
    input.onchange = () => {
      const v = parseBroj(input.value);
      input.classList.toggle("bad", v === null);
      if (v === null) return o.onError(`"${input.value}" nije broj (${red}, ${kol}).`);
      o.set([{ r, c, v }]);
      input.value = prikaz(v);
    };
    // Lijepljenje bloka iz Excela popunjava ćelije udesno i nadolje od aktivne.
    input.onpaste = (e) => {
      const data = parseTsv(e.clipboardData?.getData("text/plain") ?? "");
      if (data.length === 1 && data[0]!.length === 1) return;
      e.preventDefault();
      const changes: { r: number; c: number; v: number }[] = [];
      let skipped = 0;
      data.forEach((line, dr) => line.forEach((cell, dc) => {
        const target = inputs[r + dr]?.[c + dc], v = parseBroj(cell);
        if (!target || v === null) { skipped++; return; }
        target.value = prikaz(v);
        target.classList.remove("bad");
        changes.push({ r: r + dr, c: c + dc, v });
      }));
      o.set(changes);
      if (skipped) o.onError(`${skipped} ćelija nije zalijepljeno (van tabele ili nije broj).`);
    };
    return input;
  }));
  return h("div", { className: "scroll" }, h("table", { className: "unos" },
    h("thead", {}, h("tr", {}, h("th", {}, o.kutak), ...o.kolone.map((k) => h("th", {}, k)))),
    h("tbody", {}, ...inputs.map((row, r) => h("tr", {}, h("th", { scope: "row" }, o.redovi[r]!), ...row.map((i) => h("td", {}, i)))))));
}
