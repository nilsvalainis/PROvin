import { describe, expect, it } from "vitest";

/** Saskaņā ar docs/audits/pwa-manifest.md atradumu skaitu (implementācijas parāds). */
export const PWA_MANIFEST_KNOWN_DEBT_COUNT = 18;

const PWA_MANIFEST_DEBT_IDS = [
  "PWA-001",
  "PWA-002",
  "PWA-003",
  "PWA-004",
  "PWA-005",
  "PWA-006",
  "PWA-007",
  "PWA-008",
  "PWA-009",
  "PWA-010",
  "PWA-011",
  "PWA-012",
  "PWA-013",
  "PWA-014",
  "PWA-015",
  "PWA-016",
  "PWA-017",
  "PWA-018",
] as const;

describe("PWA manifest audits (known debt)", () => {
  it("keeps debt ID list aligned with PWA_MANIFEST_KNOWN_DEBT_COUNT", () => {
    expect(PWA_MANIFEST_DEBT_IDS.length).toBe(PWA_MANIFEST_KNOWN_DEBT_COUNT);
  });

  it.todo("PWA-001: publiskajai vietnei nav web app manifest");
  it.todo("PWA-002: publiskais theme-color bez prefers-color-scheme");
  it.todo("PWA-003: publiskajai vietnei nav appleWebApp metadata");
  it.todo("PWA-004: PRO admin manifest trūkst 192x192 un maskable ikonu");
  it.todo("PWA-005: PRO admin manifest izmanto kopīgās /icon un /apple-icon");
  it.todo("PWA-006: PRO admin manifest theme_color nesakrīt ar tumšo runtime");
  it.todo("PWA-007: IRISS manifest theme_color nesakrīt ar tumšo runtime");
  it.todo("PWA-008: PRO admin nav explicit icons metadata kā IRISS");
  it.todo("PWA-009: PRO manifest scope /admin/ aptver arī IRISS ceļus");
  it.todo("PWA-010: B2B partneriem nav web app manifest un konta appleWebApp");
  it.todo("PWA-011: B2B partneru konts manto publiskās PROVIN.LV ikonas");
  it.todo("PWA-012: B2B demo nav PWA manifest un apple-touch");
  it.todo("PWA-013: B2B demo zīmola nosaukums un krāsa nav vienota ar manifest");
  it.todo("PWA-014: admin manifesti nav aiz middleware auth (apzināti)");
  it.todo("PWA-015: admin manifestiem un ikonām trūkst X-Robots-Tag");
  it.todo("PWA-016: admin manifestiem trūkst explicit Cache-Control");
  it.todo("PWA-017: PRO admin start_url ir dashboard nevis cits mobilais entry");
  it.todo("PWA-018: IRISS start_url vienmēr ved uz pasutijumi (dokumentēts OK)");
});