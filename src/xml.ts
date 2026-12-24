const IMENA: Record<string, string> = { lt: "<", gt: ">", quot: '"', apos: "'", amp: "&" };
// Jedan prolaz, da se „&amp;lt;“ ne dekodira dvaput; Excel zapisuje slova i kao brojne entitete (&#382;).
export const unesc = (s: string): string => s.replace(/&(?:#(\d+)|#x([\da-f]+)|(lt|gt|quot|apos|amp));/gi, (cijeli, dec?: string, heks?: string, ime?: string) => {
  if (ime) return IMENA[ime.toLowerCase()]!;
  const k = dec ? Number(dec) : parseInt(heks!, 16);
  return k > 0 && k <= 0x10ffff ? String.fromCodePoint(k) : cijeli;
});
