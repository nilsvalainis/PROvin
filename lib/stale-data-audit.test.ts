import { describe, it, expect } from "vitest";

/**
 * Atvērtie parādi (it.todo) + statuss: skatīt `docs/audits/stale-data-caching.md`.
 * Salabotie SD-001,002,006-010 vairs nav šeit.
 */
export const STALE_DATA_KNOWN_DEBT_COUNT = 10;

describe("stale-data-caching audit debt", () => {
  it("tracks known debt count constant", () => {
    expect(STALE_DATA_KNOWN_DEBT_COUNT).toBe(10);
  });

  it.todo("SD-003: public locale pages revalidate or dynamic when prices or FAQ change (lēmums Claude/Nils)");
  it.todo("SD-004: Black Friday env switch works without full rebuild (lēmums Claude/Nils)");
  it.todo("SD-005: pricing hero amounts match checkout source after deploy policy (lēmums Claude/Nils)");
  it.todo("SD-011: blog ISR fallback when revalidatePath fails (lēmums Claude/Nils)");
  it.todo("SD-012: sitemap revalidate includes new blog slugs promptly (lēmums Claude/Nils)");
  it.todo("SD-013: listing-peek and b2b partner 3s read cache badge lag");
  it.todo("SD-014: provin-kb catalogCache reset on yaml updates in dev");
  it.todo("SD-015: ECB daily rates cache midnight edge across instances");
  it.todo("SD-016: unstable_cache uses tags if introduced");
  it.todo("SD-017: react/cache wrappers stay request-scoped only");
});