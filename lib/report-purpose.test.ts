import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { normalizeStripePaidIndexRow } from "@/lib/admin-stripe-paid-index";
import { mergeDealerDataJobPatch, type DealerDataJobPatch } from "@/lib/dealer-data-job-merge";
import { normalizeDealerDataJob } from "@/lib/dealer-data-job-types";
import { buildDealerSendMessage } from "@/lib/dealer-send-message";
import {
  dealerReadyAuditsOfferVisible,
  filterAdminOrdersByReportPurpose,
  insertReportPurposeLine,
  reportPurposeBadgeLv,
  reportPurposeConfirmationLine,
} from "@/lib/report-purpose";
import { serializeAdminOrderTableRows } from "@/lib/serialize-admin-order-table";

const OFFER = {
  url: "https://www.provin.lv/lv/papildinajums/zz9999",
  priorCents: 2499,
  chargeCents: 7500,
  targetCents: 9999,
};

describe("Atskaites mērķis", () => {
  it("žetons, apstiprinājuma rinda un filtrs", () => {
    expect(reportPurposeBadgeLv("pre_purchase")).toBe("Pirms pirkuma");
    expect(reportPurposeBadgeLv("own_car")).toBe("Savam auto");
    expect(reportPurposeBadgeLv(null)).toBe("");
    expect(reportPurposeConfirmationLine("pre_purchase", "lv")).toBe(
      "Atskaites mērķis: Pārbaudu auto pirms pirkuma",
    );
    expect(reportPurposeConfirmationLine("own_car", "lv")).toBe("Atskaites mērķis: Pārbaudu savu auto");
    expect(reportPurposeConfirmationLine(null, "lv")).toBeNull();
    expect(reportPurposeConfirmationLine("pre_purchase", "lv")).not.toMatch(/[—–]/);
    const rows = [
      { id: "a", reportPurpose: "pre_purchase" as const },
      { id: "b", reportPurpose: "own_car" as const },
      { id: "c" },
    ];
    expect(filterAdminOrdersByReportPurpose(rows, "all").map((r) => r.id)).toEqual(["a", "b", "c"]);
    expect(filterAdminOrdersByReportPurpose(rows, "pre_purchase").map((r) => r.id)).toEqual(["a"]);
    expect(filterAdminOrdersByReportPurpose(rows, "own_car").map((r) => r.id)).toEqual(["b"]);
    expect(insertReportPurposeLine("Summa: 24,99 €\nVIN: ZZ9999", "24,99 €", "Atskaites mērķis: Pārbaudu savu auto")).toBe(
      "Summa: 24,99 €\nAtskaites mērķis: Pārbaudu savu auto\nVIN: ZZ9999",
    );
  });

  it("AUDITS piedāvājums: pirms pirkuma rāda, savam auto noņem, bez mērķa kā līdz šim", () => {
    expect(dealerReadyAuditsOfferVisible("pre_purchase")).toBe(true);
    expect(dealerReadyAuditsOfferVisible("own_car")).toBe(false);
    expect(dealerReadyAuditsOfferVisible(null)).toBeNull();
    const base = { channel: "email" as const, situation: "ready" as const, b2b: false, vin: "ZZ9999", offer: OFFER };
    const before = buildDealerSendMessage({ ...base, reportPurpose: "pre_purchase" });
    const own = buildDealerSendMessage({ ...base, reportPurpose: "own_car" });
    const unknown = buildDealerSendMessage({ ...base });
    const plain = buildDealerSendMessage({ channel: "email", situation: "ready", b2b: false, vin: "ZZ9999" });
    expect(before.text).toContain(OFFER.url);
    expect(before.text).toContain("Piemaksa: 75,00 €");
    expect(unknown.text).toContain(OFFER.url);
    expect(own.text).not.toContain(OFFER.url);
    expect(own.text).not.toContain("Piemaksa");
    expect(plain.text).not.toContain(OFFER.url);
    for (const text of [before.text, own.text, unknown.text, plain.text]) {
      expect(text).not.toMatch(/pirkt\s*\/\s*nepirkt|ieteikumu pirkt/i);
      expect(text).not.toMatch(/[—–]/);
    }
  });

  it("saraksts un apmaksas indekss saglabā tikai derīgu mērķi", () => {
    const [kept, dropped] = serializeAdminOrderTableRows([
      {
        id: "cs_a",
        created: 1_700_000_000,
        amountTotal: 2499,
        currency: "EUR",
        paymentStatus: "paid",
        customerEmail: "klients@example.com",
        vin: "ZZ9999",
        reportPurpose: "own_car",
      },
      {
        id: "cs_b",
        created: 1_700_000_001,
        amountTotal: 2499,
        currency: "EUR",
        paymentStatus: "paid",
        customerEmail: "klients@example.com",
        vin: "ZZ9999",
        reportPurpose: "pirkt",
      },
    ]);
    expect(kept.reportPurpose).toBe("own_car");
    expect(dropped.reportPurpose).toBeUndefined();
    expect(
      normalizeStripePaidIndexRow({
        id: "cs_a",
        created: 1_700_000_000,
        amountTotal: 2499,
        currency: "EUR",
        paymentStatus: "paid",
        customerEmail: "klients@example.com",
        vin: "ZZ9999",
        reportPurpose: "pre_purchase",
      })?.reportPurpose,
    ).toBe("pre_purchase");
    expect(
      normalizeStripePaidIndexRow({
        id: "cs_b",
        created: 1_700_000_001,
        amountTotal: 2499,
        currency: "EUR",
        paymentStatus: "paid",
        vin: "ZZ9999",
        reportPurpose: "pirkt",
      })?.reportPurpose,
    ).toBeUndefined();
  });

  it("dīlera darbs patur mērķi arī vēlākā labojumā", () => {
    const job = normalizeDealerDataJob(
      {
        sessionId: "cs_a",
        vin: "ZZ9999",
        status: "pending",
        reportPurpose: "pre_purchase",
        createdAt: "2026-12-05T10:00:00.000Z",
        updatedAt: "2026-12-05T10:00:00.000Z",
      },
      "cs_a",
    );
    expect(job?.reportPurpose).toBe("pre_purchase");
    const later = mergeDealerDataJobPatch("cs_a", job, { vin: "ZZ9999", status: "running" });
    expect(later.reportPurpose).toBe("pre_purchase");
    const junk = mergeDealerDataJobPatch("cs_a", later, { vin: "ZZ9999", reportPurpose: "pirkt" } as unknown as DealerDataJobPatch);
    expect(junk.reportPurpose).toBe("pre_purchase");
    expect(normalizeDealerDataJob({ status: "pending", vin: "ZZ9999", reportPurpose: "nepirkt" }, "cs_a")?.reportPurpose).toBeUndefined();
  });
});
