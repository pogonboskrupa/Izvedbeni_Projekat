import { build } from "esbuild";
import { copyFileSync, existsSync, mkdirSync, rmSync } from "node:fs";

rmSync("dist", { recursive: true, force: true });
mkdirSync("dist", { recursive: true });
await build({ entryPoints: ["src/main.ts"], outfile: "dist/app.js", bundle: true, minify: true, format: "iife", target: "es2022", charset: "utf8" });
copyFileSync("src/index.html", "dist/index.html");
copyFileSync("src/print/print.css", "dist/print.css");
// Elaborat objavljen uz aplikaciju (data/elaborat.json) učitava se automatski.
if (existsSync("data/elaborat.json")) copyFileSync("data/elaborat.json", "dist/elaborat.json");
