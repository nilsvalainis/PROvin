import { describe, expect, it } from "vitest";
import { emptyConsultationSlot } from "@/lib/admin-consultation-draft-types";
import {
  consultationClientTabLevel,
  consultationSlotTabLevel,
  consultationSummaryTabLevel,
} from "@/lib/consultation-tab-status";

describe("consultationClientTabLevel", () => {
  it("tukšs, daļēji, pilns", () => {
    expect(consultationClientTabLevel({ customerName: "", customerEmail: "", customerPhone: "" })).toBe("empty");
    expect(consultationClientTabLevel({ customerName: "Anna", customerEmail: "", customerPhone: "" })).toBe("partial");
    expect(
      consultationClientTabLevel({ customerName: "Anna", customerEmail: "a@example.com", customerPhone: "+37120000000" }),
    ).toBe("complete");
  });
});

describe("consultationSummaryTabLevel", () => {
  it("tukšs bez IRISS apstiprinājuma, citādi gatavs", () => {
    expect(consultationSummaryTabLevel("")).toBe("empty");
    expect(consultationSummaryTabLevel("  ")).toBe("empty");
    expect(consultationSummaryTabLevel("Saskaņots ar IRISS")).toBe("complete");
  });
});

describe("consultationSlotTabLevel", () => {
  it("tukšs slots ir empty", () => {
    expect(consultationSlotTabLevel(emptyConsultationSlot())).toBe("empty");
  });

  it("daļēji aizpildīts: tikai saite un cena", () => {
    const slot = { ...emptyConsultationSlot(), listingUrl: "https://example.com/auto", salePrice: "12500" };
    expect(consultationSlotTabLevel(slot)).toBe("partial");
  });

  it("visi trīs teksta lauki dod partial pat bez avotiem", () => {
    const slot = {
      ...emptyConsultationSlot(),
      ieteikumiApskatei: "Krāsas mērītājs",
      cenasAtbilstiba: "Cena tirgū",
      kopsavilkums: "OK",
    };
    expect(consultationSlotTabLevel(slot)).toBe("partial");
  });
});