/**
 * Vitest komplekta veselības audits (2026-12-04).
 * Faktiskie secinājumi: docs/audits/test-suite-health.md
 * Šeit tikai reģistrēta atlikušā tehniskā parāda saraksts (it.todo).
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

/** Jāsakrīt ar it.todo skaitu šajā failā (bez smoke testa). */
export const TEST_HEALTH_KNOWN_DEBT_COUNT = 9;

describe("test suite health audit (known debt)", () => {
  it("TEST_HEALTH_KNOWN_DEBT_COUNT atbilst it.todo skaitam failā", () => {
    const src = readFileSync(path.join(__dirname, "test-suite-health-audit.test.ts"), "utf8");
    const todoCount = (src.match(/\bit\.todo\s*\(/g) ?? []).length;
    expect(todoCount).toBe(TEST_HEALTH_KNOWN_DEBT_COUNT);
  });

  it.todo(
    "lēmums Claude/Nils: vai CI / lokāli obligāti palaist vitest ar --sequence.shuffle (P1 izolācija labota 2026-12-04)",
  );

  it.todo(
    "lēmums Claude/Nils: vitest fileParallelism / pool (threads vs forks) un vai mock-smagajiem failiem vajag atsevišķu poolOptions.isolate",
  );

  it.todo(
    "P2: lib/mileage-etalons.regression.test.ts - ~10.6 s kopā (liels lasāms fixtures komplekts); sadalīt vai poolAtsevišķi",
  );

  it.todo(
    "P2: lib/iriss-listing-match-discover-equivalence.test.ts - līdz 3.5 s vienā testā (300-600 transportlīdzekļu + pasūtījumi); samazināt N vai cache fixture",
  );

  it.todo(
    "P2: lib/report-pdf-server-retry.test.ts / client-report PDF lint - Chromium/PDF ģenerācija >1 s; dokumentēt kā integrācijas līmeni",
  );

  it.todo(
    "P2: lib/carvertical-purchase.test.ts - globalThis.fetch spy bez vienota afterEach restore visos darbiniekos",
  );

  it.todo(
    "P3: ~97 testu faili ar Date.now() vai new Date() bez vi.useFakeTimers / fiksēta ISO (TZ skrējiena risks)",
  );

  it.todo(
    "P3: 37 vienādi testu virsraksti dažādos failos (galvenokārt autodna-auto vs carvertical-auto spekulārā simetrija) - apzināti, bet apgrūtina JSON atskaites",
  );

  it.todo(
    "P3: 9 skipIf integrācijas testi (live PDF / CSDD fixtures) - dokumentēt fixture ceļus docs/audits, lai nav «klusas» izlaišanas",
  );
});