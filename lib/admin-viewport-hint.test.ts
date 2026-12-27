import { describe, expect, it } from "vitest";
import { ADMIN_IOS_MQ, ADMIN_MOBILE_MQ } from "@/lib/admin-mobile-shell";
import { adminViewportMatches, parseAdminColorSchemeHint, parseAdminViewportHint } from "@/lib/admin-viewport-hint";

describe("admina loga platuma norāde serverim", () => {
  it("sīkdatnē der tikai saprātīgs platums pikseļos", () => {
    expect(parseAdminViewportHint("390")).toBe(390);
    expect(parseAdminViewportHint(" 1280 ")).toBe(1280);
    for (const bad of [undefined, null, "", "abc", "39", "99999", "390px", "-390", "1e3"]) {
      expect(parseAdminViewportHint(bad)).toBeNull();
    }
  });

  it("krāsu režīmam der tikai dark vai light", () => {
    expect(parseAdminColorSchemeHint("dark")).toBe("dark");
    expect(parseAdminColorSchemeHint("light")).toBe("light");
    expect(parseAdminColorSchemeHint("Dark")).toBeNull();
    expect(parseAdminColorSchemeHint(undefined)).toBeNull();
  });

  it("serveris izvēlas to pašu izkārtojumu, ko pārlūks ar šo platumu", () => {
    expect(adminViewportMatches(ADMIN_MOBILE_MQ, 390)).toBe(true);
    expect(adminViewportMatches(ADMIN_MOBILE_MQ, 320)).toBe(true);
    expect(adminViewportMatches(ADMIN_MOBILE_MQ, 900)).toBe(false);
    expect(adminViewportMatches(ADMIN_IOS_MQ, 900)).toBe(true);
    expect(adminViewportMatches(ADMIN_IOS_MQ, 1280)).toBe(false);
    expect(adminViewportMatches("(min-width: 768px)", 1280)).toBe(true);
    expect(adminViewportMatches("(min-width: 768px) and (max-width: 1023px)", 900)).toBe(true);
    expect(adminViewportMatches("(min-width: 768px) and (max-width: 1023px)", 1280)).toBe(false);
  });

  it("vaicājumu, ko serveris nevar zināt (piem. pirksts vai pele), nemin", () => {
    expect(adminViewportMatches("(max-width: 767px) and (pointer: coarse)", 390)).toBe(false);
    expect(adminViewportMatches("(prefers-color-scheme: dark)", 390)).toBe(false);
  });
});
