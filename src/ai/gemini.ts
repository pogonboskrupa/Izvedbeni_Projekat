import type { Upit } from "./claude";

export const GEMINI_MODELI = [["gemini-2.5-flash", "Gemini 2.5 Flash (brz)"], ["gemini-2.5-pro", "Gemini 2.5 Pro (temeljit)"]] as const;

// Ključ ide u zaglavlje (ne u URL) da ne završi u logovima/historiji preglednika.
export async function pitajGemini(u: Upit): Promise<string> {
  const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(u.model)}:generateContent`, {
    method: "POST", signal: u.signal,
    headers: { "content-type": "application/json", "x-goog-api-key": u.kljuc },
    body: JSON.stringify({ systemInstruction: { parts: [{ text: u.sistem }] }, contents: [{ role: "user", parts: [{ text: u.korisnik }] }], generationConfig: { maxOutputTokens: 8000 } }),
  });
  const j = (await r.json().catch(() => null)) as { candidates?: { content?: { parts?: { text?: string }[] } }[]; error?: { message?: string } } | null;
  if (!r.ok) throw new Error(r.status === 400 && /API key/i.test(j?.error?.message ?? "") ? "Gemini API ključ nije ispravan." : r.status === 403 || r.status === 401 ? "Gemini API ključ nema pristup ili nije ispravan." : r.status === 429 ? "Gemini: previše zahtjeva ili iscrpljena kvota. Pokušaj kasnije." : (j?.error?.message ?? `Greška ${r.status}.`));
  return (j?.candidates?.[0]?.content?.parts ?? []).map((p) => p.text ?? "").join("\n").trim();
}
