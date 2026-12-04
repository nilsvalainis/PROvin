import { describe, expect, it } from "vitest";
import { ADMIN_RAW_UNPROCESSED_MAX_LEN } from "@/lib/admin-raw-field-limits";
import {
  benchmarkRegexPattern,
  evilInputForPattern,
  REGEX_EVIL_INPUT_LEN,
  REGEX_PERF_BUDGET_MS,
  REGEX_WORKER_HARD_TIMEOUT_MS,
} from "@/lib/regex-redos-audit-perf";
import {
  classifyRegexRisks,
  inventoryRiskyRegexes,
  scanServerRegexInventory,
  type ScannedRegex,
} from "@/lib/regex-redos-audit-static";
import { parseClaimRowsFromDenseText as parseDenseClaims } from "@/lib/claim-rows-parse";
import { sanitizeAdminRichHtml } from "@/lib/admin-rich-html-sanitize";
import { pdfTopSvgProblem } from "@/lib/pdf-report-top";

/**
 * Zināmo ReDoS parādu ID (perf > REGEX_PERF_BUDGET_MS vai strukturāls risks bez garuma gala).
 * Jauni ID jāpievieno masīvam un jāatjauno KNOWN_REDOS_DEBT_COUNT, pretējā gadījumā CI krīt.
 */
export const KNOWN_REDOS_DEBT_IDS = [
  "lib/csdd-ecsdd-pdf-normalize.ts:69:(\\d+(?:\\.\\d+)+\\.)([123])(?=[X]|\\.[X])",
  "lib/csdd-ecsdd-pdf-normalize.ts:72:(\\d+(?:\\.\\d+)+\\.)([123])(?=\\d\\.\\s?(?:til",
  "lib/csdd-paste-parse.ts:701:\\d+(?:\\.\\d+)+\\.[123]\\d\\.\\s?(?:tilts|ass)",
] as const;

export const KNOWN_REDOS_DEBT_COUNT = KNOWN_REDOS_DEBT_IDS.length;

type PerfDebt = {
  id: string;
  tier: "P1" | "P2";
  file: string;
  line: number;
  risks: string[];
  ms: number;
  timedOut: boolean;
  note: string;
};

/** Manuāli apstiprināti benchmark mērķi (papildina automātisko inventaru). */
const EXTRA_BENCHMARKS: { id: string; source: string; flags: string; tier: "P1" | "P2"; file: string; line: number }[] = [
  {
    id: "order-field-validation:email",
    source: String.raw`^[^\s@]+@[^\s@]+\.[^\s@]+$`,
    flags: "",
    tier: "P1",
    file: "lib/order-field-validation.ts",
    line: 154,
  },
  {
    id: "pdf-report-top:svg-token",
    source: String.raw`<!--[\s\S]*?-->|<!\[CDATA\[[\s\S]*?\]\]>|<\?[\s\S]*?\?>|<!DOCTYPE[^>]*>|<\/([\w:.-]+)\s*>|<([\w:.-]+)((?:\s+[\w:.-]+\s*=\s*(?:"[^"<]*"|'[^'<]*'))*)\s*(\/?)>`,
    flags: "gy",
    tier: "P2",
    file: "lib/pdf-report-top.ts",
    line: 393,
  },
  {
    id: "admin-rich-html:drop-content",
    source: String.raw`<(script|style)\b(?:"[^"]*"|'[^']*'|[^>"'])*>[\s\S]*?<\/\1\s*>`,
    flags: "gi",
    tier: "P2",
    file: "lib/admin-rich-html-sanitize.ts",
    line: 56,
  },
  {
    id: "claim-rows:dense-date-amount",
    source: String.raw`(\d{1,2}[./]\d{1,2}[./]\d{2,4}|\d{4}-\d{2}-\d{2})[\s\S]{0,260}?((?:\d{1,3}(?:[ \t]\d{3})+|\d{4,7})(?:[.,]\d{2})?)\s*(EUR|€)`,
    flags: "gi",
    tier: "P2",
    file: "lib/claim-rows-parse.ts",
    line: 104,
  },
];

const collectedDebts: PerfDebt[] = [];

type DebtBenchEntry = {
  id: string;
  tier: "P1" | "P2";
  file: string;
  line: number;
  source: string;
  risks?: ScannedRegex["risks"];
};

function recordDebt(entry: DebtBenchEntry, result: { ms: number; timedOut: boolean }, note: string): void {
  if (result.ms < REGEX_PERF_BUDGET_MS && !result.timedOut) return;
  collectedDebts.push({
    id: entry.id,
    tier: entry.tier,
    file: entry.file,
    line: entry.line,
    risks: entry.risks ?? classifyRegexRisks(entry.source),
    ms: result.ms,
    timedOut: result.timedOut,
    note,
  });
}

describe("regex ReDoS audits: statiskā inventarizācija", () => {
  const inventory = scanServerRegexInventory();

  it("atrodi ievērojamu skaitu regex servera kodā ar lietotāja/ārējo ievadi", () => {
    expect(inventory.length).toBeGreaterThan(80);
    const risky = inventoryRiskyRegexes(inventory);
    expect(risky.length).toBeGreaterThan(10);
  });

  it("bīstamo šablonu klasifikācija (ligzdoti kvantifikatori, [\s\S]*, dinamisks RegExp)", () => {
    expect(classifyRegexRisks("(a+)+")).toContain("nested_quantifier");
    expect(classifyRegexRisks("[\\s\\S]*")).toContain("unbounded_sstardot");
    expect(classifyRegexRisks("(?:a|a)*")).toContain("alternation_under_star");
    expect(classifyRegexRisks("foo.*bar")).toContain("greedy_dotstar");
    expect(classifyRegexRisks("safe", { dynamic: true })).toContain("dynamic_regexp");
  });

  it("ievada virsmas: VIN, PDF, izsoļu HTML, CSV", () => {
    const surfaces = new Set(inventory.flatMap((r) => r.surfaces));
    expect(surfaces.has("vin_plate")).toBe(true);
    expect(surfaces.has("pdf_text")).toBe(true);
    expect(surfaces.has("auction_html") || surfaces.has("listing_html")).toBe(true);
    expect(surfaces.has("csv_import")).toBe(true);
  });
});

describe.sequential("regex ReDoS audits: uzvedības / veiktspēja", { timeout: 20_000 }, () => {
  const inventory = inventoryRiskyRegexes(scanServerRegexInventory());
  const autoTargets = inventory.filter((r) => r.largeTextLikely || r.tier === "P1");

  it.each(autoTargets.map((t) => [t.id, t] as const))("auto risky %s < %sms vai ar garuma ierobežojumu", async (_id, target) => {
    const input = evilInputForPattern(target.source);
    const result = await benchmarkRegexPattern(target.source, target.flags, { input });
    expect(result.timedOut, "worker timeout").toBe(false);
    if (result.ms >= REGEX_PERF_BUDGET_MS) {
      recordDebt(target, result, "auto inventory benchmark");
    }
    expect(result.ms).toBeLessThan(REGEX_WORKER_HARD_TIMEOUT_MS);
  });

  it.each(EXTRA_BENCHMARKS.map((t) => [t.id, t] as const))("curated %s", async (_id, target) => {
    const input = evilInputForPattern(target.source);
    const result = await benchmarkRegexPattern(target.source, target.flags, { input });
    expect(result.timedOut, "worker timeout").toBe(false);
    if (result.ms >= REGEX_PERF_BUDGET_MS) {
      recordDebt(target, result, "curated benchmark");
    }
    expect(result.ms).toBeLessThan(REGEX_WORKER_HARD_TIMEOUT_MS);
  });

  it("claim-rows blīvs teksts respektē ADMIN_RAW_UNPROCESSED_MAX_LEN pirms regex", () => {
    const huge = `01.01.2020 ${"x".repeat(ADMIN_RAW_UNPROCESSED_MAX_LEN + 50_000)} 12 345 EUR`;
    const t0 = performance.now();
    parseDenseClaims(huge, "PDF tests");
    const ms = performance.now() - t0;
    expect(ms).toBeLessThan(REGEX_PERF_BUDGET_MS * 4);
  });

  it("admin HTML sanitize: 50k bez slēgšanas tagiem", async () => {
    const html = "<p>" + "a".repeat(REGEX_EVIL_INPUT_LEN) + "<script>" + "b".repeat(5000);
    const t0 = performance.now();
    sanitizeAdminRichHtml(html);
    const ms = performance.now() - t0;
    expect(ms).toBeLessThan(REGEX_PERF_BUDGET_MS * 5);
  });

  it("pdfTopSvgProblem: ļaunprātīgs SVG fragments", async () => {
    const svg = "<svg " + "<!--".repeat(200) + "a".repeat(10_000);
    const t0 = performance.now();
    pdfTopSvgProblem(svg);
    const ms = performance.now() - t0;
    expect(ms).toBeLessThan(REGEX_PERF_BUDGET_MS * 5);
  });
});

describe("regex ReDoS audits: zināmo trūkumu reģistrs", () => {
  it("zināmo parādu skaits un ID (jauni trūkumi krīt CI)", () => {
    const unique = [...new Map(collectedDebts.map((d) => [d.id, d])).values()];
    expect(unique.length).toBe(KNOWN_REDOS_DEBT_COUNT);
    expect(unique.map((d) => d.id).sort()).toEqual([...KNOWN_REDOS_DEBT_IDS].sort());
  });
});

it.todo(
  "[P2] lib/csdd-ecsdd-pdf-normalize.ts:69 - ligzdots (\\d+(?:\\.\\d+)+\\.)+ kvantifikators uz gara PDF teksta pārsniedz 200 ms",
);
it.todo(
  "[P2] lib/csdd-ecsdd-pdf-normalize.ts:72 - tāds pats ass/tilts šablons ar global flag - monitorēt ReDoS uz ļoti gariem ielīmējumiem",
);
it.todo("[P2] lib/csdd-paste-parse.ts:701 - GLUED_AXLE_DEFECT_IN_DESC_RE > 200 ms uz 50k simbolu ievades");