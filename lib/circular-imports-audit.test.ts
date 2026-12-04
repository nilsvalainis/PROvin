import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  CIRCULAR_IMPORTS_KNOWN_DEBT_COUNT,
  CIRCULAR_IMPORTS_MAX_CYCLE_FINDINGS,
  CIRCULAR_IMPORTS_MAX_SERVER_IN_CLIENT,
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

  it("regresija: nav jaunu server-only / secret env tieši no use client", () => {
    const report = runCircularImportsAudit();
    const serverHits = report.findings.filter((f) => f.kind === "server_in_client");
    expect(serverHits.length).toBeLessThanOrEqual(CIRCULAR_IMPORTS_MAX_SERVER_IN_CLIENT);
  });

  it("regresija: ciklu skaits nepārsniedz atlikušo plānu griestu", () => {
    const report = runCircularImportsAudit();
    const cycles = report.findings.filter((f) => f.kind === "cycle");
    expect(cycles.length).toBeLessThanOrEqual(CIRCULAR_IMPORTS_MAX_CYCLE_FINDINGS);
  });

  it("thanks-session-url nesatur secret process.env", () => {
    const src = readFileSync("lib/thanks-session-url.ts", "utf8");
    expect(src).not.toMatch(/process\.env\./);
  });
});

describe("circular-imports debt todos", () => {
  it.todo("CIRC-001: Importu cikls (80 moduļi) (lib/admin-ai-dealer-facts.ts)");
  it.todo("CIRC-002: Importu cikls (9 moduļi) (lib/dealer-data-client-email.ts)");
  it.todo("CIRC-003: Importu cikls (4 moduļi) (lib/vin-scan/catalog.ts)");
  it.todo("CIRC-004: Importu cikls (6 moduļi) (lib/admin-dashboard-draft-index.ts)");
  it.todo("CIRC-005: Importu cikls (32 moduļi) (lib/iriss-auction-detail.ts)");
  it.todo("CIRC-006: Importu cikls (7 moduļi) (components/admin/iriss-autoparks-v2/AutoparksV2Cabinet.tsx)");
  it.todo("CIRC-007: Barrel (index) velk smagu moduli (lib/vin-sources/index.ts)");
  it.todo("CIRC-008: IRISS lib importē PROVIN audit/komentāru kodu (lib/iriss-advance.ts)");
  it.todo("CIRC-009: IRISS lib importē PROVIN audit/komentāru kodu (lib/iriss-communication-timeline.ts)");
  it.todo("CIRC-010: IRISS lib importē PROVIN audit/komentāru kodu (lib/iriss-contract-party.ts)");
  it.todo("CIRC-011: IRISS lib importē PROVIN audit/komentāru kodu (lib/iriss-listing-price-chips.ts)");
  it.todo("CIRC-012: IRISS lib importē PROVIN audit/komentāru kodu (lib/iriss-offer-blocks.ts)");
  it.todo("CIRC-013: IRISS lib importē PROVIN audit/komentāru kodu (lib/iriss-pasutijums-pdf.ts)");
  it.todo("CIRC-014: B2B kods importē PROVIN admin/store (app/api/partner/invoice/[sessionId]/route.ts)");
  it.todo("CIRC-015: B2B kods importē PROVIN admin/store (app/api/partner/invoice/[sessionId]/route.ts)");
  it.todo("CIRC-016: B2B kods importē PROVIN admin/store (app/api/partner/report/[sessionId]/route.ts)");
  it.todo("CIRC-017: B2B kods importē PROVIN admin/store (app/api/partner/report/[sessionId]/route.ts)");
  it.todo("CIRC-018: B2B kods importē PROVIN admin/store (app/api/partner/wallet/raw/[orderId]/route.ts)");
  it.todo("CIRC-019: B2B kods importē PROVIN admin/store (app/api/partner/wallet/raw/[orderId]/route.ts)");
  it.todo("CIRC-020: B2B kods importē PROVIN admin/store (app/api/partner/wallet/raw/[orderId]/route.ts)");
  it.todo("CIRC-021: B2B kods importē PROVIN admin/store (lib/b2b-demo-admin-gate.ts)");
  it.todo("CIRC-022: B2B kods importē PROVIN admin/store (lib/b2b-order-notify-shared.ts)");
  it.todo("CIRC-023: B2B kods importē PROVIN admin/store (lib/b2b-order-notify.ts)");
  it.todo("CIRC-024: B2B kods importē PROVIN admin/store (lib/b2b-partner-archive.ts)");
  it.todo("CIRC-025: B2B kods importē PROVIN admin/store (lib/b2b-partner-archive.ts)");
  it.todo("CIRC-026: B2B kods importē PROVIN admin/store (lib/b2b-partner-archive.ts)");
  it.todo("CIRC-027: B2B kods importē PROVIN admin/store (lib/b2b-partner-archive.ts)");
  it.todo("CIRC-028: B2B kods importē PROVIN admin/store (lib/b2b-partner-dashboard.ts)");
  it.todo("CIRC-029: B2B kods importē PROVIN admin/store (lib/b2b-partner-dashboard.ts)");
  it.todo("CIRC-030: B2B kods importē PROVIN admin/store (lib/b2b-partner-place-vin-order.ts)");
  it.todo("CIRC-031: B2B kods importē PROVIN admin/store (lib/b2b-partner-place-vin-order.ts)");
  it.todo("CIRC-032: B2B kods importē PROVIN admin/store (lib/b2b-partner-place-vin-order.ts)");
  it.todo("CIRC-033: B2B kods importē PROVIN admin/store (lib/b2b-partner-vin-dedup.ts)");
  it.todo("CIRC-034: B2B kods importē PROVIN admin/store (lib/b2b-partner-vin-dedup.ts)");
  it.todo("CIRC-035: B2B kods importē PROVIN admin/store (lib/b2b-topup-invoice-number.ts)");
  it.todo("CIRC-036: B2B kods importē PROVIN admin/store (lib/b2b-wallet-refund.ts)");
  it.todo("CIRC-037: B2B kods importē PROVIN admin/store (lib/b2b-wallet-refund.ts)");
});
