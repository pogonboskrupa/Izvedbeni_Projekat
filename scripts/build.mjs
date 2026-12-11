import { build } from "esbuild";
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync } from "node:fs";

// Verzija iz package.json: 1.1.0 se prikazuje kao 1.1, a 1.1.1 kao 1.1.1.
const verzija = JSON.parse(readFileSync("package.json", "utf8")).version.replace(/\.0$/, "");

rmSync("dist", { recursive: true, force: true });
mkdirSync("dist", { recursive: true });
await build({ entryPoints: ["src/main.ts"], outfile: "dist/app.js", bundle: true, minify: true, format: "iife", target: "es2022", charset: "utf8", define: { __VERSION__: JSON.stringify(verzija) } });
copyFileSync("src/print/logo.png", "dist/logo.png");
copyFileSync("src/index.html", "dist/index.html");
copyFileSync("src/print/print.css", "dist/print.css");
// Elaborat objavljen uz aplikaciju (data/elaborat.json) učitava se automatski.
if (existsSync("data/elaborat.json")) copyFileSync("data/elaborat.json", "dist/elaborat.json");

// Uzorak tekstualnog dijela (Word) koji tab "Tekstualni dio" popunjava.
if (existsSync("data/tekstualni_dio.docx")) copyFileSync("data/tekstualni_dio.docx", "dist/tekstualni_dio.docx");
