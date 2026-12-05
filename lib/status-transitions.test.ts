import { describe, expect, it } from "vitest";

import { checkTransition, isAllowedStatusTransition, isKnownStatusValue } from "@/lib/status-transitions";

describe("status-transitions (katalogs)", () => {
  it("checkTransition atļauj tādu pašu statusu", () => {
    expect(checkTransition("dealer_data_job", "running", "running")).toEqual({ ok: true });
  });

  it("checkTransition noraida nezināmu vērtību", () => {
    expect(checkTransition("dealer_data_job", "exploded", "running").ok).toBe(false);
    expect(checkTransition("dealer_data_job", "pending", "exploded").ok).toBe(false);
  });

  it("dealer pipeline: no_data -> done nav tabulā (brīdinājums, ne bloķēšana produktā)", () => {
    const r = checkTransition("dealer_data_job", "no_data", "done");
    expect(r).toEqual({ ok: false, reason: "undocumented_transition:dealer_data_job" });
    expect(isKnownStatusValue("dealer_data_job", "no_data")).toBe(true);
    expect(isKnownStatusValue("dealer_data_job", "done")).toBe(true);
  });

  it("dealer pipeline: running -> done ir tabulā", () => {
    expect(checkTransition("dealer_data_job", "running", "done")).toEqual({ ok: true });
    expect(isAllowedStatusTransition("dealer_data_job", "running", "done")).toBe(true);
  });

  it("autoparks: brīvas pārejas dokumentētas pilnajā grafā", () => {
    expect(checkTransition("autoparks", "sold", "for_sale")).toEqual({ ok: true });
  });
});