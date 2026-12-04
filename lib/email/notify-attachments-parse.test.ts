import { describe, expect, it } from "vitest";
import { MAX_NOTIFY_FILES, sanitizeAttachmentFilename } from "@/lib/email/notify-attachments-parse";

describe("notify attachment filename", () => {
  it("strips paths and unsafe characters", () => {
    expect(sanitizeAttachmentFilename("../../secret/report.pdf", "fallback.pdf")).toBe("report.pdf");
    expect(sanitizeAttachmentFilename("auto  report (1).pdf", "x.pdf")).toMatch(/auto_report/);
  });

  it("returns fallback when name has no alphanumeric characters after sanitize", () => {
    expect(sanitizeAttachmentFilename("%%%", "safe.pdf")).toBe("safe.pdf");
    expect(sanitizeAttachmentFilename("---", "safe.pdf")).toBe("safe.pdf");
  });

  it("exposes max file count constant", () => {
    expect(MAX_NOTIFY_FILES).toBeGreaterThan(10);
  });
});