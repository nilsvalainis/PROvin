import { describe, expect, it } from "vitest";
import { buildDealerReadyEmailDraft } from "@/lib/dealer-data-client-email";
import { buildDealerSendMessage } from "@/lib/dealer-send-message";
import {
  DISTANCE_MILES_RE,
  filterUnallowlistedViolations,
  scanTextChunk,
  scanTextHygieneFiles,
  TEXT_HYGIENE_ALLOWLIST,
  UNICODE_DASH_RE,
} from "@/lib/text-hygiene";

describe("text hygiene detectors", () => {
  it("flags unicode dash and miles, accepts ASCII hyphen and km", () => {
    expect(UNICODE_DASH_RE.test("a\u2014b")).toBe(true);
    expect(UNICODE_DASH_RE.test("2007-2015")).toBe(false);
    expect(DISTANCE_MILES_RE.test("12 000 miles")).toBe(true);
    expect(DISTANCE_MILES_RE.test("145 000 km")).toBe(false);
    expect(DISTANCE_MILES_RE.test("PROVIN MINI")).toBe(false);
  });

  it("separates brand zones", () => {
    expect(
      scanTextChunk("messages/lv/footer.json", 1, "SIA ĪRISS", "provin").some(
        (h) => h.type === "provin_cross_brand",
      ),
    ).toBe(true);
    expect(
      scanTextChunk("components/iriss-offer-public/x.tsx", 1, "provin.lv/p/abc", "iriss"),
    ).toEqual([]);
    expect(
      scanTextChunk("components/iriss-offer-public/x.tsx", 1, "PROVIN audits", "iriss").some(
        (h) => h.type === "iriss_cross_brand",
      ),
    ).toBe(true);
    expect(
      scanTextChunk("components/iriss-offer-public/x.tsx", 1, "VIN SCAN", "iriss"),
    ).toEqual([]);
  });
});

describe("text hygiene repo scan", () => {
  it("has no unallowlisted violations in user-facing copy", () => {
    const violations = filterUnallowlistedViolations(scanTextHygieneFiles());
    expect(violations).toEqual([]);
  });

  it("allowlist entries still match at least one hit (no stale rows)", () => {
    const all = scanTextHygieneFiles();
    for (const entry of TEXT_HYGIENE_ALLOWLIST) {
      const stillThere = all.some(
        (v) => v.relPath === entry.relPath && v.line === entry.line && v.type === entry.type,
      );
      expect(stillThere, `stale allowlist: ${entry.relPath}:${entry.line}`).toBe(true);
    }
  });
});

describe("B2B Atskaite gatava e-pasts: zīmols tikai PROVIN", () => {
  const VIN = "WVWZZZ1KZAW000123";

  it("dīlera «Sūtīt klientam» bez PROVIN.LV", () => {
    for (const lang of ["lv", "en", "ru", "de"] as const) {
      const m = buildDealerSendMessage({
        channel: "email",
        situation: "ready",
        b2b: true,
        vin: VIN,
        lang,
      });
      if (lang === "lv") expect(m.subject).toContain("Atskaite gatava");
      expect(m.subject).toMatch(/PROVIN ·/);
      expect(m.subject).not.toContain("PROVIN.LV");
      expect(m.text).not.toContain("PROVIN.LV");
    }
  });

  it("dīlera PDF gatavs melnraksts B2B partnerim bez PROVIN.LV", () => {
    for (const lang of ["lv", "en", "ru", "de"] as const) {
      const d = buildDealerReadyEmailDraft({ vin: VIN, b2bClient: true, lang });
      expect(d.subject).toMatch(/Atskaite gatava|Report ready|Отчёт готов|Bericht/);
      expect(d.subject + d.text).not.toContain("PROVIN.LV");
    }
  });
});