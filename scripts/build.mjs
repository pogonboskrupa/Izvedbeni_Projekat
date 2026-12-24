import { build } from "esbuild";
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";

// Verzija iz package.json: 1.1.0 se prikazuje kao 1.1, a 1.1.1 kao 1.1.1.
const verzija = JSON.parse(readFileSync("package.json", "utf8")).version.replace(/\.0$/, "");

// Oznaka gradnje u imenima skripte i stila: preglednik ne smije uzeti staru kopiju iz keša nakon objave.
const oznaka = `${verzija}-${Date.now().toString(36)}`;
rmSync("dist", { recursive: true, force: true });
mkdirSync("dist", { recursive: true });
await build({ entryPoints: ["src/main.ts"], outfile: "dist/app.js", bundle: true, minify: true, format: "iife", target: "es2022", charset: "utf8", define: { __VERSION__: JSON.stringify(verzija), __OZNAKA__: JSON.stringify(oznaka) } });
copyFileSync("src/print/logo.png", "dist/logo.png");
writeFileSync("dist/index.html", readFileSync("src/index.html", "utf8").replace('href="print.css"', `href="print.css?v=${oznaka}"`).replace('src="app.js"', `src="app.js?v=${oznaka}"`));
copyFileSync("src/print/print.css", "dist/print.css");
// Elaborat objavljen uz aplikaciju (data/elaborat.json) učitava se automatski.
if (existsSync("data/elaborat.json")) copyFileSync("data/elaborat.json", "dist/elaborat.json");

// Objavljuju se cjenovnici svih godina, jer stari projekti ostaju na svom: za novu godinu je dovoljno dodati fajl. Neispravan fajl zaustavlja objavu.
const DIR = "Pregled_po_odsjecima";
const cjenovnici = existsSync(DIR) ? readdirSync(DIR).filter((f) => /^CJENOVNIK_\d{4}_KOMPLETAN\.json$/.test(f)).sort() : [];
if (cjenovnici.length) {
  const { outputFiles } = await build({ entryPoints: ["src/calc/cjenovnikJson.ts"], bundle: true, format: "esm", write: false });
  const { izJsona } = await import(`data:text/javascript;base64,${Buffer.from(outputFiles[0].contents).toString("base64")}`);
  writeFileSync("dist/cjenovnici.json", JSON.stringify(cjenovnici.map((f) => izJsona(JSON.parse(readFileSync(`${DIR}/${f}`, "utf8")), 0))));
}

// Uzorak tekstualnog dijela (Word) koji tab "Tekstualni dio" popunjava.
if (existsSync("data/tekstualni_dio.docx")) copyFileSync("data/tekstualni_dio.docx", "dist/tekstualni_dio.docx");

// Zajedničke postavke (izvoz iz taba Postavke) koje vide svi koji otvore link.
// Bez njih se objavljuje prazan fajl: zahtjev koji nema kopiju bi na sporoj mreži zadržao otvaranje.
writeFileSync("dist/postavke.json", existsSync("data/postavke.json") ? readFileSync("data/postavke.json") : "{}");

// Instalacija (PWA). Popis fajlova za rad bez interneta nastaje zadnji, iz onoga što je stvarno u dist.
copyFileSync("src/pwa/manifest.webmanifest", "dist/manifest.webmanifest");
for (const f of readdirSync("src/pwa/ikone")) copyFileSync(`src/pwa/ikone/${f}`, `dist/${f}`);
const SA_OZNAKOM = new Set(["app.js", "print.css"]);
const fajlovi = readdirSync("dist").map((f) => (f === "index.html" ? "./" : SA_OZNAKOM.has(f) ? `${f}?v=${oznaka}` : f));
await build({ entryPoints: ["src/pwa/sw.ts"], outfile: "dist/sw.js", bundle: true, minify: true, format: "iife", target: "es2022", define: { __OZNAKA__: JSON.stringify(oznaka), __FAJLOVI__: JSON.stringify(fajlovi) } });
