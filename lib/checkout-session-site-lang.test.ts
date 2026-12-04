import { describe, expect, it } from "vitest";
import { checkoutSessionSiteLang } from "@/lib/checkout-session-site-lang";

describe("checkoutSessionSiteLang", () => {
  it("trusts supported Stripe locale when set", () => {
    expect(checkoutSessionSiteLang({ locale: "en" })).toBe("en");
    expect(checkoutSessionSiteLang({ locale: "DE" })).toBe("de");
  });

  it("ignores unsupported locale and reads success_url path", () => {
    expect(
      checkoutSessionSiteLang({
        locale: "auto",
        success_url: "https://provin.lv/ru/order/success?session_id=x",
        cancel_url: "https://provin.lv/lv/order",
      }),
    ).toBe("ru");
  });

  it("falls back to cancel_url then lv", () => {
    expect(
      checkoutSessionSiteLang({
        locale: "",
        success_url: "https://provin.lv/order/success",
        cancel_url: "https://demo.provin.lv/de/checkout",
      }),
    ).toBe("de");
    expect(checkoutSessionSiteLang({})).toBe("lv");
  });
});