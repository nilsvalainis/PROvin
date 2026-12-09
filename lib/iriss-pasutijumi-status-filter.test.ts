import { describe, expect, it } from "vitest";
import {
  IRISS_LIST_STATUS_DEFAULT_FILTER,
  isKnownFilterStatus,
  parseIrissListStatusFilter,
} from "@/lib/iriss-pasutijumi-status-filter";

describe("parseIrissListStatusFilter", () => {
  it("uses defaults when input null", () => {
    expect(parseIrissListStatusFilter(null)).toEqual({ ...IRISS_LIST_STATUS_DEFAULT_FILTER });
  });

  it("reads v4 stage object", () => {
    const raw = JSON.stringify({ searching: false, offered: true, reserved: true, transit: false, sold: true, inactive: false });
    const parsed = parseIrissListStatusFilter(raw);
    expect(parsed.offered).toBe(true);
    expect(parsed.sold).toBe(true);
    expect(parsed.searching).toBe(false);
  });

  it("migrates legacy v3 active/reserved flags", () => {
    const legacy = JSON.stringify({ active: true, reserved: false, completed: true, inactive: false });
    const parsed = parseIrissListStatusFilter(null, legacy);
    expect(parsed.searching).toBe(true);
    expect(parsed.offered).toBe(true);
    expect(parsed.reserved).toBe(false);
    expect(parsed.transit).toBe(false);
    expect(parsed.sold).toBe(true);
  });

  it("falls back when all stages disabled", () => {
    const raw = JSON.stringify({ searching: false, offered: false, reserved: false, transit: false, sold: false, inactive: false });
    expect(parseIrissListStatusFilter(raw)).toEqual({ ...IRISS_LIST_STATUS_DEFAULT_FILTER });
  });

  it("falls back on invalid JSON", () => {
    expect(parseIrissListStatusFilter("{bad")).toEqual({ ...IRISS_LIST_STATUS_DEFAULT_FILTER });
  });
});

describe("isKnownFilterStatus", () => {
  it("knows order stages", () => {
    expect(isKnownFilterStatus("transit")).toBe(true);
    expect(isKnownFilterStatus("unknown")).toBe(false);
  });
});