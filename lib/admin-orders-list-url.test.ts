import { describe, expect, it } from "vitest";
import { patchAdminOrdersListSearchParams } from "@/lib/admin-orders-list-url";

describe("admin-orders-list-url", () => {
  it("PG-005: meklēšana un kārtošana neskar limit", () => {
    const base = new URLSearchParams("limit=100&show_all=1&q=old");
    const next = patchAdminOrdersListSearchParams(base, { q: "ZZ999ZZTESTVIN001" });
    expect(next.get("limit")).toBe("100");
    expect(next.get("show_all")).toBe("1");
    expect(next.get("q")).toBe("ZZ999ZZTESTVIN001");
    const sorted = patchAdminOrdersListSearchParams(next, { sort: "oldest" });
    expect(sorted.get("limit")).toBe("100");
    expect(sorted.get("sort")).toBe("oldest");
  });
});