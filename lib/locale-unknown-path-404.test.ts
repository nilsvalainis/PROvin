import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

/**
 * Nezināms /lv/<ceļš> nedrīkst mest 500: catch-all izsauc notFound(), layout noraida neesošu locale.
 */
describe("nezināms publisks locale ceļš -> 404, ne 500", () => {
  it("app/[locale]/[...rest]/page.tsx izsauc notFound()", () => {
    const src = readFileSync("app/[locale]/[...rest]/page.tsx", "utf8");
    expect(src).toMatch(/notFound\s*\(/);
    expect(src).not.toMatch(/throw\s+new\s+Error/);
  });

  it("locale layout noraida neesošu locale ar notFound()", () => {
    const src = readFileSync("app/[locale]/layout.tsx", "utf8");
    expect(src).toMatch(/routing\.locales\.includes/);
    expect(src).toMatch(/notFound\s*\(/);
  });

  it("eksistē lokalizētais not-found ar tulkojumiem", () => {
    expect(readFileSync("app/[locale]/not-found.tsx", "utf8")).toMatch(/useTranslations\("Misc"\)/);
  });
});