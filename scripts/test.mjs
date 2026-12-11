import { build } from "esbuild";
import { readdirSync } from "node:fs";
import { spawnSync } from "node:child_process";

const entries = readdirSync("test").filter((f) => f.endsWith(".test.ts")).map((f) => `test/${f}`);
await build({ entryPoints: entries, outdir: ".test-build", bundle: true, platform: "node", outExtension: { ".js": ".cjs" }, logLevel: "warning" });
const files = readdirSync(".test-build").map((f) => `.test-build/${f}`);
process.exit(spawnSync(process.execPath, ["--test", ...files], { stdio: "inherit" }).status ?? 1);
