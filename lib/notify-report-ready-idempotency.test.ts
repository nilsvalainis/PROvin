import { describe, expect, it } from "vitest";
import {
  buildNotifyReportReadyDedupeKey,
  markNotifyReportReadySend,
  NOTIFY_REPORT_READY_DEDUPE_MS,
  shouldSkipNotifyReportReadyDuplicate,
} from "@/lib/notify-report-ready-idempotency";

describe("notify-report-ready idempotence", () => {
  const key = buildNotifyReportReadyDedupeKey({
    sessionId: "manual_order_zz999",
    to: "Klients@Example.com",
    version: 2,
    serverPdfPathname: "admin-report-pdf/manual_order_zz999/1-test.pdf",
  });

  it("atslēga normalizē saņēmēju", () => {
    expect(key).toContain("klients@example.com");
    expect(key).toContain("|v2|");
  });

  it("TTL laikā otrais pieprasījums tiek izlaists", () => {
    const now = Date.parse("2026-12-04T10:00:00.000Z");
    const entries = markNotifyReportReadySend({}, key, now);
    expect(shouldSkipNotifyReportReadyDuplicate(entries, key, now + 1000)).toBe(true);
    expect(shouldSkipNotifyReportReadyDuplicate(entries, key, now + NOTIFY_REPORT_READY_DEDUPE_MS)).toBe(false);
  });
});