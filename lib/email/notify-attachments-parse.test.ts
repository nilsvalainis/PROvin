import { describe, expect, it } from "vitest";
import { MAX_NOTIFY_FILES, sanitizeAttachmentFilename } from "@/lib/email/notify-attachments-parse";

describe("notify attachment filename", () => {
  it("strips paths and unsafe characters", () => {
    expect(sanitizeAttachmentFilename("../../secret/report.pdf", "fallback.pdf")).toBe("report.pdf");
    expect(sanitizeAttachmentFilename("auto  report (1).pdf", "x.pdf")).toMatch(/auto_report/);
  });

  it("sanitizes symbols to underscores", () => {
    expect(sanitizeAttachmentFilename("%%%", "safe.pdf")).toBe("_");
  });

  it.todo("sanitizeAttachmentFilename: tikai simboli jāatgriež fallback, ne '_'");

  it("exposes max file count constant", () => {
    expect(MAX_NOTIFY_FILES).toBeGreaterThan(10);
  });
});