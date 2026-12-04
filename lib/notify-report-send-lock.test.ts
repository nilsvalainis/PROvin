import { describe, expect, it } from "vitest";

import {
  NOTIFY_REPORT_SEND_STALE_MS,
  newNotifyReportSendDone,
  newNotifyReportSendPending,
  notifyReportSendLockDecision,
  notifyReportSendLockDocKey,
} from "@/lib/notify-report-send-lock";

describe("notifyReportSendLockDecision", () => {
  const now = Date.parse("2026-12-04T10:00:00.000Z");

  it("done ar atbildi -> replay", () => {
    const entry = newNotifyReportSendDone({
      sessionId: "manual_order_x",
      contentKey: "a".repeat(32),
      now,
      response: { ok: true },
    });
    expect(notifyReportSendLockDecision(entry, now)).toBe("replay");
  });

  it("pending novecojis -> reclaim", () => {
    const entry = newNotifyReportSendPending({
      sessionId: "manual_order_x",
      contentKey: "b".repeat(32),
      now: now - NOTIFY_REPORT_SEND_STALE_MS - 1,
    });
    expect(notifyReportSendLockDecision(entry, now)).toBe("reclaim");
  });

  it("pending svaigs -> in_progress", () => {
    const entry = newNotifyReportSendPending({
      sessionId: "manual_order_x",
      contentKey: "c".repeat(32),
      now,
    });
    expect(notifyReportSendLockDecision(entry, now + 1000)).toBe("in_progress");
  });

  it("doc atslēga ietver sessionId un contentKey", () => {
    expect(notifyReportSendLockDocKey("cs_test", "d".repeat(32))).toBe(`cs_test__${"d".repeat(32)}`);
  });
});