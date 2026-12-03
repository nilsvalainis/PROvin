import { describe, expect, it } from "vitest";
import {
  DEALER_CONSENT_TEXT,
  dealerConsentStripeMetadata,
  dealerConsentErrorText,
  dealerConsentText,
  guardDealerConsent,
  isDealerConsentGiven,
} from "@/lib/dealer-data-consent";
import { vi } from "vitest";

const NOW = new Date("2026-12-02T10:00:00Z");

describe("dīlera piekrišana", () => {
  it("tikai 1 / \"1\" / true skaitās kā piekrišana", () => {
    for (const v of [1, "1", true]) expect(isDealerConsentGiven(v)).toBe(true);
    for (const v of [undefined, null, 0, "0", false, "true", "jā", {}]) expect(isDealerConsentGiven(v)).toBe(false);
  });

  it("metadata: versija un ISO laiks", () => {
    expect(dealerConsentStripeMetadata(NOW)).toEqual({ dealer_consent: "v1", dealer_consent_at: "2026-12-02T10:00:00.000Z" });
  });

  it("teksts visās valodās, bez garās domuzīmes; nezināma valoda -> LV", () => {
    expect(dealerConsentText("lv")).toContain("Ja neatradīsim nevienu ierakstu - atgriezīsim naudu");
    expect(dealerConsentText("xx")).toBe(DEALER_CONSENT_TEXT.lv);
    for (const t of Object.values(DEALER_CONSENT_TEXT)) expect(t).not.toMatch(/[—–]/);
  });
});

describe("dīlera piekrišanas vārti pirms apmaksas (Nils 03.12)", () => {
  it("klikšķis bez ķekša: checkout NEsauc, rāda kļūdu", () => {
    const checkout = vi.fn();
    const showError = vi.fn();
    expect(guardDealerConsent({ required: true, checked: false, onMissing: showError, proceed: checkout })).toBe(false);
    expect(checkout).not.toHaveBeenCalled();
    expect(showError).toHaveBeenCalledTimes(1);
  });

  it("ar ķeksi: checkout sauc, kļūdu nerāda", () => {
    const checkout = vi.fn();
    const showError = vi.fn();
    expect(guardDealerConsent({ required: true, checked: true, onMissing: showError, proceed: checkout })).toBe(true);
    expect(checkout).toHaveBeenCalledTimes(1);
    expect(showError).not.toHaveBeenCalled();
  });

  it("citām paketēm ķeksis nav vajadzīgs", () => {
    const checkout = vi.fn();
    guardDealerConsent({ required: false, checked: false, onMissing: () => undefined, proceed: checkout });
    expect(checkout).toHaveBeenCalledTimes(1);
  });

  it("kļūdas rinda visās valodās", () => {
    expect(dealerConsentErrorText("lv")).toBe("Lai turpinātu, apstipriniet nosacījumus");
    expect(dealerConsentErrorText("en")).toBe("Please confirm the terms to continue");
    expect(dealerConsentErrorText("de")).toBe("Bitte bestätigen Sie die Bedingungen, um fortzufahren");
    expect(dealerConsentErrorText("ru")).toBe("Подтвердите условия, чтобы продолжить");
    expect(dealerConsentErrorText(undefined)).toBe("Lai turpinātu, apstipriniet nosacījumus");
  });

  it("kļūdas rinda bez žargona (ķeksis / tick / Häkchen / галочка) un bez garās domuzīmes", () => {
    for (const l of ["lv", "en", "de", "ru"]) {
      const t = dealerConsentErrorText(l);
      expect(t).not.toMatch(/ķeks|tick|häkchen|галочк|[—–]/i);
      expect(t.length).toBeLessThanOrEqual(60);
    }
  });
});
