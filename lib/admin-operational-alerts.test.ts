import { describe, expect, it } from "vitest";

import {
  operationalAlertMorningLine,
  operationalAlertsForMorning,
  parseOperationalAlertRecord,
  pruneOperationalAlerts,
  sanitizeOperationalAlertMessage,
  type OperationalAlertRecord,
} from "@/lib/admin-operational-alerts";

const NOW = Date.parse("2026-12-04T12:00:00.000Z");

function row(over: Partial<OperationalAlertRecord> = {}): OperationalAlertRecord {
  return {
    kind: "cron_http",
    code: "failed",
    message: "test",
    at: "2026-12-04T10:00:00.000Z",
    ...over,
  };
}

describe("sanitizeOperationalAlertMessage", () => {
  it("noņem e-pastu un VIN", () => {
    expect(sanitizeOperationalAlertMessage("user@example.com VIN WVWZZZ3CZEE123456")).toMatch(/\[email\]/);
    expect(sanitizeOperationalAlertMessage("user@example.com VIN WVWZZZ3CZEE123456")).toMatch(/ZZ999-9/);
  });
});

describe("operational alerts morning", () => {
  it("formatē rindu bez personas datiem", () => {
    const line = operationalAlertMorningLine(
      row({ kind: "invoice_persist", code: "blob_write_failed", sessionId: "cs_test_zz9999ab" }),
    );
    expect(line).toMatch(/Rēķins/);
    expect(line).toMatch(/zz9999ab/);
    expect(line).not.toContain("@");
  });

  it("atlasa tikai pēdējās 24 h", () => {
    const lines = operationalAlertsForMorning(
      [row({ at: "2026-12-03T10:00:00.000Z" }), row({ at: "2026-12-04T09:00:00.000Z", code: "fresh" })],
      NOW,
    );
    expect(lines).toHaveLength(1);
    expect(lines[0]).toContain("fresh");
  });
});

describe("parseOperationalAlertRecord", () => {
  it("izmet nederīgu sessionId", () => {
    const row = parseOperationalAlertRecord({
      kind: "cron_http",
      code: "x",
      message: "y",
      at: new Date().toISOString(),
      sessionId: "not-stripe",
    });
    expect(row?.sessionId).toBeUndefined();
  });
});

describe("pruneOperationalAlerts", () => {
  it("saglabā jaunākos un ierobežo skaitu", () => {
    const many = Array.from({ length: 5 }, (_, i) => row({ at: new Date(NOW - i * 1000).toISOString(), code: `c${i}` }));
    const pruned = pruneOperationalAlerts(many, NOW, 2);
    expect(pruned).toHaveLength(2);
    expect(pruned[0]?.code).toBe("c0");
  });
});