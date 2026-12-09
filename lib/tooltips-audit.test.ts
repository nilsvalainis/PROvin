import { describe, expect, it } from "vitest";

/** Atlikušais parāds pēc 2. solis (sk. docs/audits/tooltips.md). */
export const TOOLTIPS_KNOWN_DEBT_COUNT = 21;

const TOOLTIP_DEBT: readonly { id: string; summary: string }[] = [
  { id: "TIP-001", summary: "Vienots tooltip kanons starp AdminInfoTip, popoveriem un title=" },
  { id: "TIP-005", summary: "AdminWhatsApp compact: title un aria-label vienoti" },
  { id: "TIP-016", summary: "Favorītu LV teksti: HitCard vs ListDrawer" },
  { id: "TIP-017", summary: "IrissScanFinds Saglabāt vs Favorīts terminoloģija" },
  { id: "TIP-018", summary: "AdminFieldResetButton: Nodzēst vs Dzēst vienotība" },
  { id: "TIP-019", summary: "AdminClearSourceBlockButton: dzēšanas verbs" },
  { id: "TIP-020", summary: "AdminAiPolishTextareaShell reset: Nodzēst lauku" },
  { id: "TIP-022", summary: "PdPhotoSorter ‹›: title vai dokumentēts aria-only" },
  { id: "TIP-023", summary: "Tp5DesktopFeatureIconRow: dekoratīvas ikonas semantika" },
  { id: "TIP-024", summary: "Tp5DesktopFeatureIconRow FeatureTooltip: touch pieejamība" },
  { id: "TIP-025", summary: "AzvinHero feature rinda: kā Tp5 hover hints" },
  { id: "TIP-026", summary: "B2bPartnerCatalog GuaranteeInfoTip: kopīgs pattern" },
  { id: "TIP-027", summary: "OrderDetailWorkspace portfelis/sūtīt: garš title hints" },
  { id: "TIP-030", summary: "AdminOrderNote: hover tooltip touch" },
  { id: "TIP-031", summary: "DzintarzemeTameSection: Noņemt vs Dzēst" },
  { id: "TIP-032", summary: "AzvinLocaleSwitcher: LV aria-label" },
  { id: "TIP-034", summary: "AdminMobileChrome atpakaļ: title opcija" },
  { id: "TIP-035", summary: "B2bPartnerBulkVin remove: title opcija" },
  { id: "TIP-036", summary: "AdminSourceBlockHeader ↗: title opcija" },
  { id: "TIP-037", summary: "IrissListingCardActions Detalizēti: aria-label responsive" },
  { id: "TIP-039", summary: "partner.json walletTopupTooltip atslēgas nosaukums" },
];

describe("tooltip audita parāds", () => {
  it("TOOLTIPS_KNOWN_DEBT_COUNT sakrīt ar TODO sarakstu", () => {
    expect(TOOLTIP_DEBT.length).toBe(TOOLTIPS_KNOWN_DEBT_COUNT);
  });

  for (const { id, summary } of TOOLTIP_DEBT) {
    it.todo(`${id}: ${summary}`);
  }
});