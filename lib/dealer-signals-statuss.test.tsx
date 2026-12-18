/**
 * «Īpašs statuss» pēc veida (Nils 29.11): totālā bojāeja, zādzība, līzings, taksometrs u.c. nav vienādi smagi.
 * Veids tikai no pozitīva avota ieraksta; nezināms - neitrāls oranžs; negatīvs («0 ieraksti», «No problems found») - nav signāla.
 * Palete (makets v3) PDF un admina 5 krāsu apļi.
 */
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { DealerSignalTonePicker } from "@/components/admin/AdminDealerSignalsMenu";
import { emptyVendorAvotuBlock, mergeSourceBlocksWithDefaults, type WorkspaceSourceBlocks } from "@/lib/admin-source-blocks";
import { buildDealerSignalsHeroChipsHtml, buildDealerSignalsSectionHtml, type ClientReportPayload } from "@/lib/client-report-html";
import { CLIENT_REPORT_LANGS } from "@/lib/client-report-i18n";
import {
  DEALER_SIGNAL_STATUS_TEXTS,
  DEALER_SIGNAL_STATUS_TITLES,
  DEALER_SIGNAL_STATUS_TONES,
  DEALER_SIGNAL_STATUS_VARIANTS,
  DEALER_SIGNAL_TONES,
  dealerSignalsEffective,
  dealerSignalsPdfRows,
  dealerSignalText,
  dealerSignalTone,
  isDealerSignalTextAllowed,
  regenerateDealerSignals,
  type DealerSignalsState,
} from "@/lib/dealer-signals";
import { detectDealerSignalsFull, detectSpecialStatusVariant, specialStatusVariantFromText } from "@/lib/dealer-signals-detect";
import { parseDealerSignals } from "@/lib/dealer-signals-persist";
import { upsertVendorPdfAiContext } from "@/lib/vendor-ai-context-fill";
import type { VinScanIndicator } from "@/lib/vin-scan/types";

function blocks(patch: Record<string, unknown>): WorkspaceSourceBlocks {
  return mergeSourceBlocksWithDefaults(patch as unknown);
}

const titleBlocks = (note: string) => blocks({ cc_vin: { titles: [{ date: "2022", region: "GA", odometer: "", note }] } });

function vendorText(source: "autodna" | "carvertical", text: string): WorkspaceSourceBlocks {
  const label = source === "autodna" ? "AutoDNA" : "CarVertical";
  const block = upsertVendorPdfAiContext(emptyVendorAvotuBlock(), text, { sourceLabel: label, dateLabel: "29.11.2026" });
  return blocks({ [source]: block });
}

const scan = (row: Partial<VinScanIndicator> & Pick<VinScanIndicator, "id">): VinScanIndicator =>
  ({ label: row.id, country: "", status: "found", summary: "", detail: "", openUrl: null, ...row }) as VinScanIndicator;

describe("statusa veids no titula / dokumenta", () => {
  it.each([
    ["Salvage", "total_loss"],
    ["Junk", "total_loss"],
    ["Certificate of Destruction", "total_loss"],
    ["Rebuilt", "rebuilt"],
    ["Flood", "flood"],
    ["Water damage", "flood"],
    ["Stolen", "theft"],
    ["Theft recovery", "theft"],
    ["Lemon", "other"],
    ["Hail damage", "other"],
  ] as const)("«%s» -> %s", (note, variant) => {
    expect(specialStatusVariantFromText(note)).toBe(variant);
    expect(detectSpecialStatusVariant(titleBlocks(note))).toBe(variant);
  });

  it("negatīvs / tīrs tituls -> nav signāla", () => {
    for (const note of ["Clean", "Salvage: No", "No salvage records", "Stolen: No", "Theft: 0", "Not stolen"]) {
      expect(detectSpecialStatusVariant(titleBlocks(note))).toBeNull();
    }
  });

  it("VIN SCAN dokuments «Salvage (Georgia)» -> totālā bojāeja; «Clean» -> nekas", () => {
    const row = scan({ id: "bid_cars", detail: "Dokuments: Salvage (Georgia)" });
    expect(detectSpecialStatusVariant(blocks({}), { vinScan: { indicators: [row] } })).toBe("total_loss");
    const clean = scan({ id: "bid_cars", detail: "Dokuments: Clean (Georgia)\nPārdevējs: Salvage auction" });
    expect(detectSpecialStatusVariant(blocks({}), { vinScan: { indicators: [clean] } })).toBeNull();
  });

  it("vairāki statusi -> nopietnākais (bojāeja pirms līzinga)", () => {
    const b = blocks({ cc_vin: { titles: [{ date: "", region: "", odometer: "", note: "Salvage" }] } });
    const lien = scan({ id: "tjekbil", flags: { lien: true } });
    expect(detectSpecialStatusVariant(b, { vinScan: { indicators: [lien] } })).toBe("total_loss");
    expect(detectSpecialStatusVariant(blocks({}), { vinScan: { indicators: [lien] } })).toBe("lien");
  });
});

describe("statusa veids no AutoDNA / CarVertical atskaites teksta (#1354 loģika)", () => {
  it.each([
    ["autodna", "Zādzība Reģistrēts", "theft"],
    ["autodna", "Kopējie zaudējumi Reģistrēts", "total_loss"],
    ["carvertical", "Vai tas ir norakstīts?\nJā", "total_loss"],
    ["carvertical", "Taksometrs\nIzmantots kā taksometrs", "commercial"],
    ["carvertical", "Noma\nIzmantots kā nomas transportlīdzeklis", "commercial"],
    ["autodna", "Līzings Reģistrēts", "leasing"],
    ["autodna", "Ķīla Reģistrēts", "lien"],
    ["autodna", "Īpašam mērķim Reģistrēts", "unknown"],
  ] as const)("%s «%s» -> %s", (source, text, variant) => {
    expect(detectSpecialStatusVariant(vendorText(source, text))).toBe(variant);
  });

  it("negatīvas atbildes un tikai sadaļas virsraksts -> nav signāla", () => {
    const negative = [
      "Zādzība Ieraksti netika atrastiValsts kasesķīla Ieraksti netika atrasti",
      "Kopējie zaudējumi Ieraksti netika atrastiĪpašam mērķim Ieraksti netika atrasti",
      "Komerciālās izmantošanas\npārbaude\nNav fiksētu problēmu",
      "Taksometrs\nNav datu, ka izmantots kā taksometrs",
      "Theft\nNo records found",
      "Total loss: No records",
      "Zādzība\nMēs pārbaudījām policijas datubāzes 6 valstīs.",
    ];
    for (const t of negative) {
      expect(detectSpecialStatusVariant(vendorText("autodna", t)), t).toBeNull();
      expect(detectSpecialStatusVariant(vendorText("carvertical", t)), t).toBeNull();
    }
  });
});

describe("statusa veids no VIN SCAN karogiem", () => {
  it("policijas meklēto datubāze ar atradumu -> zādzība; NICB «iespējams zagts» -> nekas", () => {
    expect(detectSpecialStatusVariant(blocks({}), { vinScan: { indicators: [scan({ id: "cz_patrani", flags: { wanted: true, stolen: true } })] } })).toBe(
      "theft",
    );
    expect(detectSpecialStatusVariant(blocks({}), { vinScan: { indicators: [scan({ id: "cz_patrani", status: "none" })] } })).toBeNull();
    expect(detectSpecialStatusVariant(blocks({}), { vinScan: { indicators: [scan({ id: "nicb", summary: "NICB: iespējams zagts", flags: { stolen: true } })] } })).toBeNull();
  });

  it("NICB bojāeja ne-ASV VIN -> nekas; ASV VIN -> totālā bojāeja", () => {
    const nicb = scan({ id: "nicb", summary: "NICB: total loss ieraksts" });
    expect(detectSpecialStatusVariant(blocks({}), { vinScan: { indicators: [nicb] }, vin: "WBA5R1C0XLFH42873" })).toBeNull();
    expect(detectSpecialStatusVariant(blocks({}), { vinScan: { indicators: [nicb] }, vin: "1G1ZD5ST0LF000000" })).toBe("total_loss");
  });

  it("detectDealerSignalsFull: tips + veids; bez statusa - bez veida", () => {
    const full = detectDealerSignalsFull({ sourceBlocks: vendorText("autodna", "Līzings Reģistrēts"), sourceIssues: [] });
    expect(full).toEqual({ kinds: ["special_status"], statusVariant: "leasing" });
    expect(detectDealerSignalsFull({ sourceBlocks: blocks({}), sourceIssues: [] })).toEqual({ kinds: [] });
  });
});

describe("nosaukumi, teksti un krāsas pēc veida", () => {
  const row = (variant?: (typeof DEALER_SIGNAL_STATUS_VARIANTS)[number]) =>
    dealerSignalsPdfRows({ enabled: true, items: [{ kind: "special_status", checked: true, ...(variant ? { variant } : {}) }] }, "lv")[0]!;

  it.each([
    ["total_loss", "Totālās bojāejas ieraksts", "red"],
    ["rebuilt", "Atjaunots pēc bojāejas", "red"],
    ["flood", "Plūdu bojājuma ieraksts", "red"],
    ["theft", "Zādzības ieraksts", "red"],
    ["commercial", "Komerciālas izmantošanas ieraksts", "orange"],
    ["leasing", "Līzinga ieraksts", "blue"],
    ["lien", "Ķīlas ieraksts", "blue"],
    ["other", "Īpaša statusa ieraksts", "orange"],
    ["unknown", "Īpaša statusa ieraksts", "orange"],
  ] as const)("%s -> «%s», %s", (variant, title, tone) => {
    const r = row(variant);
    expect(r.title).toBe(title);
    expect(r.tone).toBe(tone);
    expect(r.alert).toBe(tone === "red");
    expect(DEALER_SIGNAL_STATUS_TONES[variant]).toBe(tone);
  });

  it("nezināms (vecs ieraksts bez veida) -> neitrāls oranžs, bez pārspīlējuma", () => {
    const r = row();
    expect(r).toMatchObject({
      title: "Īpaša statusa ieraksts",
      text: "Vēsturē ir īpaša statusa ieraksts (veids nav norādīts)",
      tone: "orange",
      alert: false,
    });
    expect(r.text).not.toMatch(/bojāej/);
    expect(row("commercial").text).toBe("Vēsturē ir komerciālas izmantošanas ieraksts (piem. taksometrs, noma)");
  });

  it("visās 4 valodās: nosaukums un teksts, bez cipariem, avotiem un garās defises", () => {
    for (const v of DEALER_SIGNAL_STATUS_VARIANTS) {
      for (const lang of CLIENT_REPORT_LANGS) {
        const t = DEALER_SIGNAL_STATUS_TITLES[v][lang];
        const x = DEALER_SIGNAL_STATUS_TEXTS[v][lang];
        expect(t.trim().length).toBeGreaterThan(3);
        expect(isDealerSignalTextAllowed(x)).toBe(true);
        expect(`${t} ${x}`).not.toMatch(/\d|[–—]/);
      }
      expect(DEALER_SIGNAL_STATUS_TITLES[v].en).not.toBe(DEALER_SIGNAL_STATUS_TITLES[v].lv);
    }
    expect(DEALER_SIGNAL_STATUS_TITLES.leasing.en).toBe("Leasing record");
    expect(DEALER_SIGNAL_STATUS_TITLES.theft.de).toBe("Eintrag zu einem Diebstahl");
  });

  it("vecais vispārīgais teksts nav admina labojums -> teksts pēc veida; admina krāsa paliek", () => {
    const legacy = { kind: "special_status" as const, text: "Vēsturē ir ieraksts par totālo bojāeju vai īpašu statusu", variant: "leasing" as const };
    expect(dealerSignalText(legacy, "lv")).toBe("Vēsturē ir līzinga ieraksts");
    expect(dealerSignalText(legacy, "ru")).toBe("В истории есть запись о лизинге");
    expect(dealerSignalTone({ kind: "special_status", variant: "leasing", tone: "red" })).toBe("red");
    expect(dealerSignalText({ kind: "special_status", text: "Auto bijis līzingā", variant: "leasing" }, "lv")).toBe("Auto bijis līzingā");
  });

  it("persistence: veids tikai īpašajam statusam; nederīgs - ārā", () => {
    const st = parseDealerSignals({
      enabled: true,
      items: [
        { kind: "special_status", checked: true, variant: "theft" },
        { kind: "incidents", checked: true, variant: "theft" },
        { kind: "us_history", checked: true, tone: "blue" },
      ],
    });
    expect(st?.items).toEqual([
      { kind: "special_status", checked: true, variant: "theft" },
      { kind: "incidents", checked: true },
      { kind: "us_history", checked: true, tone: "blue" },
    ]);
    expect(parseDealerSignals({ enabled: true, items: [{ kind: "special_status", checked: true, variant: "x" }] })?.items).toEqual([
      { kind: "special_status", checked: true },
    ]);
  });

  it("efektīvais stāvoklis: veids seko datiem, admina ķeksis / krāsa paliek", () => {
    const det = { kinds: ["special_status"] as const, statusVariant: "leasing" as const };
    expect(dealerSignalsEffective(null, det).items).toEqual([{ kind: "special_status", checked: true, variant: "leasing" }]);
    const stored: DealerSignalsState = { enabled: true, items: [{ kind: "special_status", checked: false, tone: "neutral" }], known: ["special_status"] };
    expect(dealerSignalsEffective(stored, det).items).toEqual([{ kind: "special_status", checked: false, tone: "neutral", variant: "leasing" }]);
    expect(dealerSignalsEffective(stored, ["special_status"])).toBe(stored);
    expect(regenerateDealerSignals(stored, { kinds: ["special_status"], statusVariant: "theft" }, { keepEdits: false }).items).toEqual([
      { kind: "special_status", checked: true, tone: "neutral", variant: "theft" },
    ]);
  });
});

const dealer = (state: DealerSignalsState) =>
  ({
    pdfReportKind: "dealer",
    dealerSignals: state,
    dealerSignalsAuditLink: { url: "https://www.provin.lv/lv/papildinajums/abc" },
  }) as unknown as ClientReportPayload;

const SIX: DealerSignalsState = {
  enabled: true,
  items: [
    { kind: "mileage_mismatch", checked: true },
    { kind: "special_status", checked: true, variant: "leasing" },
    { kind: "incidents", checked: true },
    { kind: "us_history", checked: true },
    { kind: "archive_photos", checked: true },
    { kind: "foreign_registry", checked: true },
    { kind: "extra_history", checked: true, tone: "neutral" },
  ],
};

describe("PDF palete (makets v3)", () => {
  it("tabula: kartīte ar ikonu apļiem, toņa klases (arī zils), burti tumši", () => {
    const html = buildDealerSignalsSectionHtml(dealer(SIX), "lv");
    expect(html).toContain('<div class="pdf-dealer-signals-card"><table class="pdf-dealer-signals-table">');
    expect(html).toContain('class="pdf-dealer-signal-row pdf-dealer-signal-row--alert" data-signal="mileage_mismatch" data-signal-tone="red"');
    expect(html).toContain('class="pdf-dealer-signal-row pdf-dealer-signal-row--info" data-signal="special_status" data-signal-tone="blue"');
    expect(html).toContain('class="pdf-dealer-signal-row pdf-dealer-signal-row--alert" data-signal="incidents"');
    expect(html).toContain('class="pdf-dealer-signal-row pdf-dealer-signal-row--warn" data-signal="us_history"');
    expect(html).toContain('class="pdf-dealer-signal-row pdf-dealer-signal-row--ok" data-signal="archive_photos"');
    expect(html).toContain('class="pdf-dealer-signal-row pdf-dealer-signal-row--info" data-signal="foreign_registry"');
    expect(html).toContain('class="pdf-dealer-signal-row" data-signal="extra_history" data-signal-tone="neutral"');
    expect(html.match(/class="pdf-dealer-signal-ic"><svg /g)).toHaveLength(7);
    expect(html).toContain("Līzinga ieraksts");
    expect(html).toContain("Vēsturē ir līzinga ieraksts");
    // Ikonas: arhīva foto - attēls, papildu vēsture - pulkstenis.
    expect(html).toMatch(/data-signal="archive_photos"[^]*?<rect x="3" y="3" width="18" height="18" rx="2"\/>/);
    expect(html).toMatch(/data-signal="extra_history"[^]*?<polyline points="12 7 12 12 15 14"\/>/);
  });

  it("žetoni 1. lapā: tonēti ar maigu malu, zils līzingam / reģistram", () => {
    const html = buildDealerSignalsHeroChipsHtml(dealer(SIX), "lv");
    expect(html).toMatch(/class="pdf-dealer-chip pdf-dealer-chip--blue" data-signal="special_status"/);
    expect(html).toMatch(/class="pdf-dealer-chip pdf-dealer-chip--blue" data-signal="foreign_registry"/);
    expect(html).toMatch(/class="pdf-dealer-chip pdf-dealer-chip--green" data-signal="archive_photos"/);
    expect(html).toMatch(/class="pdf-dealer-chip" data-signal="extra_history"/);
    expect(html).toContain(">Līzinga ieraksts</span>");
  });

  it("CSS: paletes HEX, burti tumši, virsraksts virs žetoniem #475569", async () => {
    const { buildClientReportDocumentHtml } = await import("@/lib/client-report-html");
    expect(typeof buildClientReportDocumentHtml).toBe("function");
    const src = (await import("node:fs")).readFileSync(new URL("./client-report-html.ts", import.meta.url), "utf8");
    const css = src.slice(src.indexOf(".pdf-dealer-signals-card{"), src.indexOf(".pdf-dealer-signals-info{"));
    for (const hex of [
      // 18.12 (Nils): oranžs #B45309 / bordo #8A1C1C.
      "#F9F0EF;--sig-edge:rgba(138,28,28,.35);--sig-ic:#8A1C1C",
      "#FBF4EC;--sig-edge:rgba(180,83,9,.35);--sig-ic:#B45309",
      "#E8F1FC;--sig-edge:#D7E4F5;--sig-ic:#0061D2",
      "#EAF7EF;--sig-edge:#DCEFE1;--sig-ic:#15803D",
      "#F8FAFC;--sig-edge:#E2E8F0;--sig-ic:#475569",
      ".pdf-dealer-chip--red{background:#F9F0EF;border-color:rgba(138,28,28,.35);}",
      ".pdf-dealer-chip--blue{background:#E8F1FC;border-color:#D7E4F5;}",
      "text-transform:uppercase;color:#475569;",
    ]) {
      expect(css).toContain(hex);
    }
    // Nekādu krāsainu burtu (agrākie sarkanie / oranžie / zaļie teksti).
    expect(css).not.toMatch(/color:#(?:B91C1C|166534)/i);
  });
});

describe("admina krāsu apļi", () => {
  it("5 apļi secībā: sarkans, oranžs, zils, zaļš, parasts", () => {
    expect([...DEALER_SIGNAL_TONES]).toEqual(["red", "orange", "blue", "green", "neutral"]);
    const html = renderToStaticMarkup(<DealerSignalTonePicker kind="special_status" tone="blue" onPick={() => {}} />);
    expect([...html.matchAll(/data-dealer-signal-tone="(\w+)"/g)].map((m) => m[1])).toEqual(["red", "orange", "blue", "green", "neutral"]);
    expect(html).toMatch(/aria-checked="true" aria-label="Zils"/);
    expect(html).toContain("bg-[#0061D2]");
  });
});
