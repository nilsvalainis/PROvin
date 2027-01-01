import { describe, expect, it } from "vitest";

import { emptyAutoRecordsBlock, emptyVinRegistryBlock, mergeSourceBlocksWithDefaults, toPdfManualVendorBlocks } from "@/lib/admin-source-blocks";
import { emptyCarfaxReport, repairCarfaxReport, type CarfaxReport } from "@/lib/carfax-report-parse";
import { CARFAX_US_SUBARU_TEXT } from "@/lib/carfax-us-report-parse.fixtures";
import { parseCarfaxUsReportText } from "@/lib/carfax-us-report-parse";
import { normalizeCcVinBlock } from "@/lib/cc-vin-report";
import { buildDealerVisitSummary, buildDealerVisitSummaryHtml } from "@/lib/pdf-dealer-timeline";

/** Nils 01.01.2027: trešo pušu atskaitēs atsaukumu nav, bet servisa darbs un nobraukums nepazūd; dīlera kampaņa paliek. */
describe("atsaukumi avotu atskaitēs", () => {
  it("CARFAX ASV: «Recall performed» ar nobraukumu paliek kā servisa ieraksts, pārbaudes «Manufacturer Recall» nav", () => {
    const text = CARFAX_US_SUBARU_TEXT.replace("Vehicle serviced\n", "Vehicle serviced\nRecall performed\n");
    const now = new Date(Date.UTC(2026, 11, 2));
    const base = parseCarfaxUsReportText(CARFAX_US_SUBARU_TEXT, { now })!;
    const parsed = parseCarfaxUsReportText(text, { now })!;
    expect(JSON.stringify(parsed)).toContain("ražotāja atsaukuma darbi");
    const shown = repairCarfaxReport(parsed.report);
    expect(shown.quickChecks.map((q) => q.title).join()).not.toMatch(/recall/i);
    expect(shown.history.filter((e) => e.odometerKm)).toHaveLength(base.report.history.filter((e) => e.odometerKm).length);
  });

  it("jau saglabāta CARFAX atskaite: pārbaude un paziņojums ārā, paziņojuma nobraukums paliek", () => {
    const event = (x: Partial<CarfaxReport["history"][number]>) => ({ date: "01.02.2021", odometerKm: "", event: "", eventLv: "", country: "", details: [], kind: "other" as const, ...x });
    const shown = repairCarfaxReport({
      ...emptyCarfaxReport(),
      quickChecks: [
        { title: "Recalls", titleLv: "Atsaukumi", status: "ok", text: "There are currently no recalls", textLv: "Atsaukumu nav" },
        { title: "Taxi", titleLv: "Taksometrs", status: "ok", text: "Not used as taxi", textLv: "Nav lietots kā taksometrs" },
      ],
      history: [
        event({ event: "Vehicle recalled", eventLv: "Ražotāja atsaukums" }),
        event({ date: "05.03.2022", odometerKm: "84120", event: "Vehicle recalled", eventLv: "Ražotāja atsaukums" }),
      ],
    });
    expect(shown.quickChecks.map((q) => q.title)).toEqual(["Taxi"]);
    expect(shown.history.map((e) => [e.date, e.odometerKm, e.eventLv])).toEqual([["05.03.2022", "84120", "Odometra rādījums"]]);
  });

  it("CC-VIN un reģistru saglabātie bloki klientam bez atsaukumu rindām", () => {
    const cc = normalizeCcVinBlock({ checks: [{ label: "Ražotāja drošības atsaukumi", status: "2 ieraksti", severity: "alert" }, { label: "Zādzību ieraksti", status: "Nav", severity: "ok" }] });
    expect(cc.checks.map((c) => c.label)).toEqual(["Zādzību ieraksti"]);
    const blocks = mergeSourceBlocksWithDefaults({
      finnik: { ...emptyVinRegistryBlock(), statusRecords: "TAXI: Nē\nAtsaukumi: nav\nAPK derīga līdz: 01.02.2027" },
      carinfo: {
        ...emptyVinRegistryBlock(),
        timeline: [
          { date: "01.02.2021", event: "Ražotāja atsaukums", odometer: "", country: "Zviedrija" },
          { date: "03.02.2021", event: "Apskate izturēta", odometer: "91000", country: "Zviedrija" },
        ],
      },
    } as never);
    const pdf = JSON.stringify(toPdfManualVendorBlocks(blocks));
    expect(pdf).not.toMatch(/atsaukum/i);
    expect(pdf).toContain("APK derīga līdz");
    expect(pdf).toContain("91000");
  });

  it("dīlera kampaņa par šo auto paliek dīlera sadaļā", () => {
    const b = emptyAutoRecordsBlock();
    b.serviceWorks = [
      { date: "10.03.2020", odometer: "60000", location: "", works: "Apkope: eļļas maiņa" },
      { date: "10.03.2021", odometer: "97000", location: "", works: "Ražotāja atsaukuma kampaņa: programmatūras atjaunošana" },
    ];
    const merged = mergeSourceBlocksWithDefaults({ auto_records: b }).auto_records;
    expect(merged.serviceWorks?.map((w) => w.works).join()).toContain("atsaukuma kampaņa");
    expect(buildDealerVisitSummary(merged.serviceWorks ?? [])?.campaignsDone).toBe(true);
    expect(buildDealerVisitSummaryHtml(merged.serviceWorks ?? [])).toContain("Kampaņas veiktas");
  });
});
