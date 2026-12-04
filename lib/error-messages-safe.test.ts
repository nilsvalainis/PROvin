import { describe, expect, it } from "vitest";

import { dealerRefundNotifyAfterRefundError } from "@/lib/admin-dealer-refund-notify";
import { adminMessageTemplatesApiError } from "@/lib/admin-message-templates-error";
import { IRISS_LISTINGS_SYNC_FAIL } from "@/lib/admin-iriss-listings-sync";
import { IRISS_PASUTIJUMS_NETWORK_FAIL } from "@/lib/admin-iriss-editor-errors";
import {
  ADMIN_EXPORT_AGAIN,
  adminErrorFromCode,
  isUnsafeUserFacingErrorText,
} from "@/lib/api-client-response";
import { CHECKOUT_CLIENT_FAULT_LV } from "@/lib/checkout-client-errors";
import { getCheckoutApiErrors, resolveCheckoutLocale } from "@/lib/checkout-api-errors";
import { describeDealerDataJobFailedError } from "@/lib/dealer-data-job-admin-errors";
import { describeDealerDataJob } from "@/lib/dealer-data-job-types";
import { vinDekodersRemoteErrorLabel } from "@/lib/vin-dekoders-client-error";
import { VIN_SCAN_LOADING, vinScanRowMessage } from "@/lib/vin-scan-status-lv";
import type { VinDecoderLabels } from "@/components/vin-decoder/VinDecoderTool";

const VIN_LABELS = {
  plateError: "Numura zīme neatbilst.",
  plateQuota: "Dienas limits.",
  rateLimited: "Pārāk daudz pieprasījumu.",
} as VinDecoderLabels;

describe("isUnsafeUserFacingErrorText", () => {
  it("atzīst env, stack, HTTP un JSON fragmentus kā nedrošus", () => {
    expect(isUnsafeUserFacingErrorText("STRIPE_SECRET_KEY missing")).toBe(true);
    expect(isUnsafeUserFacingErrorText("at Module.run (file.ts:1)")).toBe(true);
    expect(isUnsafeUserFacingErrorText("HTTP 502")).toBe(true);
    expect(isUnsafeUserFacingErrorText('{"error":"x"}')).toBe(true);
    expect(isUnsafeUserFacingErrorText("undefined")).toBe(true);
  });

  it("atļauj īsu cilvēcisku ziņu", () => {
    expect(isUnsafeUserFacingErrorText("Nepieciešams derīgs klienta e-pasts")).toBe(false);
  });
});

describe("checkout un VIN publiskā daļa", () => {
  it("ERR-002/003: rate limit un stripeConfig ir lokalizēti", async () => {
    const en = await getCheckoutApiErrors("en");
    const lv = await getCheckoutApiErrors("lv");
    expect(en.rateLimited).not.toBe(lv.rateLimited);
    expect(en.paymentUnavailable).not.toMatch(/STRIPE_/i);
    expect(lv.paymentUnavailable).not.toMatch(/STRIPE_/i);
  });

  it("ERR-006: Business link checkout teksti vienoti", () => {
    expect(CHECKOUT_CLIENT_FAULT_LV.network).toMatch(/tīkl/i);
    expect(CHECKOUT_CLIENT_FAULT_LV.stripe_config).not.toMatch(/STRIPE_/i);
  });

  it("ERR-027: VIN dekoders neizmanto nezināmu servera message", () => {
    expect(vinDekodersRemoteErrorLabel("quota", VIN_LABELS)).toBe("Dienas limits.");
    expect(vinDekodersRemoteErrorLabel("upstream_http_500", VIN_LABELS)).toBe("Numura zīme neatbilst.");
  });

  it("resolveCheckoutLocale noklusējums", () => {
    expect(resolveCheckoutLocale("en")).toBe("en");
    expect(resolveCheckoutLocale("xx")).toBe("lv");
  });
});

describe("admin un IRISS kļūdu kartējumi", () => {
  it("ERR-007: dīlera darba kļūda bez Kļūda: koda", () => {
    expect(describeDealerDataJobFailedError("insufficient_balance")).toBe("Nepietiekams OneAuto konta atlikums");
    const failed = {
      sessionId: "s",
      vin: "WVWZZZ1JZ3W386752",
      status: "failed" as const,
      attempts: 1,
      error: "insufficient_balance",
      createdAt: "",
      updatedAt: "",
    };
    expect(describeDealerDataJob(failed)).toBe("Nepietiekams OneAuto konta atlikums");
  });

  it("ERR-019/020: fiksēti tīkla/sync teksti bez e.message", () => {
    expect(IRISS_PASUTIJUMS_NETWORK_FAIL).not.toMatch(/Tīkla kļūda:/);
    expect(IRISS_LISTINGS_SYNC_FAIL).not.toMatch(/\(\d{3}\)/);
  });

  it("ERR-028/029/030: admin fallbacki", () => {
    expect(adminMessageTemplatesApiError("save")).not.toMatch(/details/i);
    expect(dealerRefundNotifyAfterRefundError("http_502")).toBe(
      "E-pastu nosūtīt neizdevās. Nauda jau atgriezta.",
    );
    expect(ADMIN_EXPORT_AGAIN).toBe("Eksports neizdevās. Mēģini vēlreiz.");
  });

  it("ERR-026: VIN SCAN statusi", () => {
    expect(VIN_SCAN_LOADING).toBe("nolasīšana…");
    expect(vinScanRowMessage("fetch failed", VIN_SCAN_LOADING)).toBe(VIN_SCAN_LOADING);
    expect(vinScanRowMessage("vārds kontā", VIN_SCAN_LOADING)).toBe("vārds kontā");
  });

  it("adminErrorFromCode mapē zināmus kodus", () => {
    expect(adminErrorFromCode("missing_email", { missing_email: "Trūkst e-pasts" }, "X")).toBe("Trūkst e-pasts");
    expect(adminErrorFromCode("http_502", {}, "Kļūda")).toBe("Kļūda");
  });
});