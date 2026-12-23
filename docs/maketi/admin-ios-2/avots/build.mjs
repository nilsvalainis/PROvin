/* node docs/maketi/admin-ios-2/avots/build.mjs [sīktēlu mape]  - uzbūvē visus HTML un plānu */
import fs from "node:fs"; import path from "node:path"; import { fileURLToPath } from "node:url"; import { execFileSync } from "node:child_process";
import * as L from "./lib.mjs"; import pro from "./pro.mjs"; import ia from "./iriss-a.mjs"; import ib from "./iriss-b.mjs"; import { PACKS, PATTERN } from "./pakas.mjs"; import { packs, hits } from "./vecais-stils.mjs";
import { sistema } from "./sistema-lapa.mjs"; import { dators } from "./dators-lapa.mjs";
const { esc } = L, here = path.dirname(fileURLToPath(import.meta.url)), out = path.dirname(here), root = path.resolve(out, "../../..");
const rd = (f) => fs.readFileSync(path.join(here, f)), b64 = (f) => rd(f).toString("base64");
const CSS = `@font-face{font-family:Inter;font-weight:100 900;src:url(data:font/woff2;base64,${b64("inter-l.woff2")}) format("woff2");unicode-range:U+0-FF,U+2000-20CF,U+2212}@font-face{font-family:Inter;font-weight:100 900;src:url(data:font/woff2;base64,${b64("inter-e.woff2")}) format("woff2");unicode-range:U+100-17F}` + rd("sistema.css");
const JS = rd("app.js").toString();
const doc = (t, body, o = {}) => `<!DOCTYPE html>\n<html lang="lv" data-t="l"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${esc(t)}</title><meta name="claude:search" content="Interaktīvi admina paneļa telefona un datora maketi iOS izskatā: dizaina sistēma, lapu saraksts un ieviešanas plāns. Lapas var atvērt un spiest. Visi dati ir izdomāti."><style>${CSS}${o.css ?? ""}</style></head><body${o.cls ? ` class="${o.cls}"` : ""}>${body}<script>${JS}${o.js ?? ""}</script></body></html>\n`;
const iriss = [...ia, ...ib], all = [...pro, ...iriss];
const file = (s) => (pro.includes(s) ? "pro.html" : "iriss.html");
const groups = (l) => [...new Set(l.map((s) => s.grp))].map((g) => [g, l.filter((s) => s.grp === g)]);

const app = (l, a, t) => doc(t, `<div class="top"><a href="index.html">Visi maketi</a><button type="button" data-info-open>Par lapu</button><button type="button" data-theme>Tumšs</button></div><div class="st"><nav aria-label="Maketu lapas"><a href="index.html">Visi maketi</a>${groups(l).map(([g, s]) => `<h2>${esc(g)}</h2>${s.map((x) => `<a href="#${x.id}">${esc(x.t)}</a>`).join("")}`).join("")}</nav><main class="ph">${l.map((s) => L.screen(s, a)).join("\n")}</main><aside class="info"><p style="display:flex;gap:8px;margin-bottom:16px"><a class="btn sec" style="width:auto" href="index.html">Visi maketi</a><button class="btn sec" style="width:auto;margin:0" type="button" data-theme>Tumšs</button></p>${l.map((s) => `<div data-info="${s.id}" hidden>${L.infoHtml(s)}</div>`).join("")}</aside></div>`, { cls: "app" });

/* --- pārbaudes: saites, lapas no apakšas, maršruti --- */
const err = [], ids = new Set(all.map((s) => s.id)); if (ids.size !== all.length) err.push("dubulti lapu id");
const html = Object.fromEntries(all.map((s) => [s.id, L.screen(s, pro.includes(s) ? "pro" : "ir")]));
for (const s of all) {
  const h = html[s.id], own = new Set((pro.includes(s) ? pro : iriss).map((x) => x.id)), sh = new Set([...h.matchAll(/ id="(s-[^"]+)"/g)].map((m) => m[1]));
  for (const [, x] of h.matchAll(/href="#([^"]+)"/g)) if (!own.has(x)) err.push(`${s.id}: nav lapas #${x}`);
  for (const [, x] of h.matchAll(/href="(?:pro|iriss)\.html#([^"]+)"/g)) if (!ids.has(x)) err.push(`${s.id}: nav lapas ${x}`);
  const op = new Set([...h.matchAll(/data-open="([^"]+)"/g)].map((m) => m[1]));
  for (const x of op) if (!sh.has(x)) err.push(`${s.id}: nav loga ${x}`); for (const x of sh) if (!op.has(x)) err.push(`${s.id}: logu ${x} neviens neatver`);
  if (/[\u2013\u2014]/.test(h)) err.push(`${s.id}: garā svītra`); if (!s.now?.length || !s.ch?.length || !s.size || !s.pack) err.push(`${s.id}: nav apraksta`);
}
const pages = execFileSync("git", ["ls-files", "app/admin"], { cwd: root }).toString().split("\n").filter((f) => /\/(page|not-found|loading)\.tsx$/.test(f)).map((f) => "/" + f.replace(/^app\//, "").replace(/\(dashboard\)\//, "").replace(/\/page\.tsx$/, "").replace(/\.tsx$/, ""));
const cover = new Map(); for (const s of all) for (const r of s.routes) { const k = r.replace(/ \(.*$|\?.*$/g, ""); cover.set(k, [...(cover.get(k) ?? []), s]); }
for (const p of pages) if (!cover.has(p)) err.push("maršruts bez maketa: " + p);
if (err.length) { console.error(err.join("\n")); process.exit(1); }

/* --- veco stilu skaits katrā pakā --- */
const hits1 = (f) => new RegExp(PATTERN).test(fs.readFileSync(path.join(root, f), "utf8"));
for (const k of PACKS) { k.list = packs.get(k.n).filter((f) => hits1(f)); k.hits = hits(k.n).length; k.pages = all.filter((s) => s.pack === k.n); }
const cmd = (k) => `node docs/maketi/admin-ios-2/avots/vecais-stils.mjs ${k.n}`;
const sizes = (l) => ["S", "M", "L"].map((z) => `${l.filter((s) => s.size === z).length} ${z}`).join(", ");

const plus = `body{background:var(--bg)}[data-t=l] body{background:var(--stage)}.wrap{max-width:1120px;margin:0 auto;padding:24px 16px 60px}.wrap h1{font:700 var(--f1) var(--font);letter-spacing:-.4px}.wrap>h2{font:600 var(--f2) var(--font);margin:36px 0 12px}.wrap .lead{font:400 var(--f3) var(--font);color:var(--tx2);margin:4px 0 16px;max-width:62ch}.bar{display:flex;flex-wrap:wrap;gap:8px;margin-bottom:8px}.bar>*{min-height:44px;padding:0 16px;border-radius:10px;background:var(--fill);display:inline-flex;align-items:center;font:500 var(--f4) var(--font)}pre{background:var(--card);border-radius:12px;padding:14px 16px;overflow-x:auto;font:400 12px/18px ui-monospace,Menlo,Consolas,monospace;margin:0 0 20px;white-space:pre-wrap;overflow-wrap:anywhere}`;
const bar = `<div class="bar"><a href="index.html">Visi maketi</a><a href="sistema.html">Dizaina sistēma</a><a href="dators.html">Dators</a><a href="plans.html">Plāns</a><button type="button" data-theme>Tumšs</button></div>`;

/* --- plāns --- */
const sz = { S: "mazs", M: "vidējs", L: "liels" };
const plan = doc("Plāns", `<div class="wrap"><h1>Plāns</h1><p class="lead">Deviņas pakas. Katru var ieviest un pārbaudīt atsevišķi; paka ir gatava tikai tad, kad tās lapās vecā stila vairs nav.</p>${bar}${PACKS.map((k) => `<h2>${k.n}. ${esc(k.t)}</h2>${L.G("", [L.R("Maketi", { v: `${k.pages.length} (${sizes(k.pages)})` }), L.R("Faili ar veco stilu", { v: String(k.list.length) }), L.R("Vecā stila vietas tagad", { v: String(k.hits) })])}${L.G("Darāmais", k.do.map((x) => L.R(x)))}${L.G("Pakas beigās dzēš", k.del.map((x) => L.R(x)))}${k.pages.map((s) => `<details class="pl"><summary><span>${esc(s.t)}</span><span class="v">${sz[s.size]}</span></summary><div class="info">${s.routes.map((r) => `<code>${esc(r)}</code>`).join("<br>")}<h3>Tagad</h3><ul>${s.now.map((x) => `<li>${esc(x)}</li>`).join("")}</ul><h3>Kas mainās</h3><ul>${s.ch.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>${s.mv?.length ? `<h3>Kur pārcelts</h3><ul>${s.mv.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>` : ""}<p style="margin-top:12px"><a class="btn sec" style="width:auto;display:inline-flex" href="${file(s)}#${s.id}">Atvērt maketu</a></p></div></details>`).join("")}`).join("")}</div>`, { css: plus + `.pl{background:var(--card);border-radius:12px;margin-bottom:8px}.pl summary{display:flex;justify-content:space-between;gap:12px;min-height:44px;padding:11px 16px;cursor:pointer;list-style:none;font-weight:600}.pl summary::-webkit-details-marker{display:none}.pl .v{color:var(--tx2);font-weight:400}.pl .info{padding:0 16px 16px}` });
const md = (x) => String(x).replace(/\|/g, "\\|"), cell = (l) => (l?.length ? l.map(md).join("<br>") : "-");
fs.writeFileSync(path.join(root, "docs/admin-ios-2-plans.md"), `# Admins kā iOS: viena sistēma visām lapām

Datums: 23.12.2026. Tikai maketi un plāns, admina kods nav mainīts. Ievieš pēc Nila «jā».

Maketi: atver [docs/maketi/admin-ios-2/index.html](maketi/admin-ios-2/index.html) pārlūkā (vai telefonā). Visi dati izdomāti.
Šo failu un HTML uzbūvē \`node docs/maketi/admin-ios-2/avots/build.mjs\`; ar roku nelabot. Būve apstājas, ja kādam \`app/admin/**\` maršrutam nav maketa vai saite nestrādā.

- ${pages.length} maršruta faili (lapas, ielāde, 404) kodā, visi piesaistīti ${all.length} maketu ekrāniem.
- Bāze: PR #1903 (audits un trīs maketi) un ieviestā pavadzīmju lapa \`components/admin/waybill-ios/\`.
- Neskarts: klienta PDF un atskaites, klienta piedāvājuma skats, A4 cenu lapa, servisa lapas druka.

## Pakas

| Paka | Maketi | Faili ar veco stilu | Vecā stila vietas tagad |
| --- | --- | --- | --- |
${PACKS.map((k) => `| ${k.n}. ${k.t} | ${k.pages.length} (${sizes(k.pages)}) | ${k.list.length} | ${k.hits} |`).join("\n")}

S - maina izskatu, loģika tā pati. M - sadaļas pārceltas uz lapām no apakšas. L - lapu pārkārto, sadala vairākos PR.
Pakas ar vairāk nekā 25 failiem pirms sākuma jāsaskaņo ar Nilu (\`docs/resursu-sadale.md\`).

Secība: 1. paka vienmēr pirmā, jo pārējās lieto tās komponentes. Pēc tam pakas ir neatkarīgas; 2. un 3. ir Nilam redzamākās.

### Kad paka ir gatava

1. Pakas pārbaude \`vecais-stils.mjs\` neatrod nevienu vietu. Tā ir grep pēc vecajām klasēm, mainīgajiem, ierakstītām krāsām, biezām kreisajām malām un sticky. Katrs admina fails pieder tieši vienai pakai, tāpēc jauns fails nevar palikt neievērots.
2. Katra poga no «Tagad» ir jaunajā lapā vai ailē «Kur pārcelts». Salīdzina ar [pogu sarakstu PR #1903](https://github.com/nilsvalainis/PROvin/pull/1903). IRISS lapām tāda saraksta vēl nav: to izveido pakas pirmajā solī, pirms maina kodu.
3. Ekrānattēli 320, 390 un 1280 px, gaišs un tumšs: nekas neiziet no ekrāna, mērķi vismaz 44 px.
4. Esošie testi, tsc un CI zaļi. Vecie CSS faili no saraksta izdzēsti tajā pašā PR.
5. Pakas pārbaude paliek CI, lai vecais stils neatgrieztos.

${PACKS.map((k) => `### ${k.n}. ${k.t}

${k.do.map((x) => `- ${x}`).join("\n")}
- Beigās dzēš: ${k.del.join("; ")}.

| Lapa | Kas ir tagad | Kas mainās | Kur pārcelts | Darbs |
| --- | --- | --- | --- | --- |
${k.pages.map((s) => `| ${md(s.t)}<br>${s.routes.map((r) => `\`${md(r)}\``).join("<br>")} | ${cell(s.now)} | ${cell(s.ch)} | ${cell(s.mv)} | ${s.size} |`).join("\n")}

\`\`\`bash
${cmd(k)}
\`\`\`
`).join("\n")}
Pārbaudes meklētais paraugs:

\`\`\`text
${PATTERN}
\`\`\`

## Maršruts -> makets

| Maršruts | Makets |
| --- | --- |
${pages.map((p) => `| \`${p}\` | ${cover.get(p).map((s) => `[${md(s.t)}](maketi/admin-ios-2/${file(s)}#${s.id})`).join(", ")} |`).join("\n")}

## Lēmumi Nilam

1. Vai šis izskats der visām lapām? Ja jā, sāk ar 1. paku.
2. Galvenā poga visur melna (tumšajā balta), zilās vairs nav. Der?
3. Pasūtījumu saraksts PRO grupās Kavē, Šodien, Vēlāk. Der?
4. IRISS sākums tāds pats kā PRO: darbi un sadaļas. Gredzeni paliek Pavadzīmēs, logrīki aiz «Pielāgot sākumu». Der?

## Nav pārbaudīts

- Īsts iPhone un Safari: maketi skatīti Chromium.
- Maketi rāda katras funkcijas vietu, nevis katru lauku. Garākajās formās (avotu bloki, Copilot, FLASH MAX, atmaksa, karte) daļa darbību maketā tikai paziņo, kas notiktu.
- Vecā stila vietas skaitītas pēc teksta parauga; tas ir apjoma mērs, nevis precīzs darba saraksts.
- Kas telefonā tagad ir paslēpts ar CSS, noteikts, lasot kodu. Pirms katras pakas pārbauda dzīvajā lapā.
`);

/* --- sākums --- */
const td = process.argv[2], prev = fs.existsSync(path.join(out, "index.html")) ? fs.readFileSync(path.join(out, "index.html"), "utf8") : "";
const thumb = (id) => { const f = td && path.join(td, id + ".webp"); if (f && fs.existsSync(f)) return "data:image/webp;base64," + fs.readFileSync(f).toString("base64"); return new RegExp(`data-thumb="${id}" src="([^"]+)"`).exec(prev)?.[1] ?? "data:image/gif;base64,R0lGODlhAQABAAAAACwAAAAAAQABAAA="; };
const cards = (l) => groups(l).map(([g, s]) => `<h3 class="gh" style="padding:0 0 8px">${esc(g)}</h3><div class="tg">${s.map((x) => `<a href="${file(x)}#${x.id}"><img alt="" loading="lazy" width="195" height="422" data-thumb="${x.id}" src="${thumb(x.id)}"><span>${esc(x.t)}</span></a>`).join("")}</div>`).join("");
const index = doc("Admins kā iOS: maketi", `<div class="wrap"><h1>Admins kā iOS</h1><p class="lead">Viena sistēma visām admina lapām telefonā un datorā. Atver jebkuru lapu un spied: rindas, pogas un lapas no apakšas strādā. Visi dati ir izdomāti.</p>${bar.replace('<a href="index.html">Visi maketi</a>', "")}<h2>PRO</h2>${cards(pro)}<h2>IRISS</h2>${cards(iriss)}</div>`, { css: plus + `.tg{display:grid;grid-template-columns:repeat(auto-fill,minmax(132px,1fr));gap:16px 12px;margin-bottom:24px}.tg a{min-width:0}.tg img{display:block;width:100%;height:auto;aspect-ratio:195/422;border-radius:14px;background:var(--card)}.tg span{display:block;font:500 var(--f4) var(--font);padding-top:6px;overflow-wrap:break-word}` });

const w = (f, h) => fs.writeFileSync(path.join(out, f), h);
w("pro.html", app(pro, "pro", "PRO maketi")); w("iriss.html", app(iriss, "ir", "IRISS maketi")); w("index.html", index); w("plans.html", plan);
w("sistema.html", doc("Dizaina sistēma", sistema(bar), { css: plus + sistema.css })); w("dators.html", doc("Dators: saraksts un detaļa", dators(), { css: dators.css, js: dators.js }));
console.log(`${all.length} ekrāni, ${pages.length} maršruti`, PACKS.map((k) => `${k.n}: ${k.pages.length} lapas, ${k.list.length} faili, ${k.hits} vietas`).join(" | "));
