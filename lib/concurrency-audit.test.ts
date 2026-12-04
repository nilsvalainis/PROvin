import { describe, expect, it } from "vitest";

/**
 * Reģistrs zināmajai vienlaicības parādā (sk. docs/audits/concurrency.md).
 * Katrs `it.todo` = viens atradums CC-00N, kam vēl nav CI aizsardzības / labojuma.
 * Kad risks novērsts, aizstāt ar īstu testu un samazināt CONCURRENCY_KNOWN_DEBT_COUNT.
 */
export const CONCURRENCY_KNOWN_DEBT_COUNT = 20;

describe("concurrency known debt registry", () => {
  it("CONCURRENCY_KNOWN_DEBT_COUNT atbilst CC-001…CC-020 skaitam dokumentā", () => {
    expect(CONCURRENCY_KNOWN_DEBT_COUNT).toBe(20);
  });

  it.todo("CC-001: lib/invoice-counter.ts - gada secība Blob bez ifMatch (dublikāta rēķina numurs)");
  it.todo("CC-002: lib/pkd-commission-invoice-store.ts - createNextPkdCommissionInvoiceDraft sacensība");
  it.todo("CC-003: lib/admin-manual-orders.ts - manual_orders_index read-modify-write");
  it.todo("CC-004: lib/admin-stripe-paid-index.ts - apmaksāto indeksa pārrakstīšana");
  it.todo("CC-005: lib/listing-peek-store.ts - createListingPeek kopīgais index.json");
  it.todo("CC-006: lib/blog/view-store.ts - incrementBlogView bez CAS");
  it.todo("CC-007: lib/blog/comment-store.ts - appendBlogComment bez CAS");
  it.todo("CC-008: lib/business-poga-stats-store.ts - dienas statistikas zudums");
  it.todo("CC-009: lib/cron-notify-dedupe-store.ts - cron dedupe pārrakstīšana");
  it.todo("CC-010: lib/quick-eval-store.ts - updateQuickEval bez ETag");
  it.todo("CC-011: app/api/admin/order-draft/seed-from-stripe - PATCH bez expectedWorkspaceRevision");
  it.todo("CC-012: app/api/checkout un partner/topup - Stripe sesija bez idempotences");
  it.todo("CC-013: app/api/partner/orders - neobligāta Idempotency-Key");
  it.todo("CC-014: app/api/operator-order - dubults manuālais pasūtījums");
  it.todo("CC-015: cron dealer-data-sweep / csdd-paid-auto pārklāšanās (maxDuration)");
  it.todo("CC-016: lib/marketplace/load.ts - listings.json sacensība");
  it.todo("CC-017: lib/iriss-pasutijumi-store.ts - list_rows indekss vs ieraksts");
  it.todo("CC-018: lib/b2b-demo-store.ts - procesa withLock bez starpinstancēm");
  it.todo("CC-019: app/api/admin/source-block-photo - Promise.all dzēšanā daļēja neveiksme");
  it.todo("CC-020: lib/contradiction-feedback-store.ts - žurnāla append sacensība");
});