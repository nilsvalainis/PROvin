import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@vercel/blob", async () => (await import("@/lib/test-fake-blob")).fakeBlobModule);

import { fakeBlob } from "@/lib/test-fake-blob";
import {
  readStripePaidIndex,
  shouldRefreshStripePaidIndexInBackground,
  upsertStripePaidIndexRow,
  writeStripePaidIndex,
} from "@/lib/admin-stripe-paid-index";

const FILE = "admin-order-drafts/admin-stripe-paid-index.json";
const row = (id: string, extra: object = {}) => ({
  id,
  created: 1_766_000_000,
  amountTotal: 9998,
  currency: "EUR",
  paymentStatus: "paid" as const,
  customerEmail: null,
  vin: null,
  ...extra,
});
const urgent = { deadlineIso: "2026-12-23T18:00:00.000Z", priceCents: 1999 };

beforeEach(() => {
  fakeBlob.reset();
  vi.stubEnv("VERCEL", "1");
  vi.stubEnv("BLOB_READ_WRITE_TOKEN", "test-token");
  vi.stubEnv("ADMIN_ORDER_DRAFT_BLOB_PREFIX", "admin-order-drafts");
  vi.stubEnv("ADMIN_ORDER_DRAFT_DIR", "off");
});
afterEach(() => vi.unstubAllEnvs());

describe("samaksāto pasūtījumu indekss: «Steidzami»", () => {
  it("lasot un pēc cita pasūtījuma webhook raksta `urgent` paliek", async () => {
    await writeStripePaidIndex([row("cs_test_1", { urgent })]);
    await upsertStripePaidIndexRow(row("cs_test_2"));
    const rows = (await readStripePaidIndex())!.rows;
    expect(rows.find((r) => r.id === "cs_test_1")?.urgent).toEqual(urgent);
    expect(rows.find((r) => r.id === "cs_test_2")?.urgent ?? null).toBeNull();
  });

  it("vecs indekss bez lauka tiek vienreiz pārbūvēts fonā, jauns - nē", async () => {
    const updatedAt = new Date().toISOString();
    fakeBlob.set(FILE, { version: 1, updatedAt, rows: [row("cs_test_1")] });
    expect(shouldRefreshStripePaidIndexInBackground(await readStripePaidIndex())).toBe(true);
    // Webhook raksts starp ielādēm veco indeksu nepadara par «jaunu».
    await upsertStripePaidIndexRow(row("cs_test_2"));
    expect(shouldRefreshStripePaidIndexInBackground(await readStripePaidIndex())).toBe(true);
    await writeStripePaidIndex([row("cs_test_1", { urgent })]);
    expect(shouldRefreshStripePaidIndexInBackground(await readStripePaidIndex())).toBe(false);
  });
});

describe("samaksāto pasūtījumu indekss: dīlera jautājums", () => {
  it("izvēle paliek pēc nolasīšanas un cita pasūtījuma raksta; vecā rindā vērtības nav", async () => {
    await writeStripePaidIndex([row("cs_test_1", { reportPurpose: "own_car" }), row("cs_test_3", { reportPurpose: "cits" })]);
    await upsertStripePaidIndexRow(row("cs_test_2"));
    const rows = (await readStripePaidIndex())!.rows;
    const of = (id: string) => rows.find((r) => r.id === id)?.reportPurpose ?? null;
    expect([of("cs_test_1"), of("cs_test_2"), of("cs_test_3")]).toEqual(["own_car", null, null]);
  });
});

describe("«Steidzami» atmaksas pierādījumi", () => {
  it("nenolasāms sūtījumu žurnāls nav «nav nosūtīts»", async () => {
    const { readClientReportSends } = await import("@/lib/client-report-sends");
    const { readAuditCompletedAtStrict } = await import("@/lib/admin-audit-complete-store");
    const { readOrderClientMarksStrict } = await import("@/lib/order-client-marks-store");
    const { readUrgentRefundRecord } = await import("@/lib/urgent-order-store");
    for (const [dir, read] of [
      ["client-report-sends", readClientReportSends],
      ["audit_complete", readAuditCompletedAtStrict],
      ["client_marks", readOrderClientMarksStrict],
      ["urgent_refund", readUrgentRefundRecord],
    ] as const) {
      fakeBlob.failReads.add(`admin-order-drafts/${dir}/cs_test_1.json`);
      await expect(read("cs_test_1"), dir).rejects.toThrow();
    }
  }, 30_000);
});
