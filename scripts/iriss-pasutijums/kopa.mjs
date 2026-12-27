/** Vairāki ekrāni blakus vienā webp: node kopa.mjs <izeja.webp> <augstums> <a.png> <b.png> ... */
import { createRequire } from "node:module";
const sharp = createRequire(import.meta.url)("sharp");
const [out, height, ...files] = process.argv.slice(2);
const GAP = 24;
const imgs = await Promise.all(files.map(async (f) => sharp(await sharp(f).toBuffer()).resize({ height: Number(height) || undefined, fit: "inside" }).toBuffer({ resolveWithObject: true })));
const w = imgs.reduce((n, i) => n + i.info.width + GAP, GAP);
const h = Math.max(...imgs.map((i) => i.info.height)) + GAP * 2;
let x = GAP;
const parts = imgs.map((i) => { const p = { input: i.data, left: x, top: GAP }; x += i.info.width + GAP; return p; });
await sharp({ create: { width: w, height: h, channels: 3, background: "#777b82" } }).composite(parts)[out.endsWith(".png") ? "png" : "webp"]({ quality: 78 }).toFile(out);
