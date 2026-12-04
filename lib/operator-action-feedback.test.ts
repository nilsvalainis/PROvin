import { describe, expect, it } from "vitest";
import {
  OPERATOR_SAVE_FAILED_LV,
  sanitizeOperatorMessage,
} from "@/lib/operator-action-feedback";

describe("sanitizeOperatorMessage", () => {
  it("replaces HTTP status snippets", () => {
    expect(sanitizeOperatorMessage("Ielāde neizdevās (HTTP 502)", OPERATOR_SAVE_FAILED_LV)).toBe(OPERATOR_SAVE_FAILED_LV);
    expect(sanitizeOperatorMessage("Neizdevās saglabāt (404).", OPERATOR_SAVE_FAILED_LV)).toBe(OPERATOR_SAVE_FAILED_LV);
  });

  it("replaces English technical tokens", () => {
    expect(sanitizeOperatorMessage("TypeError: Failed to fetch", OPERATOR_SAVE_FAILED_LV)).toBe(OPERATOR_SAVE_FAILED_LV);
    expect(sanitizeOperatorMessage("network_error", OPERATOR_SAVE_FAILED_LV)).toBe(OPERATOR_SAVE_FAILED_LV);
  });

  it("keeps short Latvian operator text", () => {
    const lv = "Nav derīga VIN vai LV numurzīmes.";
    expect(sanitizeOperatorMessage(lv, OPERATOR_SAVE_FAILED_LV)).toBe(lv);
  });
});