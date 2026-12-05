import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

const REPO_ROOT = join(import.meta.dirname, "..");
const ENV_EXAMPLE_PATH = join(REPO_ROOT, ".env.example");

const SCAN_DIRS = ["app", "components", "lib", "scripts"] as const;
const SCAN_FILES = ["middleware.ts", "next.config.ts"] as const;

/** Platformas / testa mainīgie: nav jāieraksta .env.example. */
const ENV_SYNC_EXCEPTIONS = new Set([
  "NODE_ENV",
  "VERCEL",
  "VERCEL_ENV",
  "VERCEL_URL",
  "VERCEL_REGION",
  "VERCEL_API_TOKEN",
  "VERCEL_TEAM_ID",
  "VERCEL_TOKEN",
  "CI",
  "VITEST",
  "VITEST_ALLOW_PROD_BLOB",
  "AWS_LAMBDA_FUNCTION_NAME",
  "NETLIFY",
  "NEXT_RUNTIME",
  "NEXT_PHASE",
  "TURBOPACK",
  "TIMING_REPORT",
  "KV_REST_API_URL",
  "KV_REST_API_TOKEN",
  // Skriptu / aģentu uztveršana (nav produkcijas Vercel env)
  "ARTIFACT_DIR",
  "SCREENSHOT_DIR",
  "CHROME_PATH",
  "PREVIEW_URL",
  "CAPTURE_BASE_URL",
  "RAIL_CAPTURE_OUT",
  "RAIL_MOCKUP_OUT",
  "TIMELINE_CAPTURE_OUT",
  "DEALER_INGEST_CAPTURE_OUT",
  "ADMIN_MOBILE_SHOT_DIR",
  "ADMIN_MOBILE_TEST_URL",
  "VENDOR_PDF_EVAL_DIR",
  "CAPTURE_DZ_LOGO_ARTIFACT",
  "CAPTURE_IRISS_M7B",
  "CAPTURE_IRISS_M7B_PROD",
  "PROVIN_DNA_SEARCH_HTML_OUT",
  "PROD_OFFER_URL",
  "ALLOW_ADMIN_MOBILE_SHELL_TEST",
  "IRISS_TTR_DIR",
  "IRISS_API_BASE",
  "IRISS_CANCEL_PROBE",
  "IRISS_WAYBILL_WORKER_LIVE",
  "IRISS_WAYBILL_REPLACE_STOP",
  "IRISS_CSDD_SYNC_PERIODIC",
  "IRISS_WAYBILL_WARM_BROWSER",
  "IRISS_WAYBILL_WARM_IDLE_MIN",
  "IRISS_WAYBILL_LEDGER_DIR",
  "IRISS_TTR_DATE_FORMAT",
  "IRISS_VPN_HOLD",
  "IRISS_VPN_HOLD_247",
  "IRISS_VPN_IDLE_MIN",
  // scripts/csdd-relay-server.mjs (Hetzner, ne Vercel)
  "CSDD_RELAY_HOST",
  "CSDD_RELAY_PORT",
  "CSDD_BASE_URL",
  "CSDD_CACHE_TTL_MS",
  "CSDD_MAX_PER_MINUTE",
  "CSDD_WS_USER",
  "CSDD_WS_PASSWORD",
]);

const ENV_NAME_PATTERNS: RegExp[] = [
  /process\.env\.([A-Z][A-Z0-9_]*)/g,
  /process\.env\[["']([A-Z][A-Z0-9_]*)["']\]/g,
  /(?:^|[^\w])env\.([A-Z][A-Z0-9_]{2,})/gm,
  /_ENV\s*=\s*["']([A-Z][A-Z0-9_]*)["']/g,
  /envKey:\s*["']([A-Z][A-Z0-9_]*)["']/g,
  /env(?:Int|Choice|Token|On|Flag|Num)\(\s*["']([A-Z][A-Z0-9_]*)["']/g,
  /stripePriceEnvKey:\s*["']([A-Z][A-Z0-9_]*)["']/g,
];

const SOURCE_EXTENSIONS = new Set([".ts", ".tsx", ".mjs", ".js"]);

function walkSourceFiles(dir: string, out: string[]): void {
  for (const name of readdirSync(dir)) {
    if (name === "node_modules" || name === ".next") continue;
    const full = join(dir, name);
    const st = statSync(full);
    if (st.isDirectory()) {
      walkSourceFiles(full, out);
      continue;
    }
    if (!SOURCE_EXTENSIONS.has(name.slice(name.lastIndexOf(".")))) continue;
    out.push(full);
  }
}

function collectRepoSourcePaths(): string[] {
  const paths: string[] = [];
  for (const dir of SCAN_DIRS) {
    const full = join(REPO_ROOT, dir);
    walkSourceFiles(full, paths);
  }
  for (const file of SCAN_FILES) {
    paths.push(join(REPO_ROOT, file));
  }
  return paths;
}

function collectEnvVarsFromSources(sourcePaths: string[]): { vars: Set<string>; bundledText: string } {
  const vars = new Set<string>();
  let bundledText = "";
  for (const filePath of sourcePaths) {
    const rel = relative(REPO_ROOT, filePath).replace(/\\/g, "/");
    if (rel.startsWith("relay/")) continue;
    const text = readFileSync(filePath, "utf8");
    bundledText += text;
    for (const pattern of ENV_NAME_PATTERNS) {
      pattern.lastIndex = 0;
      let m: RegExpExecArray | null;
      while ((m = pattern.exec(text)) !== null) {
        const name = m[1];
        if (name.length > 2 && name !== "NEXT_PUBLIC_") vars.add(name);
      }
    }
  }
  return { vars, bundledText };
}

function parseEnvExampleNames(exampleText: string): Set<string> {
  const names = new Set<string>();
  for (const line of exampleText.split(/\r?\n/)) {
    const trimmed = line.trim();
    const m = trimmed.match(/^#?\s*([A-Z][A-Z0-9_]*)=/);
    if (m) names.add(m[1]);
  }
  return names;
}

function isDocumentedInExample(name: string, exampleNames: Set<string>, bundledText: string): boolean {
  if (exampleNames.has(name)) return true;
  if (name.startsWith("COST_UNIT_USD_") && bundledText.includes("COST_UNIT_USD_${")) return true;
  return false;
}

describe("env example sync", () => {
  it("katram process.env mainīgajam repozitorijā ir .env.example ieraksts (izņemumi atļauti)", () => {
    const exampleText = readFileSync(ENV_EXAMPLE_PATH, "utf8");
    const exampleNames = parseEnvExampleNames(exampleText);
    const { vars: codeVars, bundledText } = collectEnvVarsFromSources(collectRepoSourcePaths());

    const missing: string[] = [];
    for (const name of [...codeVars].sort()) {
      if (ENV_SYNC_EXCEPTIONS.has(name)) continue;
      if (!isDocumentedInExample(name, exampleNames, bundledText)) missing.push(name);
    }

    expect(missing, `Trūkst .env.example: ${missing.join(", ")}`).toEqual([]);
  });
});