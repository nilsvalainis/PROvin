/** 23.12.2026: ātrajā vērtējumā e.csdd ārvalstu nobraukums palika neparsēts RAW tekstā. */
import { describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));

import { mergeSourceBlocksWithDefaults } from "@/lib/admin-source-blocks";
import { applySmartIdResults } from "@/lib/quick-eval-auto";
import { ECSDD_RAW_LV_ABROAD } from "@/lib/vin-scan/__fixtures__/ecsdd-smartid-2026-11-26";

const NOW = "2026-12-23T03:00:00Z";
const doc = { ltab: undefined } as never;
const run = (blocks: ReturnType<typeof mergeSourceBlocksWithDefaults>, rawText: string | undefined = ECSDD_RAW_LV_ABROAD) =>
  applySmartIdResults(doc, blocks, { step: { state: "done" }, rawText } as never, { step: { state: "done" } } as never, NOW).blocks;

describe("ātrais vērtējums: e.csdd rezultāts CSDD blokā", () => {
  it("nobraukums (arī ārvalstu) un RAW nonāk laukos", () => {
    const b = run(mergeSourceBlocksWithDefaults(null));
    expect(b.csdd.rawUnprocessedData).toContain("Nobraukum");
    expect((b.csdd.mileageHistory ?? []).length).toBeGreaterThan(1);
  });
  it("agrāk saglabāts neparsēts tas pats teksts tiek nolasīts; operatora cits RAW un komentārs paliek", () => {
    const old = mergeSourceBlocksWithDefaults(null);
    old.csdd = { ...old.csdd, rawUnprocessedData: ECSDD_RAW_LV_ABROAD, comments: "Mans komentārs" };
    const b = run(old);
    expect((b.csdd.mileageHistory ?? []).length).toBeGreaterThan(1);
    expect(b.csdd.comments).toBe("Mans komentārs");
    const own = mergeSourceBlocksWithDefaults(null);
    own.csdd = { ...own.csdd, rawUnprocessedData: "operatora teksts" };
    expect(run(own)).toBe(own);
  });
  it("bez rezultāta nekas nemainās", () => {
    const b = mergeSourceBlocksWithDefaults(null);
    expect(run(b, "")).toBe(b);
  });
});
