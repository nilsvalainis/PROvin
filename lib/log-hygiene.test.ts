import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { LOG_HYGIENE_KNOWN_DEBT, LOG_HYGIENE_KNOWN_DEBT_KEYS } from "@/lib/log-hygiene-known-debt";
import {
  LOG_REDACT_HELPERS,
  analyzeLogCall,
  diffViolations,
  extractConsoleCalls,
  scanRepoDirs,
  violationKey,
} from "@/lib/log-hygiene-scan";

const REPO_ROOT = path.join(import.meta.dirname, "..");

describe("log-hygiene: statiskais skenējums app/ un lib/", () => {
  it("atrasto pārkāpumu kopa sakrīt ar zināmo parādu sarakstu (jauni = CI sarkans)", () => {
    const found = scanRepoDirs(REPO_ROOT, ["app", "lib"]);
    const foundKeys = new Set(found.map((f) => violationKey(f)));
    expect(foundKeys).toEqual(LOG_HYGIENE_KNOWN_DEBT_KEYS);
    const { newViolations, resolved } = diffViolations(found, LOG_HYGIENE_KNOWN_DEBT);
    expect(newViolations, `jauni log-hygiene pārkāpumi: ${newViolations.map(violationKey).join(", ")}`).toEqual([]);
    expect(resolved, `noņemt no parāda saraksta: ${resolved.join(", ")}`).toEqual([]);
  });

  it("analīze: tiešs e-pasts un personas kods logā tiek atpazīts", () => {
    const v = analyzeLogCall(
      "lib/example.ts",
      1,
      'console.log("kļūda", { email: "test@example.com", kods: "010101-12345" });',
    );
    expect(v.map((x) => x.kind)).toContain("literal-email");
    expect(v.map((x) => x.kind)).toContain("literal-personal-code");
    expect(v.map((x) => x.kind)).toContain("log-email-field");
  });

  it("analīze: redact helper apvalkā netiek flagots", () => {
    const v = analyzeLogCall("lib/captcha-solver.ts", 1, 'console.warn("[capsolver]", redactProxySecrets(lastReason));');
    expect(v).toEqual([]);
  });
});

describe("log-hygiene: kopīgie maskēšanas helperi", () => {
  it("projektā ir dokumentēti redact/mask helperi un captcha žurnāli tos lieto", () => {
    expect(LOG_REDACT_HELPERS.length).toBeGreaterThan(5);
    const captcha = fs.readFileSync(path.join(REPO_ROOT, "lib/captcha-solver.ts"), "utf8");
    expect(captcha).toContain("export function redactProxySecrets");
    expect(captcha).toMatch(/console\.warn\([^)]*redactProxySecrets/);
    const aiCtx = fs.readFileSync(path.join(REPO_ROOT, "lib/admin-ai-order-context.ts"), "utf8");
    expect(aiCtx).toContain("export function redactContactDataForAi");
    const vinLog = fs.readFileSync(path.join(REPO_ROOT, "lib/vin-scan/browser-import-log.ts"), "utf8");
    expect(vinLog).toContain("logVinScanBrowserImport");
    expect(vinLog).not.toMatch(/console\.\w+\([^)]*\bhtml\b/);
  });
});

/** Zināmais parāds: produkcijas labojumi atsevišķā PR (šis uzdevums tikai testi + saraksts). */
describe("log-hygiene: zināmais parāds (it.todo)", () => {
  const p1 = LOG_HYGIENE_KNOWN_DEBT.filter((d) => d.severity === "P1");
  for (const d of p1) {
    it.todo(`${d.severity} ${violationKey(d)} - ${d.note}`);
  }

  it("P1 kopskaits dokumentēts", () => {
    expect(p1.length).toBeGreaterThan(0);
    expect(p1.some((d) => d.file.includes("provin-select-consultation"))).toBe(true);
    expect(p1.some((d) => d.file.includes("partner/lead"))).toBe(true);
    expect(p1.some((d) => d.file.includes("checkout"))).toBe(true);
  });
});

describe("log-hygiene: extractConsoleCalls", () => {
  it("vairākrindu console.error tiek savākts vienā izsaukumā", () => {
    const src = `async function x() {
  console.error(
    "[tag]",
    { sessionId: "cs_x" },
    e,
  );
}`;
    const calls = extractConsoleCalls(src);
    expect(calls).toHaveLength(1);
    expect(calls[0].line).toBe(2);
    expect(analyzeLogCall("f.ts", 2, calls[0].text).map((v) => v.kind)).toContain("raw-error-object");
  });
});