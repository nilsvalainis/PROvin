import { describe, expect, it } from "vitest";
import { checkoutSessionSiteLang } from "@/lib/checkout-session-site-lang";

describe("checkoutSessionSiteLang", () => {
  it("ņem Stripe locale, ja tā ir mūsu valoda", () => {
    expect(checkoutSessionSiteLang({ locale: "de" })).toBe("de");
    expect(checkoutSessionSiteLang({ locale: "EN" })).toBe("en");
  });

  it("auto locale: valoda no success/cancel URL", () => {
    expect(
      checkoutSessionSiteLang({
        locale: "auto",
        success_url: "https://www.provin.lv/ru/paldies",
      }),
    ).toBe("ru");
    expect(
      checkoutSessionSiteLang({
        locale: "fr",
        cancel_url: "https://www.provin.lv/de?atcelts=1",
      }),
    ).toBe("de");
  });

  it("noklusējums LV", () => {
    expect(checkoutSessionSiteLang({ locale: "auto" })).toBe("lv");
    expect(checkoutSessionSiteLang({})).toBe("lv");
  });
});