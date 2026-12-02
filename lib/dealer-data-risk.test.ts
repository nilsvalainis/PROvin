import { describe, expect, it } from "vitest";
import {
  DEALER_NEW_IN_LATVIA_ADMIN_MESSAGE,
  dealerCoverageBadge,
  dealerDataRisk,
  dealerRiskMonthIndex,
  dealerSendDefaultWithRisk,
  isDealerNewInLatvia,
} from "@/lib/dealer-data-risk";
import { forecast } from "@/lib/dealer-coverage-forecast";
import type { AutoRecordsServiceWorkRow } from "@/lib/auto-records-service-works";

const NOW = new Date("2026-12-02T10:00:00Z");

function row(date: string, works = "Apkope"): AutoRecordsServiceWorkRow {
  return { date, odometer: "", location: "", works } as AutoRecordsServiceWorkRow;
}

describe("dealerRiskMonthIndex", () => {
  it("ISO, LV datums, mēnesis/gads, gads", () => {
    expect(dealerRiskMonthIndex("2016-05-14")).toBe(2016 * 12 + 4);
    expect(dealerRiskMonthIndex("14.05.2016")).toBe(2016 * 12 + 4);
    expect(dealerRiskMonthIndex("05/2016")).toBe(2016 * 12 + 4);
    expect(dealerRiskMonthIndex("2016")).toBe(2016 * 12);
    expect(dealerRiskMonthIndex("")).toBeNull();
  });
});

describe("isDealerNewInLatvia (Nils 02.12, VF1KZ0Z0H55807710)", () => {
  it("1. reģistrācija = 1. reģistrācija Latvijā, bez iepriekšējās valsts -> jauns LV", () => {
    expect(isDealerNewInLatvia({ firstRegistration: "2016-03-10", firstRegistrationLatvia: "2016-03-10" })).toBe(true);
  });
  it("CSDD izdruka: pasaules datums notīrīts (sakrīt ar LV) + izlaiduma gads tas pats -> jauns LV", () => {
    expect(isDealerNewInLatvia({ firstRegistration: "", firstRegistrationLatvia: "2016-03-10", modelYear: "2016" })).toBe(true);
  });
  it("ievests: iepriekšējās reģistrācijas valsts Vācija -> nav", () => {
    expect(
      isDealerNewInLatvia({ firstRegistration: "2016-03-10", firstRegistrationLatvia: "2016-03-10", previousRegistrationCountry: "Vācija" }),
    ).toBe(false);
  });
  it("ievests: LV reģistrācija gadus vēlāk -> nav", () => {
    expect(isDealerNewInLatvia({ firstRegistration: "2014-06-01", firstRegistrationLatvia: "2019-02-11" })).toBe(false);
  });
  it("nav datu / tikai LV datums bez gada -> nav (nezinām)", () => {
    expect(isDealerNewInLatvia(null)).toBe(false);
    expect(isDealerNewInLatvia({ firstRegistrationLatvia: "2016-03-10" })).toBe(false);
  });
  it("CSDD API registry snapshot", () => {
    expect(
      isDealerNewInLatvia({ firstRegistrationLatvia: "2020-01-20", registry: { data: { firstRegistrationIso: "2020-01-20" } } }),
    ).toBe(true);
  });
});

describe("dealerDataRisk", () => {
  it("jauns LV -> sarkans, noklusējums «Datu nav (atmaksa)»", () => {
    const r = dealerDataRisk({ csdd: { firstRegistration: "2016-03-10", firstRegistrationLatvia: "2016-03-10" }, now: NOW });
    expect(r.newInLatvia).toBe(true);
    expect(r.suggestNoData).toBe(true);
    expect(r.tone).toBe("red");
    expect(r.message).toBe(DEALER_NEW_IN_LATVIA_ADMIN_MESSAGE);
    expect(dealerSendDefaultWithRisk("ready", r)).toBe("no_data");
  });
  it("1 ieraksts 10 gadus vecam auto -> sarkans «maz ierakstu»", () => {
    const r = dealerDataRisk({
      csdd: { firstRegistration: "2016-03-10", firstRegistrationLatvia: "2018-01-10", previousRegistrationCountry: "Vācija" },
      autoRecords: { serviceWorks: [row("18.06.2019")] },
      now: NOW,
    });
    expect(r.newInLatvia).toBe(false);
    expect(r.records?.count).toBe(1);
    expect(r.suggestNoData).toBe(true);
    expect(r.tone).toBe("red");
    expect(r.message).toContain("Maz dīlera ierakstu: 1 ieraksts par 11 gadiem");
  });
  it("3 ieraksti 12 gadiem -> reti (>36 mēn./ieraksts), dzeltens", () => {
    const r = dealerDataRisk({
      csdd: { firstRegistration: "2014-11-01" },
      autoRecords: { serviceWorks: [row("2015-11-01"), row("2017-11-01"), row("2019-11-01")] },
      now: NOW,
    });
    expect(r.records?.sparse).toBe(true);
    expect(r.tone).toBe("amber");
    expect(r.suggestNoData).toBe(true);
  });
  it("daudz ierakstu -> nav brīdinājuma, noklusējums paliek", () => {
    const works = Array.from({ length: 8 }, (_, i) => row(`${2017 + i}-05-01`));
    const r = dealerDataRisk({ csdd: { firstRegistration: "2016-03-10" }, autoRecords: { serviceWorks: works }, now: NOW });
    expect(r.suggestNoData).toBe(false);
    expect(r.message).toBeNull();
    expect(dealerSendDefaultWithRisk("ready", r)).toBe("ready");
  });
  it("jauns auto ar 1 ierakstu (<3 gadi) - nav «maz»", () => {
    const r = dealerDataRisk({ csdd: { firstRegistration: "2025-01-10", previousRegistrationCountry: "Vācija" }, autoRecords: { serviceWorks: [row("2026-01-10")] }, now: NOW });
    expect(r.suggestNoData).toBe(false);
  });
  it("ielase vēl nav (0 ierakstu) -> tikai jauns LV pārbaude", () => {
    const r = dealerDataRisk({ csdd: { firstRegistration: "2016-03-10" }, autoRecords: { serviceWorks: [] }, now: NOW });
    expect(r.records).toBeNull();
    expect(r.suggestNoData).toBe(false);
  });
  it("«Datu nav» / «Atcelts» noklusējumu nemaina", () => {
    expect(dealerSendDefaultWithRisk("cancelled", { suggestNoData: true })).toBe("cancelled");
    expect(dealerSendDefaultWithRisk("no_data", { suggestNoData: false })).toBe("no_data");
  });
});

describe("dealerCoverageBadge", () => {
  it("Audi 2013-2016 -> zems", () => {
    const b = dealerCoverageBadge(forecast("Audi", 2015));
    expect(b?.level).toBe("zema");
    expect(b?.text).toBe("Pārklājums: zems - Audi 2013-2016");
  });
  it("BMW -> augsts", () => {
    expect(dealerCoverageBadge(forecast("BMW", 2015))?.text).toMatch(/^Pārklājums: augsts - BMW/);
  });
  it("marka nav zināma -> null", () => {
    expect(dealerCoverageBadge(forecast("", null))).toBeNull();
  });
});

describe("admin UI: brīdinājums sūtīšanas logā (Nils 02.12)", async () => {
  const { renderHtml } = await import("@/lib/test-render");
  const { AdminDealerSendDialog } = await import("@/components/admin/AdminDealerSendDialog");
  const { AdminDealerRiskNotice } = await import("@/components/admin/AdminDealerRiskNotice");
  const React = await import("react");
  const risk = dealerDataRisk({ csdd: { firstRegistration: "2016-03-10", firstRegistrationLatvia: "2016-03-10" }, now: NOW });

  it("jauns LV: sarkans brīdinājums, «Datu nav (atmaksa)» teksts ar LV teikumu", () => {
    const html = renderHtml(
      React.createElement(AdminDealerSendDialog, {
        open: true,
        onClose: () => undefined,
        sessionId: "cs_live_test",
        vin: "VF1KZ0Z0H55807710",
        b2b: false,
        customerEmail: "klients@example.com",
        defaultSituation: dealerSendDefaultWithRisk("ready", risk),
        refundCents: 2499,
        pdfLang: "lv",
        onSent: () => undefined,
        risk,
        coverage: dealerCoverageBadge(forecast("Renault", 2016)),
      }),
    );
    expect(html).toContain('data-dealer-risk="new_in_latvia"');
    expect(html).toContain("Auto jauns iegādāts Latvijā");
    expect(html).toContain("data-dealer-coverage");
    expect(html).toContain("vietējo dīleru servisa ieraksti šajā datubāzē nav pieejami");
  });

  it("bez riska un pārklājuma - nekas netiek rādīts", () => {
    expect(renderHtml(React.createElement(AdminDealerRiskNotice, { risk: null, coverage: null }))).toBe("");
  });
});
