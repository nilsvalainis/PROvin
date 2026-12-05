import { describe, expect, it } from "vitest";

import { sanitizeDropboxName } from "@/lib/iriss-autoparks-dropbox-path";

describe("order upload filename sanitization (Dropbox slānis)", () => {
  it("../ un slīpsvītras nonāk ārā no Dropbox nosaukuma", () => {
    const safe = sanitizeDropboxName("../../evil.pdf", 140);
    expect(safe).not.toMatch(/[\\/]/);
    expect(safe).toContain("evil.pdf");
    expect(sanitizeDropboxName("a\u0001b.pdf", 140)).toBe("a b.pdf");
  });
});