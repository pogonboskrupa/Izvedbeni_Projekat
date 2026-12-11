// Prihvata "1.234,56", "1234.56" i "12,5". "1.234" se čita kao tisuću (bosanski Excel format).
export function parseBroj(raw: string): number | null {
  let t = raw.replace(/\s/g, "");
  if (t === "" || t === "-") return 0;
  if (t.includes(",")) t = t.replace(/\./g, "").replace(",", ".");
  else if (/^[1-9]\d{0,2}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, "");
  return /^\d+(\.\d+)?$/.test(t) ? Number(t) : null;
}
export const parseTsv = (text: string): string[][] =>
  text.replace(/\r/g, "").replace(/\n$/, "").split("\n").map((l) => l.split("\t"));
