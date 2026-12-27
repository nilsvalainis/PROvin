import { describe, expect, it } from "vitest";
import { IRISS_ANCHORED_POPOVER_Z, placeAnchoredPopover } from "@/lib/iriss-anchored-popover";

describe("IRISS izvēlnes vieta", () => {
  it("zem pogas un virs pārējā satura", () => {
    const placed = placeAnchoredPopover({
      anchor: { top: 120, left: 282, right: 370, bottom: 156, width: 88, height: 36 },
      menu: { width: 136, height: 168 },
      viewport: { width: 390, height: 844 },
      align: "end",
    });
    expect(placed).toMatchObject({ placement: "below", top: 162, left: 234 });
    expect(IRISS_ANCHORED_POPOVER_Z).toBe(200);
  });
});
