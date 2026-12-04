import { describe, expect, it } from "vitest";

/** Saskaņā ar docs/audits/tooltips.md (bez TIP-038 «nav parāds»). Atjaunini kopā ar tabulu. */
export const TOOLTIPS_KNOWN_DEBT_COUNT = 40;

const TOOLTIP_DEBT: readonly { id: string; summary: string }[] = [
  { id: "TIP-001", summary: "Vienots tooltip kanons starp AdminInfoTip, popoveriem un title=" },
  { id: "TIP-002", summary: "AdminWhatsAppOpenButton labeled: aria-label" },
  { id: "TIP-003", summary: "AdminWhatsAppOpenButton Zvanīt: aria-label" },
  { id: "TIP-004", summary: "AdminWhatsAppOpenButton disabled icon: nav aria-hidden" },
  { id: "TIP-005", summary: "AdminWhatsApp compact: title un aria-label vienoti" },
  { id: "TIP-006", summary: "AdminWhatsApp pill: title un aria-label vienoti" },
  { id: "TIP-007", summary: "AdminWhatsAppIconButton disabled: nav aria-hidden" },
  { id: "TIP-008", summary: "AdminWhatsAppPdfSendButton icon: title/aria-label saskaņa" },
  { id: "TIP-009", summary: "AdminSidebar Iziet collapsed: aria-label" },
  { id: "TIP-010", summary: "AdminSidebar nav Link collapsed: aria-label" },
  { id: "TIP-011", summary: "AdminSidebar collapsed: nepaļauties tikai uz title" },
  { id: "TIP-012", summary: "IrissOrderRoomHitCard ★: aria-label" },
  { id: "TIP-013", summary: "IrissOrderRoomHitCard ✕: aria-label" },
  { id: "TIP-014", summary: "IrissListingVehicleCard foto overlay ★/✕: aria-label" },
  { id: "TIP-015", summary: "IrissListingVehicleCard saraksta ★/✕: aria-label" },
  { id: "TIP-016", summary: "Favorītu LV teksti: HitCard vs ListDrawer" },
  { id: "TIP-017", summary: "IrissScanFinds Saglabāt vs Favorīts terminoloģija" },
  { id: "TIP-018", summary: "AdminFieldResetButton: Nodzēst vs Dzēst vienotība" },
  { id: "TIP-019", summary: "AdminClearSourceBlockButton: dzēšanas verbs" },
  { id: "TIP-020", summary: "AdminAiPolishTextareaShell reset: Nodzēst lauku" },
  { id: "TIP-021", summary: "AutoparksV2Iegade zīmulis/miskaste: aria-label" },
  { id: "TIP-022", summary: "PdPhotoSorter ‹›: title vai dokumentēts aria-only" },
  { id: "TIP-023", summary: "Tp5DesktopFeatureIconRow: dekoratīvas ikonas semantika" },
  { id: "TIP-024", summary: "Tp5DesktopFeatureIconRow FeatureTooltip: touch pieejamība" },
  { id: "TIP-025", summary: "AzvinHero feature rinda: kā Tp5 hover hints" },
  { id: "TIP-026", summary: "B2bPartnerCatalog GuaranteeInfoTip: kopīgs pattern" },
  { id: "TIP-027", summary: "OrderDetailWorkspace portfelis/sūtīt: garš title hints" },
  { id: "TIP-028", summary: "OrderDetailWorkspace wizard punkts: aizpildījums aria-label" },
  { id: "TIP-029", summary: "AdminAiPolish ✨: title un aria-label vienoti" },
  { id: "TIP-030", summary: "AdminOrderNote: hover tooltip touch" },
  { id: "TIP-031", summary: "DzintarzemeTameSection: Noņemt vs Dzēst" },
  { id: "TIP-032", summary: "AzvinLocaleSwitcher: LV aria-label" },
  { id: "TIP-033", summary: "AdminWhatsAppPdfSendButton disabled span: nav aria-hidden" },
  { id: "TIP-034", summary: "AdminMobileChrome atpakaļ: title opcija" },
  { id: "TIP-035", summary: "B2bPartnerBulkVin remove: title opcija" },
  { id: "TIP-036", summary: "AdminSourceBlockHeader ↗: title opcija" },
  { id: "TIP-037", summary: "IrissListingCardActions Detalizēti: aria-label responsive" },
  { id: "TIP-039", summary: "partner.json walletTopupTooltip atslēgas nosaukums" },
  { id: "TIP-040", summary: "AdminManualBannersEditor dzēst: title/aria-label vienoti" },
  { id: "TIP-041", summary: "scripts/b2b-partner-catalog.html: nav em dash title" },
];

describe("tooltip audita parāds", () => {
  it("TOOLTIPS_KNOWN_DEBT_COUNT sakrīt ar TODO sarakstu", () => {
    expect(TOOLTIP_DEBT.length).toBe(TOOLTIPS_KNOWN_DEBT_COUNT);
  });

  for (const { id, summary } of TOOLTIP_DEBT) {
    it.todo(`${id}: ${summary}`);
  }
});