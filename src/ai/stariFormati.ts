// Čitanje starih Office formata (.xls BIFF8, .doc Word 97) u običan tekst. Samo čitanje teksta i brojeva:
// formule se čitaju kao zadnja izračunata vrijednost, a ne izvršavaju se.
import * as CFB from "cfb";

// Bajt 0xB3 je u ovim fajlovima „³“ (m³), a u code page 1250 je „ł“.
const dec1250 = (b: Uint8Array): string => new TextDecoder("windows-1250").decode(b).replace(/(\bm)ł/g, "$1³");
const u16 = (d: Uint8Array, o: number): number => d[o]! | (d[o + 1]! << 8);
const u32 = (d: Uint8Array, o: number): number => (d[o]! | (d[o + 1]! << 8) | (d[o + 2]! << 16) | (d[o + 3]! << 24)) >>> 0;
const f64 = (d: Uint8Array, o: number): number => new DataView(d.buffer, d.byteOffset + o, 8).getFloat64(0, true);

function otvori(bytes: Uint8Array, ime: string[]): Uint8Array {
  const c = CFB.read(bytes, { type: "array" });
  for (const n of ime) {
    const e = CFB.find(c, n);
    if (e?.content) return Uint8Array.from(e.content as ArrayLike<number>);
  }
  throw new Error("Nije prepoznat stari Office dokument (.xls/.doc).");
}

const rk = (v: number): number => {
  const x = v & 2 ? (v >> 2) : (() => { const b = new DataView(new ArrayBuffer(8)); b.setUint32(4, v & 0xfffffffc, true); return b.getFloat64(0, true); })();
  return v & 1 ? x / 100 : x;
};

interface Zapis { readonly id: number; readonly o: number; readonly d: Uint8Array }
function zapisi(w: Uint8Array, od: number): Zapis[] {
  const out: Zapis[] = [];
  for (let o = od; o + 4 <= w.length;) {
    const id = u16(w, o), len = u16(w, o + 2);
    out.push({ id, o, d: w.subarray(o + 4, o + 4 + len) });
    o += 4 + len;
  }
  return out;
}

// SST: nizovi znakova mogu preći u CONTINUE zapis, gdje se ponovo upisuje bajt „flags“.
function sst(zap: Zapis[]): string[] {
  const i0 = zap.findIndex((z) => z.id === 0x00fc);
  if (i0 < 0) return [];
  const dijelovi = [zap[i0]!.d]; for (let i = i0 + 1; zap[i]?.id === 0x003c; i++) dijelovi.push(zap[i]!.d);
  let k = 0, p = 8;
  const ukupno = u32(dijelovi[0]!, 4), out: string[] = [];
  const cita = (n: number): Uint8Array => { // n bajtova, preskačući granice zapisa
    const r = new Uint8Array(n); let w = 0;
    while (w < n) { const d = dijelovi[k]!; const t = Math.min(n - w, d.length - p); r.set(d.subarray(p, p + t), w); w += t; p += t; if (p >= d.length && w < n) { k++; p = 0; } }
    return r;
  };
  for (let s = 0; s < ukupno && k < dijelovi.length; s++) {
    if (p >= dijelovi[k]!.length) { k++; p = 0; if (k >= dijelovi.length) break; }
    const h = cita(3), cch = h[0]! | (h[1]! << 8); let flags = h[2]!;
    const runs = flags & 8 ? u16(cita(2), 0) : 0, ext = flags & 4 ? u32(cita(4), 0) : 0;
    let tekst = "", ostalo = cch;
    while (ostalo > 0) {
      const d = dijelovi[k]!, sirina = flags & 1 ? 2 : 1, uZapisu = Math.min(ostalo, Math.floor((d.length - p) / sirina));
      const b = cita(uZapisu * sirina);
      tekst += flags & 1 ? new TextDecoder("utf-16le").decode(b) : dec1250(b);
      ostalo -= uZapisu;
      if (ostalo > 0) { k++; p = 0; flags = dijelovi[k]![0]!; p = 1; }
    }
    cita(runs * 4 + ext);
    out.push(tekst);
  }
  return out;
}

export function xlsTekst(bytes: Uint8Array): string {
  const w = otvori(bytes, ["/Workbook", "/Book"]);
  const sve = zapisi(w, 0), niz = sst(sve);
  const listovi = sve.filter((z) => z.id === 0x0085).map((z) => {
    const cch = z.d[6]!, jedno = z.d[7]! & 1;
    return { od: u32(z.d, 0), ime: jedno ? new TextDecoder("utf-16le").decode(z.d.subarray(8, 8 + cch * 2)) : dec1250(z.d.subarray(8, 8 + cch)), tip: z.d[5]! };
  }).filter((l) => l.tip === 0);
  if (!listovi.length) throw new Error("Excel dokument nema listova.");
  return listovi.map((l) => {
    const zap = zapisi(w, l.od), ce = new Map<number, Map<number, string>>();
    const postavi = (r: number, c: number, v: string): void => { let m = ce.get(r); if (!m) { m = new Map(); ce.set(r, m); } m.set(c, v); };
    const br = (x: number): string => String(Math.round(x * 1e9) / 1e9);
    for (let i = 1; i < zap.length; i++) {
      const z = zap[i]!, d = z.d;
      if (z.id === 0x000a) break;
      if (z.id === 0x00fd) postavi(u16(d, 0), u16(d, 2), niz[u32(d, 6)] ?? "");
      else if (z.id === 0x0203) postavi(u16(d, 0), u16(d, 2), br(f64(d, 6)));
      else if (z.id === 0x027e) postavi(u16(d, 0), u16(d, 2), br(rk(u32(d, 6))));
      else if (z.id === 0x00bd) { const r = u16(d, 0), c0 = u16(d, 2); for (let c = c0, o = 4; o + 6 <= d.length - 2; c++, o += 6) postavi(r, c, br(rk(u32(d, o + 2)))); }
      else if (z.id === 0x0204) { const cch = u16(d, 6); postavi(u16(d, 0), u16(d, 2), dec1250(d.subarray(8, 8 + cch))); }
      else if (z.id === 0x0006) {
        const r = u16(d, 0), c = u16(d, 2);
        if (u16(d, 12) === 0xffff && d[6] === 0) { const s = zap[i + 1]; if (s?.id === 0x0207) { const cch = u16(s.d, 0), f = s.d[2]!; postavi(r, c, f & 1 ? new TextDecoder("utf-16le").decode(s.d.subarray(3, 3 + cch * 2)) : dec1250(s.d.subarray(3, 3 + cch))); } }
        else if (u16(d, 12) !== 0xffff) postavi(r, c, br(f64(d, 6)));
      }
    }
    const redovi = [...ce.keys()].sort((a, b) => a - b).slice(0, 500).map((r) => {
      const m = ce.get(r)!, maks = Math.max(...m.keys());
      return Array.from({ length: maks + 1 }, (_, c) => m.get(c) ?? "").join("\t");
    }).filter((x) => x.trim());
    return `## List: ${l.ime}\n${redovi.join("\n")}`;
  }).join("\n\n");
}

// Word 97: tekst iz „piece table“; ćelije tabele se završavaju znakom 0x07, odlomci znakom 0x0D.
export function docTekst(bytes: Uint8Array): string {
  const w = otvori(bytes, ["/WordDocument"]);
  const c = CFB.read(bytes, { type: "array" });
  const tabela = (u16(w, 0x0a) & 0x0200 ? CFB.find(c, "/1Table") : CFB.find(c, "/0Table"))?.content as ArrayLike<number> | undefined;
  if (!tabela) throw new Error("Word dokument nema tabelu tekstova.");
  const t = Uint8Array.from(tabela), fc = u32(w, 0x01a2), lcb = u32(w, 0x01a6);
  let o = fc; const kraj = fc + lcb;
  while (o < kraj && t[o] === 1) o += 3 + u16(t, o + 1); // preskoči PRC zapise
  if (t[o] !== 2) throw new Error("Nepoznat oblik Word dokumenta.");
  const n = (u32(t, o + 1) - 4) / 12, cp = o + 5, pcd = cp + (n + 1) * 4;
  let sav = "";
  for (let i = 0; i < n; i++) {
    const duzina = u32(t, cp + (i + 1) * 4) - u32(t, cp + i * 4), f = u32(t, pcd + i * 8 + 2);
    if (f & 0x40000000) { const s = (f & 0x3fffffff) >>> 1; sav += dec1250(w.subarray(s, s + duzina)); }
    else { const s = f & 0x3fffffff; sav += new TextDecoder("utf-16le").decode(w.subarray(s, s + duzina * 2)); }
  }
  // kraj reda tabele je „\x07\x07“; kraj ćelije „\x07“
  return sav.replace(/\x07\x07/g, "\n").replace(/\x07/g, " | ").replace(/[\x0d\x0b]/g, "\n").replace(/[\x00-\x06\x08\x0c\x0e-\x1f]/g, "").replace(/ \| \n/g, "\n").replace(/\n{2,}/g, "\n").trim();
}
