import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  CHECKOUT_CSDD_UNKNOWN,
  checkoutCsddDelayMs,
  checkoutCsddFromLookup,
  checkoutVinNotice,
  parseCheckoutCsddResponse,
} from "@/lib/checkout-vin-notice";
import { emptyCsddTechData, type CsddTechDataResult } from "@/lib/csdd-tech-data";

/** Izdomāti VIN; pirmajam Eiropas kontrolcipars apzināti neder. */
const VIN = "WAUZZZ00000000001";
const found = (make: string, model: string): CsddTechDataResult => ({ found: true, message: "ok", data: { ...emptyCsddTechData(), make, model, vin: VIN, registrationNumber: "AB1234", firstRegistrationIso: "2015-01-01" } });
const NOT_FOUND: CsddTechDataResult = { found: false, message: "CSDD reģistrā šāds numurs netika atrasts" };
const TIMEOUT: CsddTechDataResult = { found: false, message: "CSDD pieprasījums noildza" };

describe("VIN pirms apmaksas: ko redz klients (Nils 23.12)", () => {
  const notice = (vin: string, r: CsddTechDataResult | null, left = true, locale = "lv") =>
    checkoutVinNotice({ vin, csdd: r ? checkoutCsddFromLookup(r) : null, left, locale });

  it("CSDD atrod - marka un modelis, bez brīdinājuma, visās valodās", () => {
    expect(notice(VIN, found("BMW", "530D"))).toEqual({ kind: "confirm", text: "CSDD reģistrā: BMW 530D" });
    expect(notice("AB1234", found("BMW", "BMW 530D"))?.text).toBe("CSDD reģistrā: BMW 530D");
    for (const l of ["en", "ru", "de"]) {
      const n = notice(VIN, found("BMW", "530D"), true, l);
      expect(n?.kind).toBe("confirm");
      expect(n?.text).toMatch(/CSDD.*BMW 530D$/);
      expect(n?.text).not.toMatch(/[āēīū—–]/);
    }
  });

  it("CSDD nav (ievests auto), kļūda, noildze vai vēl gaida - klusē; kontrolciparu nepiemin", () => {
    for (const r of [NOT_FOUND, TIMEOUT, null, found("", "")]) expect(notice(VIN, r)).toBeNull();
  });

  it("acīmredzama kļūda: I/O/Q uzreiz, garums tikai pēc lauka pamešanas, tukšs lauks - nekas", () => {
    expect(notice("WAUZZZ0000000000O", null, false)).toEqual({ kind: "warn", text: "VIN kodā nav burtu I, O un Q." });
    expect(notice("WAUZZZ0000000001", null, false)).toBeNull();
    expect(notice("WAUZZZ0000000001", null, true)).toMatchObject({ kind: "warn", text: expect.stringMatching(/17 zīmēm/) });
    expect(notice("WAUZZZ0000000001", null, true, "de")?.text).toMatch(/17 Zeichen/);
    expect(notice("", null)).toBeNull();
  });

  it("numurzīmei gaida ilgāk nekā pilnam VIN", () => {
    expect(checkoutCsddDelayMs("AB1")).toBeGreaterThan(checkoutCsddDelayMs(VIN));
  });

  it("nesaprotama servera atbilde ir klusums", () => {
    for (const x of [null, {}, { variant: "normal" }, { csdd: { status: "bads" } }, { csdd: "x" }]) expect(parseCheckoutCsddResponse(x)).toEqual(CHECKOUT_CSDD_UNKNOWN);
  });
});

const m = vi.hoisted(() => ({ fetchCsdd: vi.fn(), usage: vi.fn(), limit: vi.fn() }));
vi.mock("@/lib/csdd-tech-data-counted", () => ({ fetchCsddTechDataCounted: m.fetchCsdd }));
vi.mock("@/lib/vin-check-stats-store", () => ({ csddUsage: m.usage }));
vi.mock("@/lib/rate-limit", () => ({ checkRateLimit: m.limit }));

describe("/api/checkout/mini-csdd: viens CSDD ceļš MINI logam un VIN rindai", () => {
  const post = async (body: unknown) => {
    const { POST } = await import("@/app/api/checkout/mini-csdd/route");
    const res = await POST(new Request("https://provin.lv/api/checkout/mini-csdd", { method: "POST", body: JSON.stringify(body) }));
    expect(res.status).toBe(200);
    return (await res.json()) as Record<string, unknown>;
  };
  beforeEach(() => {
    vi.resetModules();
    m.fetchCsdd.mockReset().mockResolvedValue(found("BMW", "530D"));
    m.usage.mockReset().mockResolvedValue({ decoderToday: 0, monthTotal: 10 });
    m.limit.mockReset().mockResolvedValue({ ok: true });
  });

  it("atrasts: tikai marka un modelis (ne numurs, VIN vai datumi); otrs pieprasījums CSDD nezvana", async () => {
    const want = { variant: "normal", csdd: { status: "found", vehicle: "BMW 530D" } };
    expect(await post({ vin: VIN, hint: true })).toEqual(want);
    expect(await post({ vin: VIN })).toEqual(want);
    expect(m.fetchCsdd).toHaveBeenCalledTimes(1);
  });

  it("nav CSDD: MINI brīdinājums kā līdz šim, VIN rindai - «not_found»", async () => {
    m.fetchCsdd.mockResolvedValue(NOT_FOUND);
    expect(await post({ vin: VIN })).toEqual({ variant: "warning", csdd: { status: "not_found", vehicle: "" } });
  });

  it("noildze un kļūda: klusums, nekešo", async () => {
    const silent = { variant: "normal", csdd: { status: "unknown", vehicle: "" } };
    m.fetchCsdd.mockResolvedValueOnce(TIMEOUT).mockRejectedValueOnce(new Error("x"));
    expect(await post({ vin: VIN })).toEqual(silent);
    expect(await post({ vin: VIN })).toEqual(silent);
    expect(await post({ vin: VIN })).toMatchObject({ csdd: { status: "found" } });
  });

  it("CSDD mēneša griesti: fona pieprasījums nezvana, MINI pirkums drīkst; nederīgs VIN nezvana", async () => {
    m.usage.mockResolvedValue({ decoderToday: 0, monthTotal: 9_500 });
    expect(await post({ vin: VIN, hint: true })).toMatchObject({ csdd: { status: "unknown" } });
    expect(await post({ vin: "WAUZZZ0000000000O" })).toMatchObject({ csdd: { status: "unknown" } });
    expect(m.fetchCsdd).not.toHaveBeenCalled();
    expect(await post({ vin: VIN })).toMatchObject({ csdd: { status: "found" } });
  });
});
