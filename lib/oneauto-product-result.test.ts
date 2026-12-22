import { describe, expect, it } from "vitest";
import { parseResultMap } from "@/lib/oneauto-block";
import { isOneautoTransientUpstreamFailure } from "@/lib/dealer-data-job-types";
import { oneautoChargedCostCents, oneautoProductStatusLabel } from "@/lib/oneauto-catalog";
import { buildOneautoProductResult, oneautoResponsePreview } from "@/lib/oneauto-product-result";

const NO_DATA_MSG =
  "There is no data available for this vehicle identification number. You have not been charged.";

describe("503 / OutVIN kļūda nav invalid_vin", () => {
  const payload = { success: false, error: "There was an error retrieving data from OutVIN." };

  it("HTTP 503 ar tekstu par OutVIN -> upstream_error, pārejoša, bez maksas", () => {
    const result = buildOneautoProductResult({ ok: false, status: 503, payload });
    expect(result).toMatchObject({ ok: false, error: "upstream_error", httpStatus: 503 });
    expect(isOneautoTransientUpstreamFailure(result as { error?: string; httpStatus?: number })).toBe(true);
    expect(oneautoProductStatusLabel(result as never)).toContain("īslaicīgi nepieejams (503)");
    expect(oneautoChargedCostCents(["oe_service_history"] as never, { oe_service_history: result } as never)).toBe(0);
  });

  it("HTTP 400 invalid VIN -> invalid_vin, nav pārejoša (bez retry)", () => {
    const result = buildOneautoProductResult({ ok: false, status: 400, payload: { success: false, error: "Invalid VIN" } });
    expect(result).toMatchObject({ ok: false, error: "invalid_vin" });
    expect(isOneautoTransientUpstreamFailure(result as { error?: string; httpStatus?: number })).toBe(false);
  });

  it("422 ar tekstu «VIN is not valid» -> invalid_vin", () => {
    const result = buildOneautoProductResult({ ok: false, status: 422, payload: { error: "The VIN is not valid" } });
    expect(result).toMatchObject({ ok: false, error: "invalid_vin" });
  });
});

describe("buildOneautoProductResult", () => {
  it("no-data saglabā kā ok:false, error:no_data un HTTP statusu", () => {
    const payload = { success: false, error: NO_DATA_MSG };
    const result = buildOneautoProductResult({ ok: false, status: 404, payload });
    expect(result).toMatchObject({
      ok: false,
      error: "no_data",
      httpStatus: 404,
      message: NO_DATA_MSG,
      payload,
    });
  });

  it("success:false no-data arī pie HTTP 200 ir ok:false", () => {
    const payload = { success: false, error: NO_DATA_MSG };
    const result = buildOneautoProductResult({ ok: true, status: 200, payload });
    expect(result.ok).toBe(false);
    expect(result.error).toBe("no_data");
    expect(result.httpStatus).toBe(200);
  });

  it("veiksmīgs payload paliek ok:true", () => {
    const payload = { success: true, result: { oem_engine_desc: "M274" } };
    const result = buildOneautoProductResult({ ok: true, status: 200, payload });
    expect(result.ok).toBe(true);
    expect(result.error).toBeUndefined();
    expect(result.httpStatus).toBe(200);
  });

  it("API unavailable paliek kļūda, ne no-data", () => {
    const payload = {
      success: false,
      result: { error: "Requested API is not available. Please contact support at help@oneautoapi.com" },
    };
    const result = buildOneautoProductResult({ ok: true, status: 200, payload });
    expect(result).toMatchObject({ ok: false, error: "api_unavailable", httpStatus: 200 });
  });

  it("Your Plan slēdzis OFF ir service_not_enabled, ne unauthorized_upstream", () => {
    const payload = {
      success: false,
      result: {
        error:
          "The requested service has not been enabled. It can be enabled in the 'Your Plan' section when logged into the One Auto API website.",
      },
    };
    const result = buildOneautoProductResult({ ok: false, status: 403, payload });
    expect(result).toMatchObject({ ok: false, error: "service_not_enabled", httpStatus: 403 });
  });

  it("HTTP 206 nav ok un nav no-data, arī ja payload saka no data", () => {
    const payload = { success: false, error: NO_DATA_MSG };
    const result = buildOneautoProductResult({ ok: true, status: 206, payload });
    expect(result).toMatchObject({ ok: false, error: "http_206", httpStatus: 206 });
  });

  it("pending 202 nav no-data", () => {
    const result = buildOneautoProductResult({
      ok: true,
      status: 202,
      payload: { success: true, request_id: "abc" },
    });
    expect(result.error).toBe("pending");
    expect(result.ok).toBe(false);
  });

  it("preview ir pirmie 300 simboli", () => {
    expect(oneautoResponsePreview({ a: "x".repeat(400) }).length).toBe(300);
  });

  it("parseResultMap saglabā httpStatus, message un fallback", () => {
    const parsed = parseResultMap({
      vin_decoder: {
        ok: false,
        error: "no_data",
        httpStatus: 404,
        message: NO_DATA_MSG,
        fallback: "vin_scan",
        payload: { success: false },
      },
    });
    expect(parsed.vin_decoder).toMatchObject({
      ok: false,
      error: "no_data",
      httpStatus: 404,
      message: NO_DATA_MSG,
      fallback: "vin_scan",
    });
  });
});
