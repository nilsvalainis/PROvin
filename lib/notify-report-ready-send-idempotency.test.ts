import { describe, expect, it } from "vitest";
import {
  notifyReportReadyAttachmentFingerprint,
  notifyReportReadySendFingerprint,
} from "@/lib/notify-report-ready-send-idempotency-core";

describe("notifyReportReadySendFingerprint", () => {
  it("versijas numurs atšķir pirmo sūtījumu no labotās atkārtotas", () => {
    const base = {
      sessionId: "manual_order_1700000000000_zz",
      to: "klients@example.com",
      serverPdfPathname: "admin-report-pdf/x/1.pdf",
      contentKey: "abc123",
      attachmentFingerprint: "fp1",
    };
    const v1 = notifyReportReadySendFingerprint({ ...base, expectedVersion: 1 });
    const v2 = notifyReportReadySendFingerprint({ ...base, expectedVersion: 2 });
    expect(v1).not.toBe(v2);
  });

  it("pielikumu fingerprint nemainās, ja failu saturs un nosaukums tie pat", () => {
    const buf = Buffer.from("%PDF");
    const a = notifyReportReadyAttachmentFingerprint([{ filename: "a.pdf", content: buf }]);
    const b = notifyReportReadyAttachmentFingerprint([{ filename: "a.pdf", content: Buffer.from("%PDF") }]);
    expect(a).toBe(b);
  });
});