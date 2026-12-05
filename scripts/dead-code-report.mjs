/**
 * Mirušā koda atskaite: importu grafs (regex + @/ resolver), env, API atsauces.
 * Bez jaunām atkarībām — tikai Node.js.
 * node scripts/dead-code-report.mjs  →  .data/dead-code-report.json
 */
import fs from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const SCAN_DIRS = ["app", "components", "lib"];
const IGNORE_DIRS = new Set(["node_modules", ".next", ".git", "dist", "coverage", "relay", "social-banner"]);

/** @param {string} rel */
function fileSizeBytes(rel) {
  try {
    return fs.statSync(path.join(ROOT, rel)).size;
  } catch {
    return 0;
  }
}

/** @param {string} dir @param {string[]} out */
function walkTsFiles(dir, out, { tests = false } = {}) {
  const abs = path.join(ROOT, dir);
  if (!fs.existsSync(abs)) return out;
  for (const ent of fs.readdirSync(abs, { withFileTypes: true })) {
    if (ent.name.startsWith(".")) continue;
    const full = path.join(abs, ent.name);
    const rel = path.relative(ROOT, full).replace(/\\/g, "/");
    if (ent.isDirectory()) {
      if (IGNORE_DIRS.has(ent.name)) continue;
      walkTsFiles(rel, out, { tests });
    } else if (/\.(ts|tsx)$/.test(ent.name)) {
      if (!tests && /\.(test|spec)\.(ts|tsx)$/.test(ent.name)) continue;
      out.push(rel);
    }
  }
  return out;
}

function walkAllTsFiles() {
  /** @type {string[]} */
  const out = [];
  /** @param {string} dir */
  function walk(dir) {
    const abs = path.join(ROOT, dir);
    if (!fs.existsSync(abs)) return;
    for (const ent of fs.readdirSync(abs, { withFileTypes: true })) {
      if (dir === "." && ent.name === ".data") continue;
      const rel = dir === "." ? ent.name : `${dir}/${ent.name}`;
      if (ent.isDirectory()) {
        if (IGNORE_DIRS.has(ent.name)) continue;
        walk(rel);
      } else if (/\.(ts|tsx)$/.test(ent.name)) {
        out.push(rel);
      }
    }
  }
  walk(".");
  return out;
}

/** @param {string} rel */
function isTestFile(rel) {
  return /\.(test|spec)\.(ts|tsx)$/.test(rel) || rel.includes("__tests__/");
}

/** @param {string} rel */
function isNextEntryPoint(rel) {
  const nameNoExt = path.basename(rel).replace(/\.(tsx?)$/, "");
  const nextSpecial = new Set([
    "page",
    "layout",
    "route",
    "loading",
    "error",
    "not-found",
    "template",
    "default",
    "global-error",
    "opengraph-image",
    "twitter-image",
    "icon",
    "apple-icon",
    "sitemap",
    "robots",
    "manifest",
  ]);
  if (rel === "middleware.ts" || rel === "instrumentation.ts") return true;
  if (rel.startsWith("app/") && nextSpecial.has(nameNoExt)) return true;
  return false;
}

/** @param {string} withoutExt */
function resolveModulePath(withoutExt) {
  const norm = withoutExt.replace(/^\//, "").replace(/\\/g, "/");
  const candidates = [norm, `${norm}.ts`, `${norm}.tsx`, `${norm}/index.ts`, `${norm}/index.tsx`];
  for (const c of candidates) {
    const abs = path.join(ROOT, c);
    if (fs.existsSync(abs) && fs.statSync(abs).isFile()) return c;
  }
  return null;
}

/** @param {string} fromFile @param {string} spec */
function resolveSpec(fromFile, spec) {
  if (!spec || spec.startsWith("node:")) return null;
  if (spec.startsWith("@/")) return resolveModulePath(spec.slice(2));
  if (spec.startsWith(".")) {
    const dir = path.dirname(fromFile);
    const joined = path.normalize(path.join(dir, spec)).replace(/\\/g, "/");
    return resolveModulePath(joined);
  }
  return null;
}

const IMPORT_SPEC_RE =
  /(?:import|export)\s+(?:type\s+)?(?:[\w*{}\s,]+from\s+)?["']([^"']+)["']|import\s*\(\s*["']([^"']+)["']\s*\)/g;

/** @param {string} text */
function extractImportSpecs(text) {
  /** @type {string[]} */
  const specs = [];
  let m;
  IMPORT_SPEC_RE.lastIndex = 0;
  while ((m = IMPORT_SPEC_RE.exec(text))) {
    const s = m[1] ?? m[2];
    if (s) specs.push(s);
  }
  return specs;
}

const NAMED_IMPORT_RE = /import\s+(?:type\s+)?\{([^}]+)\}\s+from\s+["']([^"']+)["']/g;
const DEFAULT_IMPORT_RE = /import\s+(?!type)([\w$]+)\s+from\s+["']([^"']+)["']/g;
const NAMESPACE_IMPORT_RE = /import\s+\*\s+as\s+[\w$]+\s+from\s+["']([^"']+)["']/g;
const EXPORT_BRACE_RE = /export\s*\{([^}]+)\}/g;
const DEFAULT_EXPORT_RE = /export\s+default\s+/;

/** @param {string} text */
function extractExports(text) {
  /** @type {{ name: string; kind: string }[]} */
  const out = [];
  if (DEFAULT_EXPORT_RE.test(text)) out.push({ name: "default", kind: "default" });
  const patterns = [
    [/export\s+(?:async\s+)?function\s+([\w$]+)/g, "function"],
    [/export\s+const\s+([\w$]+)/g, "const"],
    [/export\s+class\s+([\w$]+)/g, "class"],
    [/export\s+type\s+([\w$]+)/g, "type"],
    [/export\s+interface\s+([\w$]+)/g, "interface"],
  ];
  for (const [re, kind] of patterns) {
    let m;
    re.lastIndex = 0;
    while ((m = re.exec(text))) {
      out.push({ name: m[1], kind });
    }
  }
  let bm;
  EXPORT_BRACE_RE.lastIndex = 0;
  while ((bm = EXPORT_BRACE_RE.exec(text))) {
    for (const part of bm[1].split(",")) {
      const name = part.trim().split(/\s+as\s+/).pop()?.trim();
      if (name && /^[\w$]+$/.test(name)) out.push({ name, kind: "named" });
    }
  }
  return out;
}

/** @param {string} text @param {string} fromFile */
function extractNamedImports(text, fromFile) {
  /** @type {Map<string, Set<string>>} */
  const byTarget = new Map();
  let m;
  NAMED_IMPORT_RE.lastIndex = 0;
  while ((m = NAMED_IMPORT_RE.exec(text))) {
    const names = m[1]
      .split(",")
      .map((s) => s.trim().split(/\s+as\s+/)[0].trim())
      .filter(Boolean);
    const target = resolveSpec(fromFile, m[2]);
    if (!target) continue;
    const set = byTarget.get(target) ?? new Set();
    for (const n of names) set.add(n);
    byTarget.set(target, set);
  }
  DEFAULT_IMPORT_RE.lastIndex = 0;
  while ((m = DEFAULT_IMPORT_RE.exec(text))) {
    if (m[1] === "type") continue;
    const target = resolveSpec(fromFile, m[2]);
    if (!target) continue;
    const set = byTarget.get(target) ?? new Set();
    set.add("default");
    byTarget.set(target, set);
  }
  NAMESPACE_IMPORT_RE.lastIndex = 0;
  while ((m = NAMESPACE_IMPORT_RE.exec(text))) {
    const target = resolveSpec(fromFile, m[1]);
    if (!target) continue;
    const set = byTarget.get(target) ?? new Set();
    set.add("*");
    byTarget.set(target, set);
  }
  return byTarget;
}

/** @param {string} text */
function collectProcessEnvFromText(text) {
  const names = new Set();
  const re = /process\.env\.([A-Z][A-Z0-9_]*)/g;
  const re2 = /process\.env\[["'`]([A-Z][A-Z0-9_]+)["'`]\]/g;
  let m;
  while ((m = re.exec(text))) names.add(m[1]);
  while ((m = re2.exec(text))) names.add(m[1]);
  return names;
}

function loadEnvExampleNames() {
  const p = path.join(ROOT, ".env.example");
  if (!fs.existsSync(p)) return new Set();
  const names = new Set();
  for (const line of fs.readFileSync(p, "utf8").split("\n")) {
    const t = line.trim();
    const m = /^([A-Za-z_][A-Za-z0-9_]*)/.exec(t);
    if (m && !t.startsWith("#")) names.add(m[1]);
    const commented = /^#\s*([A-Za-z_][A-Za-z0-9_]*)\s*=/.exec(t);
    if (commented) names.add(commented[1]);
  }
  return names;
}

function loadVercelCronPaths() {
  const p = path.join(ROOT, "vercel.json");
  if (!fs.existsSync(p)) return new Set();
  const j = JSON.parse(fs.readFileSync(p, "utf8"));
  /** @type {Set<string>} */
  const paths = new Set();
  for (const c of j.crons ?? []) {
    if (c.path) paths.add(c.path.replace(/^\//, ""));
  }
  return paths;
}

/** @param {string} rel */
function apiRouteToUrlPath(rel) {
  const m = /^app\/(.+)\/route\.tsx?$/.exec(rel);
  return m ? m[1] : null;
}

function readText(rel) {
  try {
    return fs.readFileSync(path.join(ROOT, rel), "utf8");
  } catch {
    return "";
  }
}

/** Vitest / config faili, kas norāda uz ceļiem bez importa */
function collectConfigReferencedPaths() {
  /** @type {Set<string>} */
  const refs = new Set();
  for (const cfg of ["vitest.config.ts", "next.config.ts", "playwright.config.ts"]) {
    const text = readText(cfg);
    if (!text) continue;
    const strRe = /["']((?:@\/[^"']+|\.\/[^"']+|lib\/[^"']+))["']/g;
    let m;
    while ((m = strRe.exec(text))) {
      const spec = m[1];
      let target = null;
      if (spec.startsWith("@/")) target = resolveModulePath(spec.slice(2));
      else if (spec.startsWith("lib/")) target = resolveModulePath(spec);
      else target = resolveSpec(cfg, spec);
      if (target) refs.add(target);
    }
  }
  return refs;
}

function main() {
  const scanTargets = [];
  for (const d of SCAN_DIRS) walkTsFiles(d, scanTargets);
  const allFiles = walkAllTsFiles();

  /** @type {Map<string, Set<string>>} */
  const importers = new Map();
  /** @type {Map<string, { exports: {name:string,kind:string}[] }>} */
  const fileMeta = new Map();
  /** @type {Map<string, Set<string>>} */
  const importUsageByTarget = new Map();

  const configRefs = collectConfigReferencedPaths();

  for (const rel of allFiles) {
    importers.set(rel, new Set());
  }
  for (const ref of configRefs) {
    importers.get(ref)?.add("vitest.config.ts (setup)");
  }

  for (const rel of allFiles) {
    const text = readText(rel);
    fileMeta.set(rel, { exports: extractExports(text) });

    for (const spec of extractImportSpecs(text)) {
      const target = resolveSpec(rel, spec);
      if (target) importers.get(target)?.add(rel);
    }

    for (const [target, names] of extractNamedImports(text, rel)) {
      const usage = importUsageByTarget.get(target) ?? new Set();
      for (const n of names) usage.add(n);
      importUsageByTarget.set(target, usage);
    }
  }

  /** @type {{ file: string; bytes: number; confidence: string; note: string }[]} */
  const orphans = [];
  for (const rel of scanTargets) {
    if (isNextEntryPoint(rel)) continue;
    const imps = importers.get(rel) ?? new Set();
    const cleanImps = [...imps].map((i) => i.replace(/ \(dynamic\)$/, ""));
    const prodImps = cleanImps.filter((i) => !isTestFile(i));
    if (imps.size === 0) {
      orphans.push({
        file: rel,
        bytes: fileSizeBytes(rel),
        confidence: "droši",
        note: "Nav importētāju visā repozitorijā",
      });
    } else if (prodImps.length === 0) {
      orphans.push({
        file: rel,
        bytes: fileSizeBytes(rel),
        confidence: "jāpārbauda",
        note: `Tikai testi (${cleanImps.slice(0, 4).join(", ")})`,
      });
    }
  }

  /** @type {{ file: string; export: string; kind: string; confidence: string; note: string }[]} */
  const unusedExports = [];
  for (const rel of scanTargets) {
    if (isNextEntryPoint(rel)) continue;
    const meta = fileMeta.get(rel);
    if (!meta?.exports.length) continue;
    const used = importUsageByTarget.get(rel) ?? new Set();
    if (used.has("*")) continue;
    for (const ex of meta.exports) {
      if (ex.name === "default" && used.has("default")) continue;
      if (used.has(ex.name)) continue;
      const kindType = ex.kind === "type" || ex.kind === "interface";
      const imps = importers.get(rel) ?? new Set();
      unusedExports.push({
        file: rel,
        export: ex.name,
        kind: ex.kind,
        confidence: kindType ? "jāpārbauda" : imps.size === 0 ? "droši" : "jāpārbauda",
        note: kindType
          ? "Tips; iespējams import type"
          : imps.size
            ? "Fails importēts, šis eksports nē"
            : "Fails nav importēts",
      });
    }
  }

  const envInCode = new Set();
  for (const rel of allFiles) {
    for (const n of collectProcessEnvFromText(readText(rel))) envInCode.add(n);
  }
  const scriptsDir = path.join(ROOT, "scripts");
  if (fs.existsSync(scriptsDir)) {
    for (const ent of fs.readdirSync(scriptsDir)) {
      if (!/\.(mjs|js|cjs|ts|tsx)$/.test(ent)) continue;
      for (const n of collectProcessEnvFromText(readText(`scripts/${ent}`))) envInCode.add(n);
    }
  }
  for (const extra of ["next.config.ts", "middleware.ts"]) {
    for (const n of collectProcessEnvFromText(readText(extra))) envInCode.add(n);
  }

  const envExample = loadEnvExampleNames();
  const inCodeNotExample = [...envInCode].filter((n) => !envExample.has(n)).sort();
  const inExampleNotCode = [...envExample].filter((n) => !envInCode.has(n)).sort();

  const apiRoutes = allFiles.filter((f) => /^app\/api\/.+\/route\.tsx?$/.test(f));
  const cronPaths = loadVercelCronPaths();
  const haystackParts = [];
  for (const rel of allFiles) {
    if (rel.startsWith("app/api/")) continue;
    haystackParts.push(readText(rel));
  }
  for (const rel of allFiles) {
    if (!isTestFile(rel)) continue;
    haystackParts.push(readText(rel));
  }
  if (fs.existsSync(scriptsDir)) {
    for (const ent of fs.readdirSync(scriptsDir)) {
      if (/\.(mjs|js|ts|tsx|json)$/.test(ent)) haystackParts.push(readText(`scripts/${ent}`));
    }
  }
  haystackParts.push(readText("vercel.json"));
  const haystack = haystackParts.join("\n");

  /** @type {{ file: string; path: string; confidence: string; note: string }[]} */
  const apiUnreferenced = [];
  for (const rel of apiRoutes) {
    const urlPath = apiRouteToUrlPath(rel);
    if (!urlPath) continue;
    const withSlash = `/${urlPath}`;
    const inCron = cronPaths.has(urlPath);
    const leaf = urlPath.split("/").pop() ?? "";
    const found =
      haystack.includes(withSlash) ||
      haystack.includes(urlPath) ||
      (leaf.length > 3 && haystack.includes(leaf) && haystack.includes("/api/"));
    if (!found) {
      apiUnreferenced.push({
        file: rel,
        path: withSlash,
        confidence: inCron ? "jāpārbauda" : "jāpārbauda",
        note: inCron ? "Tikai Vercel cron" : "Nav teksta atsauces kodā/scripts",
      });
    }
  }

  const report = {
    generatedAt: new Date().toISOString(),
    counts: {
      orphanFiles: orphans.length,
      orphanFilesDrosi: orphans.filter((o) => o.confidence === "droši").length,
      unusedExports: unusedExports.length,
      unusedExportsDrosi: unusedExports.filter((e) => e.confidence === "droši").length,
      envInCodeNotExample: inCodeNotExample.length,
      envExampleNotCode: inExampleNotCode.length,
      apiNoTextRef: apiUnreferenced.length,
    },
    orphans,
    unusedExports,
    env: { inCodeNotExample, inExampleNotCode },
    apiUnreferenced,
  };

  const outDir = path.join(ROOT, ".data");
  fs.mkdirSync(outDir, { recursive: true });
  const outPath = path.join(outDir, "dead-code-report.json");
  fs.writeFileSync(outPath, JSON.stringify(report, null, 2));
  const mdPath = path.join(ROOT, "docs/mirusais-kods-2026-12.md");
  fs.writeFileSync(mdPath, formatMarkdownReport(report));
  console.log(JSON.stringify(report.counts, null, 2));
  console.log(`Wrote ${outPath}`);
  console.log(`Wrote ${mdPath}`);
}

/** @param {typeof report} report */
function formatMarkdownReport(report) {
  const kb = (bytes) => `${(bytes / 1024).toFixed(1)} KiB`;
  const esc = (s) => String(s).replace(/\|/g, "\\|");
  const table = (headers, rows) => {
    const lines = [
      `| ${headers.join(" | ")} |`,
      `| ${headers.map(() => "---").join(" | ")} |`,
    ];
    for (const row of rows) lines.push(`| ${row.map(esc).join(" | ")} |`);
    return lines.join("\n");
  };
  const topOrphans = report.orphans
    .filter((o) => o.confidence === "droši")
    .sort((a, b) => b.bytes - a.bytes)
    .slice(0, 20);
  const orphanTest = report.orphans.filter((o) => o.confidence === "jāpārbauda");
  const exportDrosi = report.unusedExports
    .filter((e) => e.confidence === "droši" && e.kind !== "type" && e.kind !== "interface")
    .slice(0, 40);
  const date = report.generatedAt.slice(0, 10);
  return `# Mirušā koda atskaite (2026-12)

Ģenerēts: ${date} ar \`node scripts/dead-code-report.mjs\`. **Nekas nav dzēsts** - tikai izpēte pirms Nila/Claude lēmuma.

## Kopsavilkums

| Kategorija | Skaits | Piezīme |
| --- | ---: | --- |
| (a) Orķāna faili \`app/\`, \`components/\`, \`lib/\` | ${report.counts.orphanFiles} | ${report.counts.orphanFilesDrosi} ar pārliecību **droši** |
| (a) Tikai testi importē | ${orphanTest.length} | **jāpārbauda** |
| (b) Neizmantoti eksporti (heuristika) | ${report.counts.unusedExports} | ${report.counts.unusedExportsDrosi} **droši** (bez \`import *\` mērķiem) |
| (c) \`process.env\` kodā, nav \`.env.example\` | ${report.counts.envInCodeNotExample} | tikai nosaukumi |
| (c) \`.env.example\`, nav lasījuma kodā/scripts | ${report.counts.envExampleNotCode} | var būt dokumentācija / rezerve |
| (d) API \`route.ts\` bez teksta atsauces | ${report.counts.apiNoTextRef} | nav cron vai fetch virknes |

## Metode un ierobežojumi

- Importu grafs: statiskie \`import\` / \`export from\` / \`import()\` virknes, ceļš \`@/*\` no \`tsconfig\`.
- **Nav** pilnas TypeScript programmas analīzes; iespējami apmēram 5-15 % nepatiesi pozitīvi/negatīvi.
- Next.js ieejas punkti izslēgti: \`page\`, \`layout\`, \`route\`, \`middleware\`, u. c.
- \`vitest.config.ts\` \`setupFiles\` uzskatīti par „importētājiem”.
- Eksporti: \`import * as\` uzskata moduli par „visi lietoti”.
- API: meklē \`/api/...\`, bāzes ceļu un (\`leaf\` + \`/api/\`) kodā, testos un \`scripts/\`; \`vercel.json\` crons atsevišķi.

## (a) Top 20 faili - droši orķāni (pēc izmēra)

${table(
  ["Fails", "Izmērs", "Piezīme"],
  topOrphans.map((o) => [`\`${o.file}\``, kb(o.bytes), o.note]),
)}

## (a) Orķāni - jāpārbauda (tikai testi)

${orphanTest.length ? table(["Fails", "Izmērs", "Piezīme"], orphanTest.map((o) => [`\`${o.file}\``, kb(o.bytes), o.note])) : "_Nav._"}

## (b) Neizmantoti eksporti (izlase, droši)

Pilns saraksts JSON: \`.data/dead-code-report.json\` (nav git).

${exportDrosi.length ? table(["Fails", "Eksports", "Veids"], exportDrosi.map((e) => [`\`${e.file}\``, e.export, e.kind])) : "_Nav drošu eksportu ārpus tipiem._"}

## (c) Env: kodā lasīts, nav \`.env.example\`

${report.env.inCodeNotExample.length ? table(["Mainīgais", "Pārliecība"], report.env.inCodeNotExample.map((n) => [`\`${n}\``, n.startsWith("VERCEL") || n === "NODE_ENV" || n === "CI" ? "jāpārbauda (platforma)" : "jāpārbauda"])) : "_Nav._"}

## (c) Env: \`.env.example\`, nav lasījuma kodā/scripts

${report.env.inExampleNotCode.length ? table(["Mainīgais", "Pārliecība"], report.env.inExampleNotCode.map((n) => [`\`${n}\``, "jāpārbauda (dokumentācija / rezerve)"])) : "_Nav._"}

## (d) API maršruti bez acīgas atsauces kodā

${report.apiUnreferenced.length ? table(["Ceļš", "Fails", "Piezīme"], report.apiUnreferenced.map((a) => [`\`${a.path}\``, `\`${a.file}\``, a.note])) : "_Nav._"}

## Riski pirms dzēšanas

1. **Dinamiska maršrutu salikšana** - \`fetch(\`/api/\${segment}\`)\` var neatspoguļoties teksta meklēšanā; API saraksts (d) ir konservatīvs.
2. **Ārējie izsaukumi** - cron ārpus \`vercel.json\`, Vercel integrācijas, partneru webhooki, mobilās aplikācijas.
3. **Barrel faili** - \`export { X } from\` var maskēt tiešu importu; pirms dzēšanas pārbaudīt re-export ķēdes.
4. **Nākotnes UI** - orķāni \`components/*\` var būt sagatavoti maketiem (piem. \`CompanyLegal*\`) pat ja šobrīd neko neimportē.
5. **Tikai testos** - produkcijas kods var būt miris, bet testi vēl sedz specifikāciju; dzēšot failu, jāsaskaņo ar testiem.
6. **\`.env.example\`** - mainīgais tikai dokumentācijā var joprojām būt vajadzīgs jaunām funkcijām.

## Ieteicamā nākamā darbība

1. Nila/Claude apstiprinājums prioritāšu sarakstam (sākt ar lielākajiem **droši** orķāņiem \`components/\`).
2. API (d): manuāli pārbaudīt 2-3 maršrutus ar \`rg\` pēc pēdējā segmenta un admin UI plūsmām.
3. Pēc dzēšanas lēmuma - atsevišķs PR ar testiem un bez šīs atskaites auto-dzēšanas.
`;
}

main();