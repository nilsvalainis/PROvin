/**
 * 03.12 (Nila «jā» maketam v4 A): PDF «Nobraukuma vēsture» un «Bojājumu vēsture».
 * Testos tikai viltoti VIN (repo publisks).
 */
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { mergeSourceBlocksWithDefaults, toPdfManualVendorBlocks } from "@/lib/admin-source-blocks";
import {
  buildReportHistoryTablesHtml,
  buildUnifiedMileageTableHtml,
  getClientReportPrintCss,
} from "@/lib/client-report-html";
import { applyClientReportSweepTranslations } from "@/lib/client-report-dynamic-i18n";
import { lvResiduePayload, lvResidueSparsePayload } from "@/lib/client-report-lv-residue.fixtures";
import { classifyOdometerAnomalies } from "@/lib/odometer-anomaly-classify";
import { buildPdfReportSummaryTiles } from "@/lib/pdf-report-summary";
import { buildPdfMileageDropItems, buildPdfMileageHistoryModel } from "@/lib/pdf-mileage-history";
import { detectPdfOdometerEntryErrors } from "@/lib/pdf-odometer-entry-errors";
import { formatPdfOdometerDisplay } from "@/lib/pdf-odometer-display";
import {
  computeOdometerCorrection,
  formatOdometerCorrectionClientTextLv,
  odometerCorrectionProvisional,
} from "@/lib/odometer-correction-estimate";
import {
  collectUnifiedMileageRows,
  formatMileageRowDateLabel,
  prepareUnifiedMileageDisplayRows,
  type UnifiedMileageRow,
} from "@/lib/unified-mileage";

function residueWithEntryError() {
  const p = lvResiduePayload({ auctions: true });
  const ar = p.autoRecordsBlock!;
  // Trūkst cipara (33 900 nevis 339 000), sērija atgūstas 4,5 mēnešu laikā - acīmredzama ievades kļūda.
  p.autoRecordsBlock = { ...ar, serviceHistory: [...ar.serviceHistory, { date: "15.01.2024", odometer: "33900", country: "LV" }] };
  return p;
}

function rowHtml(html: string, date: string): string {
  const i = html.indexOf(`<td class="pdf-mileage-cell-date">${date}</td>`);
  expect(i, `rinda ${date}`).toBeGreaterThan(-1);
  const start = html.lastIndexOf("<tr", i);
  return html.slice(start, html.indexOf("</tr>", i));
}

function row(date: string, km: number, src: string, country: string, so: number): UnifiedMileageRow {
  const [d, m, y] = date.split(".").map(Number);
  return { date, odometer: String(km), sourceLabel: src, country, sourceOrder: so, sortableTime: Date.UTC(y!, m! - 1, d!) };
}

describe("PDF nobraukuma vēsture (maketa v4 A)", () => {
  it("kritums: sarkans brīdinājums augšā ar abiem rādījumiem, sarkanas rindas, starpība", () => {
    const { mileageHtml } = buildReportHistoryTablesHtml(lvResiduePayload({ auctions: true }));
    expect(mileageHtml).toContain("pdf-mh-alert");
    // 3 kritumi - kopīgs saraksts (maketa A), lielākais pirmais.
    expect(mileageHtml).toContain("<span>Anomālijas - sk. skaidrojumu</span> (3)");
    // Austrijas rādījums ir kritums pret Latvijas CSDD, nevis otrādi.
    expect(mileageHtml).toContain(">-132 400<");
    expect(rowHtml(mileageHtml, "02.10.2021")).toContain("pdf-mh-row--drop");
    expect(rowHtml(mileageHtml, "02.10.2021")).toContain("-132 400");
    expect(rowHtml(mileageHtml, "05.10.2022")).toContain("pdf-mh-row--drop");
    expect(rowHtml(mileageHtml, "12.04.2022")).not.toContain("pdf-mh-row--drop");
    expect(rowHtml(mileageHtml, "12.04.2022")).toContain("+21 384");
    // 4 skaitļi
    for (const l of ["Pirmais rādījums", "Pēdējais rādījums", "Vidēji gadā", "Rādījumi"]) expect(mileageHtml).toContain(`>${l}<`);
    expect(mileageHtml).toContain("≈ 22 700 km");
    // Viens grafiks ar gadu asi
    expect(mileageHtml.match(/<svg class="pdf-mh-chart"/g)?.length).toBe(1);
    expect(mileageHtml).toContain(">2017<");
    expect(mileageHtml).toContain(">2026<");
    // Sludinājuma izlēcējs 2 845 km (349 619 -> 2 845 -> 370 629) - ievades kļūda, nevis sarkans kritums.
    const listing = rowHtml(mileageHtml, "01.12.2024");
    expect(listing).toContain("pdf-mh-row--err");
    expect(listing).toContain("ievades kļūda");
    expect(listing).toContain("2 845");
    expect(listing).not.toContain("pdf-mh-row--drop");
    // Fakts nepazūd - neitrāla sludinājuma piezīme paliek.
    expect(mileageHtml).toContain("Sludinājumā pārdevēja norādītais nobraukums ir mazāks par iepriekš fiksēto");
  });

  it("viens avots patiesībai: sarkanas tabulas rindas = brīdinājuma ieraksti", () => {
    for (const p of [lvResiduePayload({ auctions: true }), residueWithEntryError()]) {
      const { mileageHtml } = buildReportHistoryTablesHtml(p);
      const redDates = [...mileageHtml.matchAll(/pdf-mh-row--drop"><td class="pdf-mileage-cell-date">([^<]+)</g)].map((m) => m[1]);
      const alert = mileageHtml.slice(mileageHtml.indexOf("pdf-mh-alert-wrap"), mileageHtml.indexOf("pdf-mh-alert-tx"));
      const alertTo = [
        ...alert.matchAll(/pdf-mh-alert-path__dt tabular">[0-9.]+ → ([0-9.]+)/g),
        ...alert.matchAll(/pdf-mh-alert-rdg__dt tabular">(?:[A-Z]{2} · )?([0-9.]+)<\/span><\/div><\/div>/g),
      ].map((m) => m[1]);
      expect(redDates.length).toBeGreaterThan(0);
      // Tabulā mēneša precizitātes datums rādīts kā MM.GGGG - salīdzina pēc beigu daļas.
      expect(alertTo.length).toBe(redDates.length);
      for (const d of redDates) expect(alertTo.some((a) => a!.endsWith(d!)), d).toBe(true);
    }
  });

  it("mēneša precizitāte: neliels kritums tajā pašā mēnesī nav korekcija (kā adminā)", () => {
    const rows = [
      row("10.03.2019", 50000, "CSDD", "Latvija", 1),
      row("20.08.2020", 80000, "CSDD", "Latvija", 2),
      { ...row("01.08.2020", 77000, "CarVertical", "Latvija", 3), datePrecision: "month" as const },
      row("15.09.2021", 100000, "CSDD", "Latvija", 4),
    ];
    const m = buildPdfMileageHistoryModel(rows);
    expect(m.dropOrders.size).toBe(0);
    expect(classifyOdometerAnomalies(rows).some((a) => a.class === "rollback")).toBe(false);
  });

  it("bez krituma - nav sarkanā brīdinājuma", () => {
    const p = lvResidueSparsePayload();
    p.autoRecordsBlock = {
      ...p.autoRecordsBlock!,
      serviceHistory: [
        { date: "10.05.2018", odometer: "15200", country: "DE" },
        { date: "22.06.2019", odometer: "31800", country: "DE" },
        { date: "03.07.2020", odometer: "46100", country: "DE" },
      ],
    };
    const { mileageHtml } = buildReportHistoryTablesHtml(p);
    expect(mileageHtml).toContain("pdf-mh-chart");
    expect(mileageHtml).not.toContain("pdf-mh-alert");
    expect(mileageHtml).not.toContain("pdf-mh-row--drop");
    expect(mileageHtml).not.toContain("pdf-mh-row--err");
  });

  it("ievades kļūda: pārsvītrota, «ievades kļūda» starpības vietā, līnijā nav, piezīme", () => {
    const { mileageHtml } = buildReportHistoryTablesHtml(residueWithEntryError());
    const r = rowHtml(mileageHtml, "15.01.2024");
    expect(r).toContain("pdf-mh-row--err");
    expect(r).toContain("ievades kļūda");
    expect(mileageHtml).toContain("Pārsvītrots - acīmredzama ievades kļūda");
    // Nākamā rinda mērīta pret ticamo rādījumu (330 130), nevis pret kļūdu.
    expect(rowHtml(mileageHtml, "28.05.2024")).toContain("+17 493");
  });

  it("īsta korekcija (valsts maiņa, Škoda tips) netiek attēlota kā ievades kļūda", () => {
    const rows = [
      row("10.03.2019", 160000, "CarVertical", "Zviedrija", 1),
      row("11.05.2020", 253760, "CarVertical", "Zviedrija", 2),
      row("28.09.2020", 181345, "CSDD", "Latvija", 3),
      row("15.09.2021", 205000, "CSDD", "Latvija", 4),
      row("20.09.2022", 230000, "CSDD", "Latvija", 5),
      row("20.09.2025", 275181, "CSDD", "Latvija", 6),
    ];
    const m = buildPdfMileageHistoryModel(rows);
    expect(m.dropOrders.has(3)).toBe(true);
    expect(m.entryErrorOrders.has(3)).toBe(false);
    expect(detectPdfOdometerEntryErrors(rows).map((e) => rows[e.index]!.sourceOrder)).not.toContain(3);
  });

  it("41 etalons: visi rādījumi tabulā, kritums nekad nav ievades kļūda, brīdinājums tikai ar kritumu", () => {
    const DIR = path.join(__dirname, "__fixtures__", "mileage-etalons");
    const files = readdirSync(DIR).filter((f) => f.endsWith(".json"));
    expect(files.length).toBeGreaterThan(30);
    for (const f of files) {
      const fx = JSON.parse(readFileSync(path.join(DIR, f), "utf8"));
      const b = mergeSourceBlocksWithDefaults(fx.sourceBlocks);
      const src = {
        csddForm: b.csdd,
        autoRecordsBlock: b.auto_records,
        oneautoBlock: b.oneauto,
        ccVinBlock: b.cc_vin,
        asvBlock: b.asv,
        manualVendorBlocks: toPdfManualVendorBlocks(b),
        citiAvotiBlock: b.citi_avoti,
        tirgusForm: b.tirgus,
        listingUrl: fx.listingUrl,
      };
      const rows = prepareUnifiedMileageDisplayRows(collectUnifiedMileageRows(src));
      const html = buildUnifiedMileageTableHtml({ ...src, odometerAnomalyOverrides: fx.odometerAnomalyOverrides });
      for (const r of rows) {
        expect(html, `${f} ${r.date} ${r.odometer}`).toContain(
          `<td class="pdf-mileage-cell-date">${formatMileageRowDateLabel(r)}</td>`,
        );
        expect(html, `${f} ${r.odometer}`).toContain(formatPdfOdometerDisplay(r.odometer));
      }
      const m = buildPdfMileageHistoryModel(rows);
      for (const so of m.dropOrders) expect(m.entryErrorOrders.has(so), `${f} ${so}`).toBe(false);
      const hasRed = m.drops.length + m.activeListingBelow.length > 0;
      const mo = buildPdfMileageHistoryModel(rows, fx.odometerAnomalyOverrides);
      expect(html.includes("pdf-mh-alert"), f).toBe(mo.drops.length + mo.activeListingBelow.length > 0);
      expect(html.includes("pdf-mh-row--drop"), f).toBe(mo.drops.length + mo.activeListingBelow.length > 0);
      void hasRed;
    }
  });
});

describe("1. lapas nobraukuma kartīte = sadaļa", () => {
  it("fikstūra ar mainīgām valstīm (LV / AT / NL): kritumu skaits, pēdējais rādījums, rādījumi", () => {
    const p = lvResiduePayload({ auctions: true });
    const tile = buildPdfReportSummaryTiles(p).find((t) => t.id === "mileage")!;
    const { mileageHtml } = buildReportHistoryTablesHtml(p);
    const drops = (mileageHtml.match(/class="pdf-mh-alert-item"/g) ?? []).length;
    expect(drops).toBe(3);
    expect(tile.tone).toBe("alert");
    // 03.12: kartītē viena īsa rinda (lielākais kritums + «un vēl N»); rādījumu skaits tikai sadaļā.
    expect(tile.note).toContain(`un vēl ${drops - 1}`);
    expect(tile.note).toMatch(/^-[\d\u00a0 ]+km · /);
    expect(tile.note).not.toMatch(/rādījum/);
    const last = mileageHtml.match(/Pēdējais rādījums<\/p><p class="pdf-mh-kpi__v tabular">([^<]+)</)![1]!;
    expect(tile.value.replace(/\s/g, "")).toBe(last.replace(/\s/g, ""));
    const readings = mileageHtml.match(/>Rādījumi<\/p><p class="pdf-mh-kpi__v tabular">(\d+)</)![1];
    expect(String(tile.readings)).toBe(readings);
  });
});

describe("PDF bojājumu vēsture (maketa v4 A)", () => {
  it("kompakta kartīte: «Bojājuma summa» neitrālā laukā, bez sarkanā žetona, zonas teksta rindā", () => {
    const { incidentsHtml } = buildReportHistoryTablesHtml(lvResiduePayload({ auctions: true }));
    expect(incidentsHtml).toContain(">Bojājuma summa<");
    expect(incidentsHtml).toContain("pdf-inc-amount__v");
    expect(incidentsHtml).not.toContain("pdf-num-warn--red");
    expect(incidentsHtml).not.toMatch(/Remonta aplēse|aplēs/i);
    expect(incidentsHtml).toContain("Kreisais sāns, Kreisā sāna priekšpuse");
    expect(incidentsHtml).toContain("pdf-dmg-sil");
  });

  it("furgonam - furgona shēma", () => {
    const p = lvResiduePayload({ auctions: true });
    p.csddForm = { ...p.csddForm!, makeModel: "MERCEDES BENZ VITO 116 CDI", vehicleType: "Kravas furgons" };
    const { incidentsHtml } = buildReportHistoryTablesHtml(p);
    expect(incidentsHtml).toContain(encodeURIComponent("Vidējais furgons no augšas"));
  });
});

describe("tulkojumi un krāsas", () => {
  const { mileageHtml, incidentsHtml } = buildReportHistoryTablesHtml(residueWithEntryError());
  const doc = `<html lang="lv"><body>${mileageHtml}${incidentsHtml}</body></html>`;

  it.each([
    ["en", ["Anomalies - see explanation", "First reading", "Average per year", "Change", "entry error", "Damage amount"]],
    ["ru", ["Аномалии - см. пояснение", "Первое показание", "Разница", "ошибка ввода", "Сумма ущерба"]],
    ["de", ["Anomalien - siehe Erläuterung", "Erste Ablesung", "Differenz", "Eingabefehler", "Schadensbetrag"]],
  ] as const)("%s", (lang, expected) => {
    const out = applyClientReportSweepTranslations(doc, lang);
    for (const t of expected) expect(out).toContain(t);
    for (const lv of ["Bojājuma summa", "Pirmais rādījums", "Nobraukuma kritumi", "Starpība - pret", "Klātienē pārbaudiet odometru"]) {
      expect(out).not.toContain(lv);
    }
  });

  it("jaunajos stilos teksts tikai melns/pelēks, nav kreiso joslu", () => {
    const css = getClientReportPrintCss();
    const rules = css.match(/\.pdf-(?:mh|inc|incident)[^{]*\{[^}]*\}/g) ?? [];
    expect(rules.length).toBeGreaterThan(20);
    const neutral = new Set(["#0f172a", "#334155", "#475569", "#64748b", "#94a3b8"]);
    for (const r of rules) {
      for (const m of r.matchAll(/(?<![-\w])color:\s*(#[0-9a-fA-F]{3,6})/g)) expect(neutral, r).toContain(m[1]!.toLowerCase());
      expect(r).not.toMatch(/border-left:\s*[2-9]px/);
    }
  });
});

/* 03.12 (Nila «jā» maketam A): krituma bloks - liels pierādītās korekcijas skaitlis, abi rādījumi kartītēs,
   provizoriskā korekcija tikai posmam ≥ 6 mēn. (tie paši skaitļi kā komentāra korekcijas aprēķinā). */
describe("krituma bloks (maketa A)", () => {
  function payloadWith(serviceHistory: { date: string; odometer: string; country: string }[]) {
    const p = lvResidueSparsePayload();
    p.autoRecordsBlock = { ...p.autoRecordsBlock!, serviceHistory };
    return p;
  }
  const alertOf = (html: string) => html.slice(html.indexOf("pdf-mh-alert-wrap"), html.indexOf("pdf-mh-kpis"));
  // Tās pašas rindas, ko PDF sadaļa savāc no maksājuma (`buildUnifiedMileageTableHtml`).
  const rowsOf = (p: ReturnType<typeof payloadWith>) =>
    collectUnifiedMileageRows({
      csddForm: p.csddForm,
      autoRecordsBlock: p.autoRecordsBlock,
      oneautoBlock: p.oneautoBlock ?? null,
      ccVinBlock: p.ccVinBlock ?? null,
      asvBlock: p.asvBlock ?? null,
      manualVendorBlocks: p.manualVendorBlocks,
      citiAvotiBlock: p.citiAvoti ?? null,
      tirgusForm: p.tirgusForm ?? null,
      listingUrl: p.listingUrl ?? null,
    });

  // Saab tips: DK 327 400 (06.03.2026) -> LV 287 891 (25.05.2026), 2,6 mēn.
  const saab = () =>
    payloadWith([
      { date: "06.03.2015", odometer: "109000", country: "DK" },
      { date: "14.02.2017", odometer: "148000", country: "DK" },
      { date: "05.03.2019", odometer: "196000", country: "DK" },
      { date: "15.02.2021", odometer: "240000", country: "DK" },
      { date: "10.03.2023", odometer: "279000", country: "DK" },
      { date: "07.03.2025", odometer: "315508", country: "DK" },
      { date: "06.03.2026", odometer: "327400", country: "DK" },
      { date: "25.05.2026", odometer: "287891", country: "LV" },
    ]);
  // Tas pats, bet pirmais rādījums pēc krituma 25.11.2026 (8,6 mēn.).
  const long = () =>
    payloadWith([
      { date: "06.03.2015", odometer: "109000", country: "DK" },
      { date: "14.02.2017", odometer: "148000", country: "DK" },
      { date: "05.03.2019", odometer: "196000", country: "DK" },
      { date: "15.02.2021", odometer: "240000", country: "DK" },
      { date: "10.03.2023", odometer: "279000", country: "DK" },
      { date: "07.03.2025", odometer: "315508", country: "DK" },
      { date: "06.03.2026", odometer: "327400", country: "DK" },
      { date: "25.11.2026", odometer: "287891", country: "LV" },
    ]);

  it("posms < 6 mēn. (Saab tips): tikai pierādītā korekcija, abi rādījumi ar karogu un valsti", () => {
    const p = saab();
    const c = computeOdometerCorrection(rowsOf(p))!;
    expect(c.provableKm).toBe(39509);
    expect(c.estimate.skippedReason).toBe("short_gap");
    const a = alertOf(buildReportHistoryTablesHtml(p).mileageHtml);
    expect(a).toContain(`<p class="pdf-mh-alert-num tabular">-39 509 km</p>`);
    expect(a).toContain(">Anomālija - sk. skaidrojumu<");
    // 17.12 (Nils): neitrāla birka - bez «iespējama odometra korekcija» (versijas ir nobraukuma komentārā).
    expect(a).not.toContain("iespējama odometra korekcija");
    expect(a.match(/class="pdf-mh-alert-rdg"/g)?.length).toBe(2);
    expect(a).toContain("327 400 km");
    expect(a).toContain("DK · 06.03.2026");
    expect(a).toContain("287 891 km");
    expect(a).toContain("LV · 25.05.2026");
    expect(a.match(/class="pdf-country-flag"/g)?.length).toBe(2);
    expect(a).not.toContain("Provizoriski");
    expect(a).not.toContain("pdf-mh-alert-prov");
    // Viena ieteikuma rinda zem bloka.
    expect(a.match(/Klātienē pārbaudiet odometru un servisa dokumentus\./g)?.length).toBe(1);
  });

  it("posms ≥ 6 mēn.: provizoriskā = pierādītā + komentāra aprēķinātā daļa, noapaļota līdz 100 km", () => {
    const p = long();
    const c = computeOdometerCorrection(rowsOf(p))!;
    expect(c.estimate.gapYears * 12).toBeGreaterThanOrEqual(6);
    expect(c.estimate.estimatedKm).toBeGreaterThan(0);
    const prov = odometerCorrectionProvisional(c)!;
    expect(prov.totalKm).toBe(Math.round((39509 + c.estimate.estimatedKm) / 100) * 100);
    const a = alertOf(buildReportHistoryTablesHtml(p).mileageHtml);
    expect(a).toContain(`<p class="pdf-mh-alert-num tabular">-39 509 km</p>`);
    expect(a).toContain("pdf-mh-alert-prov");
    expect(a).toContain(`<span>Provizoriski</span> ≈ <b class="tabular">-${formatPdfOdometerDisplay(String(prov.totalKm))} km</b>`);
    expect(a).toContain(`(aptuveni, pēc iepriekšējās intensitātes ~${formatPdfOdometerDisplay(String(prov.ratePerMonthKm))} km/mēn.)`);
    // Komentāra teksts ar to pašu aprēķināto daļu.
    expect(formatOdometerCorrectionClientTextLv(c)).toContain(`Aprēķinātā korekcija: vēl ~${formatPdfOdometerDisplay(String(c.estimate.estimatedKm))} km`);
  });

  it("vairāki kritumi: kopīgs saraksts, lielākais pirmais, provizoriskā tikai rindai ar posmu ≥ 6 mēn.", () => {
    const p = payloadWith([
      { date: "10.01.2016", odometer: "100000", country: "DE" },
      { date: "10.01.2017", odometer: "130000", country: "DE" },
      { date: "10.03.2017", odometer: "124000", country: "DE" },
      { date: "10.06.2017", odometer: "128000", country: "DE" },
      { date: "10.01.2018", odometer: "150000", country: "DE" },
      { date: "10.01.2019", odometer: "180000", country: "DE" },
      { date: "10.01.2020", odometer: "210000", country: "DE" },
      { date: "10.09.2020", odometer: "140000", country: "LV" },
      { date: "10.09.2021", odometer: "160000", country: "LV" },
    ]);
    const html = buildReportHistoryTablesHtml(p).mileageHtml;
    const a = alertOf(html);
    expect(a).toContain("<span>Anomālijas - sk. skaidrojumu</span> (2)");
    const nums = [...a.matchAll(/pdf-mh-alert-drop tabular">-([0-9 ]+)</g)].map((m) => m[1]);
    expect(nums).toEqual(["70 000", "6 000"]);
    const c = computeOdometerCorrection(rowsOf(p))!;
    const prov = odometerCorrectionProvisional(c)!;
    expect(prov).not.toBeNull();
    expect(a).toContain(`10.01.2020 → 10.09.2020 · <span>provizoriski</span> ≈ -${formatPdfOdometerDisplay(String(prov.totalKm))} km <span>(aptuveni)</span>`);
    expect(a.match(/provizoriski/g)?.length).toBe(1);
    expect(a).toContain("10.01.2017 → 10.03.2017</span>");
  });

  it.each([
    ["en", ["Anomaly - see explanation", "Provisionally", "approximate, based on previous usage", "km/month", "Check the odometer"]],
    ["ru", ["Аномалия - см. пояснение", "Предварительно", "приблизительно, по прежней интенсивности", "km/мес.", "Проверьте одометр"]],
    ["de", ["Anomalie - siehe Erläuterung", "Vorläufig", "ungefähr, nach bisheriger Fahrleistung", "km/Monat", "Prüfen Sie den Kilometerzähler"]],
  ] as const)("tulkojums %s", (lang, expected) => {
    const doc = `<html lang="lv"><body>${alertOf(buildReportHistoryTablesHtml(long()).mileageHtml)}</body></html>`;
    const out = applyClientReportSweepTranslations(doc, lang);
    for (const t of expected) expect(out).toContain(t);
    for (const lv of ["Nobraukuma kritums", "iespējama", "Provizoriski", "aptuveni", "mēn.", "Klātienē"]) expect(out).not.toContain(lv);
  });
});

describe("krituma bloks: viens avots ar komentāru (forenzikas filtrs) un valsts no avota", () => {
  // 4 gadi pa ~30 000 km, kritums 70 000 km pēc 8 mēn., tad turpinās.
  const rows = () => [
    row("10.01.2016", 100000, "CSDD", "Latvija", 1),
    row("10.01.2017", 130000, "CSDD", "Latvija", 2),
    row("10.01.2018", 160000, "CSDD", "Latvija", 3),
    row("10.01.2019", 190000, "CSDD", "Latvija", 4),
    // 190 000 / 110 000 nav ~1,609 (jūdžu sajaukums korekciju nedod).
    row("10.09.2019", 110000, "CSDD", "Latvija", 5),
    row("10.09.2020", 130000, "CSDD", "Latvija", 6),
  ];

  it("faktu lapa kritumu apstiprinājusi - augstākais rādījums un provizoriskā kā komentārā", () => {
    const rs = rows();
    const m = buildPdfMileageHistoryModel(rs);
    const c = computeOdometerCorrection(rs)!;
    const [it0] = buildPdfMileageDropItems(rs, m, { confirmedDrops: [{ fromKm: 190000, toKm: 110000 }] });
    expect(it0!.provenKm).toBe(c.provableKm);
    expect(it0!.provisional).toEqual(odometerCorrectionProvisional(c));
    expect(it0!.provisional).not.toBeNull();
    expect(it0!.from).toMatchObject({ km: 190000, country: "Latvija" });
  });

  it("faktu lapa kritumu NAV apstiprinājusi - PDF bez korekcijas skaitļiem (komentārā to nav)", () => {
    const rs = rows();
    const m = buildPdfMileageHistoryModel(rs);
    const [it0] = buildPdfMileageDropItems(rs, m, { confirmedDrops: [] });
    expect(it0!.provisional).toBeNull();
    // Paliek tabulas kritums (tā pati sarkanā rinda), bez komentāra aprēķina.
    expect(it0!.provenKm).toBe(m.drops[0]!.dropKm);
  });

  it("bez saraksta (vecs maksājums) - kā līdz šim", () => {
    const rs = rows();
    const [it0] = buildPdfMileageDropItems(rs, buildPdfMileageHistoryModel(rs));
    expect(it0!.provisional).not.toBeNull();
  });

  it("apvienota DK+SE reģistru rinda (Saab 06.03.2026) - kartītē DK", () => {
    const rs = [
      row("07.03.2025", 315508, "DĀNIJAS REĢISTRI", "Dānija", 1),
      { ...row("06.03.2026", 327400, "DĀNIJAS REĢISTRI", "Dānija / Zviedrija / Dānija", 2), sourceLabels: ["DĀNIJAS REĢISTRI", "ZVIEDRIJAS REĢISTRI"] },
      row("25.05.2026", 287891, "CSDD", "Latvija", 3),
    ];
    const [it0] = buildPdfMileageDropItems(rs, buildPdfMileageHistoryModel(rs));
    expect(it0!.from).toMatchObject({ km: 327400, date: "06.03.2026", country: "Dānija" });
    expect(it0!.to).toMatchObject({ km: 287891, country: "Latvija" });
  });
});
