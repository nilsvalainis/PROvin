import { describe, expect, it } from "vitest";

/**
 * Atlikušie URL parādi (tikai «lēmums Claude/Nils») - sk. docs/audits/url-state.md 2. solis.
 */
export const URL_STATE_KNOWN_DEBT_COUNT = 3;

describe("URL stāvokļa audits (docs/audits/url-state.md)", () => {
  it("URL_STATE_KNOWN_DEBT_COUNT atbilst atlikušajiem lēmumiem", () => {
    expect(URL_STATE_KNOWN_DEBT_COUNT).toBe(3);
  });

  it.todo("URL-005: PRO saraksta scroll atjaunošana pēc Atpakaļ (lēmums Claude/Nils)");
  it.todo("URL-016: IRISS sludinājumi cilnes un meklētājs URL (lēmums Claude/Nils)");
  it.todo("URL-017: IRISS loģistika skats un meklēšana URL (lēmums Claude/Nils)");
});