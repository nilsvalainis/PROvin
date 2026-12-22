import { beforeEach, describe, expect, it, vi } from "vitest";

const retrieve = vi.fn();
vi.mock("@/lib/stripe", () => ({ getStripe: () => ({ checkout: { sessions: { retrieve } } }) }));

import { getCheckoutPaidState, getPaidCheckoutConversionValueEur } from "@/lib/google-ads-purchase-value";

describe("pateicības lapa: vai maksājums ir", () => {
  beforeEach(() => retrieve.mockReset());

  it("apmaksāts - ir, ar summu konversijai", async () => {
    retrieve.mockResolvedValue({ payment_status: "paid", status: "complete", amount_total: 9999 });
    expect(await getCheckoutPaidState("cs_test_1")).toEqual({ status: "paid", valueEur: 99.99 });
    expect(await getPaidCheckoutConversionValueEur("cs_test_1")).toBe(99.99);
  });
  it("100 % atlaide - pasūtījums ir, konversijas summas nav", async () => {
    retrieve.mockResolvedValue({ payment_status: "no_payment_required", status: "complete", amount_total: 0 });
    expect(await getCheckoutPaidState("cs_test_1")).toEqual({ status: "paid", valueEur: null });
  });
  it("nepabeigta vai neesoša sesija - nav; pabeigta ar ejošu maksājumu un Stripe kļūda - nav zināms", async () => {
    retrieve.mockResolvedValue({ payment_status: "unpaid", status: "open" });
    expect((await getCheckoutPaidState("cs_test_1")).status).toBe("missing");
    retrieve.mockResolvedValue({ payment_status: "unpaid", status: "complete" });
    expect((await getCheckoutPaidState("cs_test_1")).status).toBe("unknown");
    retrieve.mockRejectedValue(Object.assign(new Error("No such session"), { code: "resource_missing" }));
    expect((await getCheckoutPaidState("cs_test_1")).status).toBe("missing");
    retrieve.mockRejectedValue(new Error("timeout"));
    expect((await getCheckoutPaidState("cs_test_1")).status).toBe("unknown");
    expect((await getCheckoutPaidState("nav-sesija")).status).toBe("missing");
  });
});
