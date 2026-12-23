import { beforeEach, describe, expect, it, vi } from "vitest";

const retrieve = vi.fn();
vi.mock("@/lib/stripe", () => ({ getStripe: () => ({ checkout: { sessions: { retrieve } } }) }));

import { getCheckoutPaidState, getPaidCheckoutConversionValueEur } from "@/lib/google-ads-purchase-value";

describe("pateicības lapa: vai maksājums ir", () => {
  beforeEach(() => {
    retrieve.mockReset();
  });

  it("apmaksāts - ir, ar summu konversijai", async () => {
    retrieve.mockResolvedValue({ payment_status: "paid", status: "complete", amount_total: 9999 });
    expect(await getCheckoutPaidState("cs_test_1")).toMatchObject({ status: "paid", valueEur: 99.99 });
    expect(await getPaidCheckoutConversionValueEur("cs_test_1")).toBe(99.99);
  });
  it("100 % atlaide - pasūtījums ir, konversijas summas nav", async () => {
    retrieve.mockResolvedValue({ payment_status: "no_payment_required", status: "complete", amount_total: 0 });
    expect(await getCheckoutPaidState("cs_test_1")).toMatchObject({ status: "paid", valueEur: null });
  });
  it.each([
    ["nepabeigta sesija", { payment_status: "unpaid", status: "open" }, "missing"],
    ["pabeigta, maksājums vēl iet", { payment_status: "unpaid", status: "complete" }, "unknown"],
    ["sesijas nav", Object.assign(new Error("No such session"), { code: "resource_missing" }), "missing"],
    ["Stripe neatbild", new Error("neatbild"), "unknown"],
  ])("%s", async (_n, answer, status) => {
    retrieve.mockImplementation(async () => {
      if (answer instanceof Error) throw answer;
      return answer;
    });
    expect(await getCheckoutPaidState("cs_test_1")).toMatchObject({ status, valueEur: null });
  });
  it("VIN un produkts - tikai apmaksātai vai pabeigtai sesijai", async () => {
    const metadata = { checkout_line: "dealer", vin: "WBAZZZTEST1234567" };
    const car = { kind: "vin", value: "WBAZZZTEST1234567" };
    retrieve.mockResolvedValue({ payment_status: "paid", status: "complete", amount_total: 2499, metadata });
    expect((await getCheckoutPaidState("cs_test_1")).order).toMatchObject({ product: "dealer", car });
    retrieve.mockResolvedValue({ payment_status: "unpaid", status: "complete", metadata });
    expect((await getCheckoutPaidState("cs_test_1")).order).toMatchObject({ product: "dealer", car });
    retrieve.mockResolvedValue({ payment_status: "unpaid", status: "open", metadata });
    expect((await getCheckoutPaidState("cs_test_1")).order).toBeNull();
    retrieve.mockRejectedValue(new Error("neatbild"));
    expect((await getCheckoutPaidState("cs_test_1")).order).toBeNull();
  });
  it("nederīgs sesijas numurs - nav, Stripe netiek jautāts", async () => {
    expect((await getCheckoutPaidState("nav-sesija")).status).toBe("missing");
    expect(retrieve).not.toHaveBeenCalled();
  });
});
