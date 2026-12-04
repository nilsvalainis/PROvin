#!/usr/bin/env node
/**
 * Klienta PDF HTML (LV) pārbaude VISIEM prod pasūtījumu melnrakstiem - tikai lasot, bez AI (04.12, Nils).
 * Ķer: avotu starpnieku nosaukumus/saites, angļu tekstu LV atskaitē, «Nav datu» ar fona čipu u.c. (sk. lib/client-report-pdf-lint.ts).
 *
 * Lietošana (naktī / pēc labojumiem):
 *   node scripts/pdf-lint-prod.mjs [izvades_mape]
 * Prasa Playwright storageState ar admin sesiju: PDF_LINT_PROD_STATE=/ceļš/prod-state.json
 * Eksports (orderDrafts) tiek saglabāts TIKAI uz pagaidu failu un beigās dzēsts; rezultāts - izvades mapē (pēc noklusējuma $TMPDIR/pdf-lint-prod),
 * repo nekādi dati netiek ierakstīti. Bez PDF_LINT_PROD_DATA skripts pats lejupielādē eksportu (GET /api/admin/orders/export?format=json).
 */
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const outDir = path.resolve(process.argv[2] ?? path.join(process.env.TMPDIR ?? os.tmpdir(), "pdf-lint-prod"));
fs.mkdirSync(outDir, { recursive: true });

let dataFile = process.env.PDF_LINT_PROD_DATA ?? "";
let tempData = false;
if (!dataFile) {
  const state = process.env.PDF_LINT_PROD_STATE;
  if (!state) {
    console.error("Norādi PDF_LINT_PROD_STATE (Playwright storageState) vai PDF_LINT_PROD_DATA (eksporta JSON).");
    process.exit(2);
  }
  const { request } = await import("playwright");
  const ctx = await request.newContext({ storageState: state, baseURL: "https://www.provin.lv", timeout: 180000 });
  const res = await ctx.get("/api/admin/orders/export?format=json");
  if (res.status() !== 200) {
    console.error(`Eksports neizdevās: HTTP ${res.status()}`);
    process.exit(2);
  }
  dataFile = path.join(outDir, `.export-${process.pid}.json`);
  fs.writeFileSync(dataFile, await res.body(), { mode: 0o600 });
  tempData = true;
}

const outFile = path.join(outDir, "findings.json");
const run = spawnSync("npx", ["vitest", "run", "lib/pdf-lint-prod.harness.test.ts"], {
  cwd: root,
  stdio: "inherit",
  env: { ...process.env, PDF_LINT_PROD_DATA: dataFile, PDF_LINT_PROD_OUT: outFile, NODE_OPTIONS: process.env.NODE_OPTIONS ?? "--max-old-space-size=1536" },
});
if (tempData) fs.rmSync(dataFile, { force: true });
if (run.status !== 0 || !fs.existsSync(outFile)) process.exit(run.status ?? 1);

const rows = JSON.parse(fs.readFileSync(outFile, "utf8"));
const byRule = {};
const phrases = {};
let withFindings = 0;
for (const o of rows) {
  if (o.findings.length) withFindings++;
  for (const f of o.findings) {
    byRule[f.rule] = (byRule[f.rule] ?? 0) + 1;
    if (["source-leak", "english-text", "nodata-chip"].includes(f.rule)) {
      const k = `${f.rule}: ${f.text.slice(0, 90)}`;
      phrases[k] = (phrases[k] ?? 0) + 1;
    }
  }
}
const top = Object.entries(phrases).sort((a, b) => b[1] - a[1]).slice(0, 25);
console.log(`Pasūtījumi: ${rows.length}, ar atradumiem: ${withFindings}`);
console.log("Pa noteikumiem:", byRule);
for (const [k, v] of top) console.log(`${v}  ${k}`);
console.log(`Pilns saraksts: ${outFile}`);
