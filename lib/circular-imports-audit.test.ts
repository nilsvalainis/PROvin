import { describe, expect, it } from "vitest";
import {
  CIRCULAR_IMPORTS_KNOWN_DEBT_COUNT,
  runCircularImportsAudit,
} from "@/lib/circular-imports-audit";

describe("circular-imports audit (zināmais parāds)", () => {
  it("atrod sagaidīto parāda apjomu", () => {
    const report = runCircularImportsAudit();
    expect(report.scannedFiles).toBeGreaterThan(4000);
    expect(report.findings).toHaveLength(CIRCULAR_IMPORTS_KNOWN_DEBT_COUNT);
    expect(report.findings.map((f) => f.id)).toEqual(
      Array.from({ length: CIRCULAR_IMPORTS_KNOWN_DEBT_COUNT }, (_, i) =>
        `CIRC-${String(i + 1).padStart(3, "0")}`,
      ),
    );
  });
});

describe("circular-imports debt todos", () => {
  it.todo("CIRC-001: Importu cikls (2 moduļi) (lib/client-report-i18n.ts)");
  it.todo("CIRC-002: Importu cikls (2 moduļi) (lib/oem-build-sheet-equipment.ts)");
  it.todo("CIRC-003: Importu cikls (2 moduļi) (lib/damage-silhouette-panels.ts)");
  it.todo("CIRC-004: Importu cikls (80 moduļi) (lib/admin-ai-dealer-facts.ts)");
  it.todo("CIRC-005: Importu cikls (2 moduļi) (lib/b2b-topup-invoice.ts)");
  it.todo("CIRC-006: Importu cikls (9 moduļi) (lib/dealer-data-client-email.ts)");
  it.todo("CIRC-007: Importu cikls (4 moduļi) (lib/vin-scan/catalog.ts)");
  it.todo("CIRC-008: Importu cikls (6 moduļi) (lib/admin-dashboard-draft-index.ts)");
  it.todo("CIRC-009: Importu cikls (2 moduļi) (lib/iriss-autoparks-registry.ts)");
  it.todo("CIRC-010: Importu cikls (32 moduļi) (lib/iriss-auction-detail.ts)");
  it.todo("CIRC-011: Importu cikls (2 moduļi) (lib/iriss-waybill-csdd-plates.ts)");
  it.todo("CIRC-012: Importu cikls (2 moduļi) (lib/admin-workspace-persist-client.ts)");
  it.todo("CIRC-013: Importu cikls (7 moduļi) (components/admin/iriss-autoparks-v2/AutoparksV2Cabinet.tsx)");
  it.todo("CIRC-014: Importu cikls (2 moduļi) (lib/pdf-source-ingest.ts)");
  it.todo("CIRC-015: Tiešs imports no use client faila uz moduli ar secret process.env (components/GoogleAdsPurchaseConversion.tsx)");
  it.todo("CIRC-016: Tiešs imports no use client faila uz moduli ar secret process.env (components/MetaPurchaseConversion.tsx)");
  it.todo("CIRC-017: Tiešs imports no use client faila uz moduli ar secret process.env (components/ThanksSessionUrlCleanup.tsx)");
  it.todo("CIRC-018: Tiešs server-only imports no use client faila (components/admin/AdminListingAnalysisSourceBlock.tsx)");
  it.todo("CIRC-019: Tiešs server-only imports no use client faila (components/admin/AdminOrderVinHistoryPanel.tsx)");
  it.todo("CIRC-020: Tiešs server-only imports no use client faila (components/admin/AdminQuickEvalDetail.tsx)");
  it.todo("CIRC-021: Tiešs server-only imports no use client faila (components/admin/AdminQuickEvalDetail.tsx)");
  it.todo("CIRC-022: Tiešs server-only imports no use client faila (components/admin/AdminVinHistoryList.tsx)");
  it.todo("CIRC-023: Tiešs imports no use client faila uz moduli ar secret process.env (components/admin/IrissMarketplaceLoadPanel.tsx)");
  it.todo("CIRC-024: Tiešs server-only imports no use client faila (components/admin/iriss-autoparks-v2/AutoparksV2Iegade.tsx)");
  it.todo("CIRC-025: Barrel (index) velk smagu moduli (lib/vin-sources/index.ts)");
  it.todo("CIRC-026: IRISS lib importē PROVIN audit/komentāru kodu (lib/iriss-advance.ts)");
  it.todo("CIRC-027: IRISS lib importē PROVIN audit/komentāru kodu (lib/iriss-communication-timeline.ts)");
  it.todo("CIRC-028: IRISS lib importē PROVIN audit/komentāru kodu (lib/iriss-contract-party.ts)");
  it.todo("CIRC-029: IRISS lib importē PROVIN audit/komentāru kodu (lib/iriss-listing-price-chips.ts)");
  it.todo("CIRC-030: IRISS lib importē PROVIN audit/komentāru kodu (lib/iriss-offer-blocks.ts)");
  it.todo("CIRC-031: IRISS lib importē PROVIN audit/komentāru kodu (lib/iriss-pasutijums-pdf.ts)");
  it.todo("CIRC-032: B2B kods importē PROVIN admin/store (app/api/partner/invoice/[sessionId]/route.ts)");
  it.todo("CIRC-033: B2B kods importē PROVIN admin/store (app/api/partner/invoice/[sessionId]/route.ts)");
  it.todo("CIRC-034: B2B kods importē PROVIN admin/store (app/api/partner/report/[sessionId]/route.ts)");
  it.todo("CIRC-035: B2B kods importē PROVIN admin/store (app/api/partner/report/[sessionId]/route.ts)");
  it.todo("CIRC-036: B2B kods importē PROVIN admin/store (app/api/partner/wallet/raw/[orderId]/route.ts)");
  it.todo("CIRC-037: B2B kods importē PROVIN admin/store (app/api/partner/wallet/raw/[orderId]/route.ts)");
  it.todo("CIRC-038: B2B kods importē PROVIN admin/store (app/api/partner/wallet/raw/[orderId]/route.ts)");
  it.todo("CIRC-039: B2B kods importē PROVIN admin/store (lib/b2b-demo-admin-gate.ts)");
  it.todo("CIRC-040: B2B kods importē PROVIN admin/store (lib/b2b-order-notify-shared.ts)");
  it.todo("CIRC-041: B2B kods importē PROVIN admin/store (lib/b2b-order-notify.ts)");
  it.todo("CIRC-042: B2B kods importē PROVIN admin/store (lib/b2b-partner-archive.ts)");
  it.todo("CIRC-043: B2B kods importē PROVIN admin/store (lib/b2b-partner-archive.ts)");
  it.todo("CIRC-044: B2B kods importē PROVIN admin/store (lib/b2b-partner-archive.ts)");
  it.todo("CIRC-045: B2B kods importē PROVIN admin/store (lib/b2b-partner-archive.ts)");
  it.todo("CIRC-046: B2B kods importē PROVIN admin/store (lib/b2b-partner-dashboard.ts)");
  it.todo("CIRC-047: B2B kods importē PROVIN admin/store (lib/b2b-partner-dashboard.ts)");
  it.todo("CIRC-048: B2B kods importē PROVIN admin/store (lib/b2b-partner-place-vin-order.ts)");
  it.todo("CIRC-049: B2B kods importē PROVIN admin/store (lib/b2b-partner-place-vin-order.ts)");
  it.todo("CIRC-050: B2B kods importē PROVIN admin/store (lib/b2b-partner-place-vin-order.ts)");
  it.todo("CIRC-051: B2B kods importē PROVIN admin/store (lib/b2b-partner-vin-dedup.ts)");
  it.todo("CIRC-052: B2B kods importē PROVIN admin/store (lib/b2b-partner-vin-dedup.ts)");
  it.todo("CIRC-053: B2B kods importē PROVIN admin/store (lib/b2b-topup-invoice-number.ts)");
  it.todo("CIRC-054: B2B kods importē PROVIN admin/store (lib/b2b-wallet-refund.ts)");
  it.todo("CIRC-055: B2B kods importē PROVIN admin/store (lib/b2b-wallet-refund.ts)");
});
