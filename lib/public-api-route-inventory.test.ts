import { describe, expect, it } from "vitest";
import { DOCUMENTED_PUBLIC_API_ROUTES, listPublicApiRoutePaths } from "@/lib/public-api-route-inventory";

describe("publisko API maršrutu inventārs", () => {
  it("repo skenējums sakrīt ar dokumentēto sarakstu", () => {
    const discovered = listPublicApiRoutePaths();
    expect(discovered).toEqual([...DOCUMENTED_PUBLIC_API_ROUTES]);
  });
});