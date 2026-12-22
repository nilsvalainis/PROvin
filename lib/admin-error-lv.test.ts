import { describe, expect, it } from "vitest";

import { ADMIN_NETWORK_ERROR_LV, adminErrorLv } from "@/lib/admin-error-lv";

describe("adminErrorLv", () => {
  it("pārlūka tīkla kļūdas (Chrome, Safari, Firefox) ir latviski", () => {
    for (const m of ["Failed to fetch", "Load failed", "NetworkError when attempting to fetch resource."]) {
      expect(adminErrorLv(new TypeError(m), "Neizdevās.")).toBe(ADMIN_NETWORK_ERROR_LV);
    }
  });

  it("zināms API kods ir latviski, nezināms kods rāda rezerves tekstu", () => {
    expect(adminErrorLv("not_found", "Neizdevās.")).toBe("Ieraksts nav atrasts.");
    expect(adminErrorLv(new Error("save_failed"), "Neizdevās.")).toBe("Neizdevās saglabāt.");
    expect(adminErrorLv("peculiar_code_7", "Neizdevās pārnest.")).toBe("Neizdevās pārnest.");
    expect(adminErrorLv("constructor", "Neizdevās.")).toBe("Neizdevās.");
  });

  it("bojāta JSON atbilde un noildze nerāda angļu tekstu", () => {
    expect(adminErrorLv(new SyntaxError("Unexpected token '<', \"<!DOCTYPE\" is not valid JSON"), "Neizdevās.")).toBe("Neizdevās.");
    expect(adminErrorLv(new DOMException("The operation was aborted.", "AbortError"), "Neizdevās.")).toContain("neatbildēja laikā");
  });

  it("cilvēkam rakstīts teksts paliek, tukša kļūda dod rezerves tekstu", () => {
    expect(adminErrorLv(new Error("PDF ir par lielu (max 20 MB)."), "Neizdevās.")).toBe("PDF ir par lielu (max 20 MB).");
    expect(adminErrorLv(undefined, "Neizdevās.")).toBe("Neizdevās.");
    expect(adminErrorLv("", "Neizdevās.")).toBe("Neizdevās.");
  });
});
