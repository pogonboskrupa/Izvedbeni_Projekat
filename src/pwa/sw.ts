/// <reference lib="webworker" />
// Mreža ima prednost, da nakon objave ne ostane stara verzija; kopija služi bez interneta ili uz vrlo slabu vezu.
export {}; // modul, da lokalni self ne kolidira s globalnim tipom
declare const self: ServiceWorkerGlobalScope;
declare const __OZNAKA__: string;
declare const __FAJLOVI__: readonly string[];

// Prefiks je obavezan: na istoj adresi (github.io) mogu biti i druge aplikacije sa svojim kešom.
const PREFIKS = "izvedbeni-", KES = PREFIKS + __OZNAKA__;
const CEKANJE_MS = 4000, PAUZA_MS = 30_000;
let sporoDo = 0; // nakon jednog isteka ostali fajlovi ne čekaju redom, nego idu iz iste kopije

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(KES).then((k) => k.addAll(__FAJLOVI__.map((f) => new Request(f, { cache: "reload" })))).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil((async () => {
    await Promise.all((await caches.keys()).filter((k) => k.startsWith(PREFIKS) && k !== KES).map((k) => caches.delete(k)));
    await self.clients.claim();
    // Otvorene stranice porede ovu oznaku sa svojom i nude osvježavanje.
    for (const k of await self.clients.matchAll({ type: "window" })) k.postMessage({ oznaka: __OZNAKA__ });
  })());
});

async function odgovori(req: Request): Promise<Response> {
  const kes = await caches.open(KES);
  const kopija = await kes.match(req.mode === "navigate" ? "./" : req);
  // Fajl s oznakom gradnje (?v=) se ne mijenja; s mreže bi nakon objave stigla nova skripta uz staru stranicu.
  if (kopija && new URL(req.url).searchParams.has("v")) return kopija;
  if (!kopija) return fetch(req);
  if (Date.now() < sporoDo) return kopija;
  const mreza = fetch(req);
  let stiglo = false;
  void mreza.catch(() => null).then(() => { stiglo = true; });
  const istek = new Promise<Response>((r) => { setTimeout(() => r(kopija), CEKANJE_MS); }).then((o) => { if (!stiglo) sporoDo = Date.now() + PAUZA_MS; return o; });
  return Promise.race([mreza.then((o) => (o.ok ? o : kopija), () => kopija), istek]);
}

self.addEventListener("fetch", (e) => {
  // AI pozivi i sve van aplikacije idu direktno, bez keša.
  if (e.request.method === "GET" && e.request.url.startsWith(self.registration.scope)) e.respondWith(odgovori(e.request));
});
