export const MODELI = [["claude-sonnet-5-5", "Sonnet 5.5 (brz)"], ["claude-opus-5-5", "Opus 5.5 (temeljit)"], ["claude-fable-5-2", "Fable 5.2"]] as const;

export interface Upit { readonly kljuc: string; readonly model: string; readonly sistem: string; readonly korisnik: string; readonly signal?: AbortSignal }

// Poziv iz preglednika: ključ ostaje samo kod admina; dokumenti idu direktno Anthropic API-ju.
export async function pitajClaude(u: Upit): Promise<string> {
  const r = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST", signal: u.signal,
    headers: { "content-type": "application/json", "x-api-key": u.kljuc, "anthropic-version": "2023-06-01", "anthropic-dangerous-direct-browser-access": "true" },
    body: JSON.stringify({ model: u.model, max_tokens: 8000, system: u.sistem, messages: [{ role: "user", content: u.korisnik }] }),
  });
  const j = (await r.json().catch(() => null)) as { content?: { type: string; text?: string }[]; error?: { message?: string } } | null;
  if (!r.ok) throw new Error(r.status === 401 ? "API ključ nije ispravan." : r.status === 429 ? "Previše zahtjeva ili iscrpljen limit. Pokušaj kasnije." : (/credit balance/i.test(j?.error?.message ?? "") ? "Na API računu nema kredita. Dopuni ih u console.anthropic.com (Plans & Billing); Claude pretplata ne uključuje API kredite. Računske provjere i provjera oblika rade i bez kredita." : (j?.error?.message ?? `Greška ${r.status}.`)));
  return (j?.content ?? []).filter((b) => b.type === "text").map((b) => b.text ?? "").join("\n").trim();
}
