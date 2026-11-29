import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const pw = vi.hoisted(() => ({
  launches: 0,
  closed: 0,
  setContentFailures: 0,
  setContentCalls: 0,
}));

vi.mock("playwright-core", () => {
  const page = {
    setContent: async () => {
      pw.setContentCalls += 1;
      if (pw.setContentFailures > 0) {
        pw.setContentFailures -= 1;
        throw new Error('page.setContent: Target page, context or browser has been closed\nCall log:\n  - setting frame content, waiting until "load"');
      }
    },
    waitForSelector: async () => undefined,
    evaluate: async () => true,
    emulateMedia: async () => undefined,
    pdf: async () => Buffer.from("%PDF-1.4 mock"),
  };
  const context = { route: async () => undefined, newPage: async () => page, close: async () => undefined };
  return {
    chromium: {
      launch: async () => {
        pw.launches += 1;
        return {
          newContext: async () => context,
          close: async () => {
            pw.closed += 1;
          },
        };
      },
    },
  };
});

import { renderReportHtmlToPdf } from "@/lib/report-pdf-server";

const HTML = '<!DOCTYPE html><html lang="lv"><head><meta charset="utf-8"/></head><body>x</body></html>';

describe("renderReportHtmlToPdf - pārlūks aizveras renderēšanas laikā", () => {
  beforeEach(() => {
    pw.launches = 0;
    pw.closed = 0;
    pw.setContentCalls = 0;
    pw.setContentFailures = 0;
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
  });

  it("vienreizēja avārija: PDF tomēr top, abi pārlūki aizvērti", async () => {
    pw.setContentFailures = 1;
    const r = await renderReportHtmlToPdf(HTML);
    expect(new TextDecoder().decode(r.pdf)).toBe("%PDF-1.4 mock");
    expect(pw.launches).toBe(2);
    expect(pw.closed).toBe(2);
  });

  it("atkārtota avārija: kļūda paliek patiesa, nav vairāk par 2 pārlūkiem un neviens nepaliek vaļā", async () => {
    pw.setContentFailures = 5;
    await expect(renderReportHtmlToPdf(HTML)).rejects.toThrow("has been closed");
    expect(pw.launches).toBe(2);
    expect(pw.closed).toBe(2);
  });

  it("bez avārijas: viens pārlūks", async () => {
    await renderReportHtmlToPdf(HTML);
    expect(pw.launches).toBe(1);
    expect(pw.closed).toBe(1);
  });
});
