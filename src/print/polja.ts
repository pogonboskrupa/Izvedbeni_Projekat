// Ručno upisana polja obrazaca (tekst) i brojčani format kakav se koristi u obrascima.
export type Polja = Readonly<Record<string, string>>;
export const pr = (x: number, dec: number, grupisanje = true): string => {
  const v = Math.abs(x) < 0.5 / 10 ** dec ? 0 : x;
  return v.toLocaleString("de-DE", { minimumFractionDigits: dec, maximumFractionDigits: dec, useGrouping: grupisanje });
};
export const km = (x: number): string => pr(x, 2);
