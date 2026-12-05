/**
 * 03.12 (Nils): notikuma vieta laika joslā (PDF - tikai saturs, admin - pilsētas zem gadiem) un
 * «Komplektācija» zvaigznes / telefonā sakļauta sadaļa. Viltoti VIN un dati.
 */
import { describe, expect, it } from "vitest";
import { AdminOrderCountryTimelineStrip } from "@/components/admin/AdminOrderCountryTimelineStrip";
import { AdminOutvinDealerReportFields } from "@/components/admin/AdminOutvinDealerReportFields";
import {
  attachCitiesToCountrySegments,
  countryTimelineCitiesLabel,
  type CountryTimelineSegment,
} from "@/lib/admin-pro-overview-bars";
import { createDefaultSourceBlocks } from "@/lib/admin-source-blocks";
import { buildPdfLifecycleTimelineHtml, type ClientReportPayload } from "@/lib/client-report-html";
import { eventLocationCity, eventLocationCityName } from "@/lib/event-location-city";
import { buildOutvinDealerEquipmentPdfHtml } from "@/lib/outvin-dealer-pdf-html";
import { emptyOutvinDealerReport } from "@/lib/outvin-dealer-types";
import { equipmentHighlightKey } from "@/lib/pdf-equipment-groups";
import { renderHtml, renderText } from "@/lib/test-render";
import { lifecycleEventCityForCountry } from "@/lib/vehicle-lifecycle-timeline";
import { collectWorkspaceCityEvidence } from "@/lib/workspace-country-timeline";

describe("notikuma vietas pilsēta (konservatīvi)", () => {
  it("droša pilsēta no dažādiem avotu formātiem", () => {
    expect(eventLocationCity("Jelgava")).toEqual({ city: "Jelgava", countryIso: null });
    expect(eventLocationCity("Niederlassung Essen BMW AG, Essen")?.city).toBe("Essen");
    expect(eventLocationCity("Moller Auto Krasta, Krasta iela 54, Riga, LV-1003, Latvia")).toEqual({ city: "Riga", countryIso: "LV" });
    expect(eventLocationCity("Pon Center Volkswagen Utrecht, Landzigt 22, 3454 PE De Meern, Netherlands")?.city).toBe("De Meern");
    expect(eventLocationCity("Holmgrens Bil Värnamo, Bredastensvägen 4, SE-331 44 Värnamo, Sweden")?.city).toBe("Värnamo");
    expect(eventLocationCity("Autohaus Hoyer GmbH, Kräher Weg 33, 31582 Nienburg/Weser, Germany")?.city).toBe("Nienburg");
    expect(eventLocationCity("Autocenter Neustadt OHG, Industriestraße 1, 35279 Neustadt (Hessen), Germany")?.city).toBe("Neustadt");
    expect(eventLocationCity("Jack Demmer Lincoln, Dearborn, MI")).toEqual({ city: "Dearborn", countryIso: "US" });
    expect(eventLocationCity("Louwman Den Bosch, Zandzuigerstraat 13, 5222 AH 's-Hertogenbosch, Netherlands")?.city).toBe("'s-Hertogenbosch");
    expect(eventLocationCity("JENNES, LEUVENSESTEENWEG, 22, 1830 MACHELEN (BT), Belgium")?.city).toBe("Machelen");
  });

  it("nekādu minējumu: uzņēmums, dīlera ID, tikai valsts, iela", () => {
    for (const raw of [
      "",
      "Latvija",
      "Germany",
      "Renault dīleris",
      "Dīlera ID: 00027-1",
      "Autohaus Scholz GmbH",
      "Mercedes-Benz Köln, DE-50667",
      "AutoJuta Vilnius",
      "Moller Auto Lidosta",
      "Autobid",
      "Krasta iela 54",
    ]) {
      expect(eventLocationCityName(raw), raw).toBe("");
    }
  });

  it("PDF rāda pilsētu tikai, ja valsts sakrīt", () => {
    expect(lifecycleEventCityForCountry({ city: "Jelgava", country: "Latvija" })).toBe("Jelgava");
    expect(lifecycleEventCityForCountry({ city: "Essen", cityCountryIso: "DE", country: "Latvija" })).toBe("");
    expect(lifecycleEventCityForCountry({ city: "Essen", country: "" })).toBe("");
  });
});

describe("PDF laika josla - pilsēta pie valsts tajā pašā rindā (dizains nemainās)", () => {
  const payload = (location?: string) =>
    ({
      vin: "WVWZZZ1KZ9W000001",
      manualVendorBlocks: [
        {
          title: "AutoDNA",
          mileageRows: [],
          incidentRows: [],
          vehicleHistoryTimeline: [
            {
              date: "12.04.2024",
              country: "Latvija",
              description: "Tehniskā apskate",
              odometer: "392055",
              ...(location ? { location } : {}),
              includeInPdf: true,
            },
          ],
        },
      ],
    }) as unknown as ClientReportPayload;

  it("«Jelgava, Latvija» esošajā valsts elementā; bez vietas - kā līdz šim", () => {
    const withCity = buildPdfLifecycleTimelineHtml(payload("Jelgava"));
    expect(withCity).toMatch(/<span class="pdf-life-country[^"]*"><span class="pdf-country-flag"[^>]*>[^<]*<\/span><span>Jelgava, Latvija<\/span><\/span>/);
    const without = buildPdfLifecycleTimelineHtml(payload());
    expect(without).toMatch(/<span class="pdf-life-country[^"]*"><span class="pdf-country-flag"[^>]*>[^<]*<\/span><span>Latvija<\/span><\/span>/);
    // Nekādu jaunu klašu / elementu.
    const classes = (h: string) => [...new Set([...h.matchAll(/class="([^"]+)"/g)].map((m) => m[1]))].sort();
    expect(classes(withCity)).toEqual(classes(without));
  });

  it("adreses valsts nesakrīt ar notikuma valsti - pilsētu nerāda", () => {
    const html = buildPdfLifecycleTimelineHtml(payload("Niederlassung Essen BMW AG, Essen, Germany"));
    expect(html).not.toContain("Essen");
  });
});

describe("admin «Laika josla · visi avoti» - pilsētas zem gadiem", () => {
  const seg = (country: string, start: string, end: string): CountryTimelineSegment => {
    const ms = (d: string) => Date.UTC(Number(d.slice(6)), Number(d.slice(3, 5)) - 1, Number(d.slice(0, 2)));
    return { country, startMs: ms(start), endMs: ms(end), startYear: 0, endYear: 0, yearLabel: "" };
  };

  it("pilsētas pēc datuma un valsts; līdz 2, pārējās «+N»", () => {
    const segs = attachCitiesToCountrySegments(
      [seg("Vācija", "01.01.2017", "01.06.2019"), seg("Latvija", "01.07.2019", "01.01.2026")],
      [
        { date: "03.2018", city: "Köln", countryIso: "DE" },
        { date: "05.05.2018", city: "Hamburg", countryIso: null },
        { date: "12.04.2024", city: "Jelgava", countryIso: "LV" },
        { date: "28.05.2024", city: "Rīga", countryIso: "LV" },
        { date: "16.07.2025", city: "Tukums", countryIso: "LV" },
        { date: "17.07.2025", city: "Jelgava", countryIso: "LV" },
        { date: "02.03.2025", city: "Liepāja", countryIso: "LV" },
        // Valsts nesakrīt ar posmu - neliek.
        { date: "01.01.2020", city: "Essen", countryIso: "DE" },
      ],
    );
    expect(segs[0]!.cities).toEqual(["Köln", "Hamburg"]);
    expect(segs[1]!.cities).toEqual(["Jelgava", "Rīga", "Liepāja", "Tukums"]);
    expect(countryTimelineCitiesLabel(segs[1]!.cities)).toBe("Jelgava, Rīga +2");
    expect(countryTimelineCitiesLabel(segs[0]!.cities)).toBe("Köln, Hamburg");
    expect(countryTimelineCitiesLabel(undefined)).toBe("");
  });

  it("josla renderē pilsētu rindu (ellipsis CSS), pilnais saraksts title", () => {
    const blocks = createDefaultSourceBlocks();
    blocks.autodna = {
      ...blocks.autodna,
      serviceHistory: [
        { date: "12.04.2024", odometer: "392055", country: "Latvija" },
        { date: "16.07.2025", odometer: "401000", country: "Latvija" },
      ],
      vehicleHistoryTimeline: [
        { date: "12.04.2024", country: "Latvija", description: "Tehniskā apskate", location: "Jelgava" },
        { date: "28.05.2024", country: "Latvija", description: "Tehniskā apskate", location: "Rīga" },
        { date: "16.07.2025", country: "Latvija", description: "Tehniskā apskate", location: "Tukums" },
      ],
    };
    expect(collectWorkspaceCityEvidence(blocks).map((e) => e.city)).toEqual(["Jelgava", "Rīga", "Tukums"]);
    const html = renderHtml(<AdminOrderCountryTimelineStrip sourceBlocks={blocks} />);
    expect(html).toContain('<span class="provin-timeline-cities" data-testid="timeline-cities">Jelgava, Rīga +1</span>');
    expect(html).toContain("Latvija: 2024-25 · Jelgava, Rīga, Tukums");
  });
});

describe("admin «Komplektācija» - zvaigzne «Izcelt» un sakļaujama sadaļa (04.12)", () => {
  const report = {
    ...emptyOutvinDealerReport(),
    equipment: [
      { code: "S0337A", description: "M Sport package" },
      { code: "S06U3A", description: "BMW Live Cockpit Professional" },
      { code: "S0494A", description: "Seat heating driver/passenger" },
      { code: "S08KAA", description: "Oil service interval 24 months / 30.000 km" },
    ],
  };

  // 05.12: automātiskas izcelšanas nav - admins izceļ pats.
  const manual = {
    [equipmentHighlightKey("S0337A", "M Sport package")]: "on" as const,
    [equipmentHighlightKey("S0494A", "Seat heating driver/passenger")]: "on" as const,
  };

  it("sakļautā galvenē redzams «N pozīcijas · M izceltas» + izceltās; rindu nav", () => {
    const html = renderHtml(
      <AdminOutvinDealerReportFields report={report} onChange={() => {}} makeModel="BMW 530D" equipmentHighlights={manual} onEquipmentHighlightsChange={() => {}} />,
    );
    const text = renderText(
      <AdminOutvinDealerReportFields report={report} onChange={() => {}} makeModel="BMW 530D" equipmentHighlights={manual} onEquipmentHighlightsChange={() => {}} />,
    );
    // Bez manuālas izcelšanas - 0 izceltas.
    expect(
      renderText(<AdminOutvinDealerReportFields report={report} onChange={() => {}} makeModel="BMW 530D" onEquipmentHighlightsChange={() => {}} />),
    ).toContain("3 pozīcijas · 0 izceltas");
    // 3 aprīkojuma rindas (M Sport, Live Cockpit, sēdekļu apsilde) + 1 tehniskā (eļļas intervāls) apakšblokā.
    expect(text).toContain("3 pozīcijas · 2 izceltas");
    expect(html).toContain('aria-expanded="false"');
    expect(html).toContain('data-testid="equipment-highlight-list"');
    expect(html).not.toContain("equipment-highlight-toggle");
  });

  it("atvērta: katrai rindai poga (≥44px telefonā), izceltās atzīmētas", () => {
    const html = renderHtml(
      <AdminOutvinDealerReportFields report={report} onChange={() => {}} makeModel="BMW 530D" equipmentHighlights={manual} onEquipmentHighlightsChange={() => {}} initialOpen initialExtraOpen />,
    );
    const buttons = html.match(/data-testid="equipment-highlight-toggle"/g) ?? [];
    expect(buttons.length).toBe(4);
    expect(html).toContain("min-h-[44px] min-w-[44px]");
    // Telefonā kodus nerāda (tikai nosaukums + zvaigzne); datorā kods paliek.
    expect(html).toContain('<th class="w-28 px-1.5 py-0.5 max-md:hidden">Kods</th>');
    expect(html.match(/<td class="px-1\.5 py-0\.5 align-top max-md:hidden">/g)?.length).toBe(4);
    expect(html).toMatch(/aria-pressed="true"[^>]*aria-label="Noņemt izcelšanu: M Sport package"/);
    expect(html).toMatch(/aria-pressed="false"[^>]*aria-label="Izcelt: Oil service interval/);
    const rows = html.match(/<tr class="[^"]*"[^>]*>/g)!.filter((r) => r.includes("border-slate-100"));
    expect(rows.filter((r) => r.includes('data-highlighted="1"')).length).toBe(2);
  });

  it("manuālā izvēle pārraksta automātisko arī PDF", () => {
    const highlights = {
      [equipmentHighlightKey("S0337A", "M Sport package")]: "off" as const,
      [equipmentHighlightKey("S08KAA", "Oil service interval 24 months / 30.000 km")]: "on" as const,
    };
    const html = renderHtml(
      <AdminOutvinDealerReportFields
        report={report}
        onChange={() => {}}
        makeModel="BMW 530D"
        equipmentHighlights={highlights}
        onEquipmentHighlightsChange={() => {}}
        initialOpen
        initialExtraOpen
      />,
    );
    expect(html).toMatch(/aria-pressed="false"[^>]*aria-label="Izcelt \(izcelšana noņemta\): M Sport package"/);
    expect(html).toMatch(/aria-pressed="true"[^>]*aria-label="Noņemt izcelšanu: Oil service interval/);
    const pdf = buildOutvinDealerEquipmentPdfHtml(
      { ...report, equipment: [...report.equipment, ...Array.from({ length: 6 }, (_, i) => ({ code: `X${i}`, description: `Floor mats ${i}` }))] },
      { makeModel: "BMW 530D", highlights },
    );
    const hl = pdf.slice(pdf.indexOf("pdf-eqx-sig"), pdf.indexOf("pdf-eqx-gb"));
    expect(hl).toContain("Oil service interval 24 months / 30.000 km");
    expect(hl).not.toContain("M Sport package");
    // Rinda nepazūd - paliek grupā.
    expect(pdf).toContain("M Sport package");
  });

  it("tikai lasāms / bez apstrādātāja - pogas atslēgtas", () => {
    const html = renderHtml(<AdminOutvinDealerReportFields report={report} onChange={() => {}} readOnly initialOpen initialExtraOpen />);
    const btns = html.match(/<button[^>]*data-testid="equipment-highlight-toggle"[^>]*>/g) ?? [];
    expect(btns.length).toBe(4);
    expect(btns.every((b) => b.includes('disabled=""'))).toBe(true);
  });
});
