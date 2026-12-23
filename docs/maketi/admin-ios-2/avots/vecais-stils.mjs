/* Pakas beigu pārbaude: node docs/maketi/admin-ios-2/avots/vecais-stils.mjs <paka>  - izeja 1, ja vecais stils vēl ir */
import fs from "node:fs"; import path from "node:path"; import { fileURLToPath, pathToFileURL } from "node:url"; import { PACKS, PATTERN, assign } from "./pakas.mjs";
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../..");
const walk = (p) => fs.readdirSync(path.join(root, p), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(p + "/" + e.name) : [p + "/" + e.name]));
const files = [...walk("components/admin"), ...walk("app/admin")].filter((f) => /\.tsx?$/.test(f) && !/\.test\./.test(f));
for (const k of PACKS) for (const f of k.files) if (!fs.existsSync(path.join(root, f))) console.error("Pakā " + k.n + " minētais fails vairs nav: " + f);
export const packs = assign(files);
export const hits = (n) => packs.get(n).flatMap((f) => fs.readFileSync(path.join(root, f), "utf8").split("\n").flatMap((l, i) => [...l.matchAll(new RegExp(PATTERN, "g"))].map((m) => `${f}:${i + 1}: ${m[0].trim()}`)));
if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const n = Number(process.argv[2]); if (!packs.has(n)) { console.error("Norādi paku 1-9"); process.exit(2); }
  const h = hits(n); if (h.length) console.log(h.join("\n")); console.log(`${n}. paka: ${packs.get(n).length} faili, vecā stila vietas: ${h.length}`); process.exit(h.length ? 1 : 0);
}
