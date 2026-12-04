import { describe, expect, it } from "vitest";

/**
 * Reģistrs zināmajai vienlaicības parādā (sk. docs/audits/concurrency.md).
 * Katrs `it.todo` = viens atvērts atradums CC-00N.
 * Salabotajiem skat. atbilstošos `*.test.ts` (CC-001 invoice-counter, u.c.).
 */
export const CONCURRENCY_KNOWN_DEBT_COUNT = 9;

describe("concurrency known debt registry", () => {
  it("CONCURRENCY_KNOWN_DEBT_COUNT atbilst atvērto CC it.todo skaitam", () => {
    expect(CONCURRENCY_KNOWN_DEBT_COUNT).toBe(9);
  });

  it.todo("CC-006: lib/blog/view-store.ts - incrementBlogView bez CAS");
  it.todo("CC-007: lib/blog/comment-store.ts - appendBlogComment bez CAS");
  it.todo("CC-008: lib/business-poga-stats-store.ts - dienas statistikas zudums");
  it.todo("CC-012: app/api/checkout un partner/topup - Stripe sesija bez idempotences (lēmums Claude/Nils)");
  it.todo("CC-013: app/api/partner/orders - neobligāta Idempotency-Key (lēmums Claude/Nils)");
  it.todo("CC-014: app/api/operator-order - dubults manuālais pasūtījums");
  it.todo("CC-017: lib/iriss-pasutijumi-store.ts - list_rows indekss vs ieraksts");
  it.todo("CC-018: lib/b2b-demo-store.ts - procesa withLock bez starpinstancēm");
  it.todo("CC-020: lib/contradiction-feedback-store.ts - žurnāla append sacensība");
});