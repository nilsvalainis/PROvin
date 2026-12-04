import { describe, expect, it } from "vitest";

import {
  isSafeB2bDemoOfferId,
  isSafeB2bDemoOrderId,
  isSafeB2bDemoSlug,
  isSafeB2bDemoTenantId,
  isSafeB2bDemoUserId,
  normalizeB2bDemoEmail,
  normalizeB2bDemoSlug,
} from "@/lib/b2b-demo-ids";

describe("b2b-demo-ids", () => {
  it("validē ID prefiksus", () => {
    expect(isSafeB2bDemoTenantId("tnt_demo01")).toBe(true);
    expect(isSafeB2bDemoTenantId("bad")).toBe(false);
    expect(isSafeB2bDemoUserId("usr_abcd12")).toBe(true);
    expect(isSafeB2bDemoOrderId("ord_abcd12")).toBe(true);
    expect(isSafeB2bDemoOfferId("off_abcd12")).toBe(true);
  });

  it("validē slug", () => {
    expect(isSafeB2bDemoSlug("demo-salons")).toBe(true);
    expect(isSafeB2bDemoSlug("-bad")).toBe(false);
  });

  it("normalizē e-pastu un slug", () => {
    expect(normalizeB2bDemoEmail("  Demo@Example.LV ")).toBe("demo@example.lv");
    expect(normalizeB2bDemoSlug("  SIA Demo Auto! ")).toBe("sia-demo-auto");
    expect(normalizeB2bDemoSlug("")).toBe("");
  });
});