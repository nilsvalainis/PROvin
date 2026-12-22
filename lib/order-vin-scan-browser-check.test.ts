import { describe, expect, it } from "vitest";

import { buildOrderVinScanSummary, parseOrderVinScanRecord, type OrderVinScanRecord } from "@/lib/order-vin-scan";
import {
  ORDER_BROWSER_CHECK_IDS,
  applyOrderBrowserCheck,
  browserCheckTallyLine,
  orderBrowserCheckQueue,
  tallyBrowserChecks,
} from "@/lib/order-vin-scan-browser-check";
import { parseVinScanBrowserEventDetail } from "@/lib/vin-scan/browser-fetch";
import { vinScanCatalogItem } from "@/lib/vin-scan/catalog";
import { isPaidVinScanSourceId } from "@/lib/vin-scan/free-sources";
import { FakeElement, runUserscriptAt } from "@/lib/vin-scan/test-helpers/userscript-vm";
import { buildVinScanV4Layout, vinScanV4Notice } from "@/lib/vin-scan/v4-view";

/* Izdomāts VIN (nav īsta auto). */
const VIN = "WBA5R1C0XLFH42873";
const US_VIN = "1FA6P8TH0J5100001";

function ind(id: string, status: string, summary = "") {
  return { id, label: id, country: "US", status, summary, detail: "", openUrl: `https://example.test/${id}` };
}

function record(rows: ReturnType<typeof ind>[] = []): OrderVinScanRecord {
  return { at: "2026-12-22T10:00:00.000Z", vin: VIN, status: "done", indicators: rows } as unknown as OrderVinScanRecord;
}

const base = { vin: VIN, status: "", summary: "", html: "", pageUrl: "" };

describe("viena klikšķa pārbaudes avotu rinda", () => {
  it("nav maksas avotu un nav mobile.de", () => {
    for (const id of ORDER_BROWSER_CHECK_IDS) {
      expect(isPaidVinScanSourceId(id), id).toBe(false);
      expect(new URL(vinScanCatalogItem(id).openUrl(VIN)).hostname, id).not.toMatch(/mobile\.de$/);
    }
  });

  it("jau atbildētos, izlaistos un citai valstij domātos avotus neatver", () => {
    const rows = record([ind("bid_cars", "none"), ind("carfax_eu", "found"), ind("plc_auction", "skipped")]).indicators;
    const ids = orderBrowserCheckQueue(VIN, rows);
    expect(ids).toEqual(["stat_vin", "bidfax", "poctra", "checkcar_vin"]);
    expect(orderBrowserCheckQueue(US_VIN, [])).toContain("nicb");
    expect(orderBrowserCheckQueue(VIN, record([ind("carinfo", "found")]).indicators)).toContain("biluppgifter");
    expect(orderBrowserCheckQueue("ABC", [])).toEqual([]);
  });

  it("avots, kas palika «ar roku», nākamajā reizē tiek mēģināts vēlreiz", () => {
    const r = applyOrderBrowserCheck({ ...base, record: record(), id: "bid_cars" });
    if (!r.ok) throw new Error("nav rezultāta");
    expect(orderBrowserCheckQueue(VIN, r.record.indicators)).toContain("bid_cars");
  });
});

describe("viena avota rezultāts", () => {
  it("skripta «ir» un «nav» nonāk ierakstā arī avotam, kura rindas vēl nebija", () => {
    const found = applyOrderBrowserCheck({ ...base, record: record(), id: "stat_vin", status: "found", summary: "Copart 2020" });
    expect(found).toMatchObject({ ok: true, check: "found" });
    const none = applyOrderBrowserCheck({ ...base, record: record(), id: "bid_cars", status: "none", summary: "Nav izsoles arhīvā" });
    if (!none.ok) throw new Error("nav rezultāta");
    expect(none.record.indicators[0]).toMatchObject({ id: "bid_cars", status: "none", browserCheck: "none" });
  });

  it("nesaprotama lapa ir «jāpārbauda ar roku», nevis «nav datu»", () => {
    const r = applyOrderBrowserCheck({
      ...base,
      record: record(),
      id: "bid_cars",
      status: "unknown",
      summary: "Lapa nav atpazīta",
      html: "<html><body>Welcome to our site, please wait</body></html>",
    });
    if (!r.ok) throw new Error("nav rezultāta");
    expect(r.check).toBe("manual");
    const summary = buildOrderVinScanSummary(r.record)!;
    expect(summary.none).toBe(0);
    expect(summary.found).toBe(0);
  });

  it("cita auto lapa neskaitās par atbildi, pat ja skripts saka «ir»", () => {
    const r = applyOrderBrowserCheck({
      ...base,
      record: record(),
      id: "bid_cars",
      status: "found",
      html: "<html><body>VIN 1FA6P8TH0J5100001 lot 55 sold</body></html>",
    });
    expect(r).toMatchObject({ ok: true, check: "manual" });
  });

  it("jau atrastus datus neveiksmīga pārbaude nepārraksta", () => {
    const rec = record([ind("bid_cars", "found", "Ir izsoles ieraksts")]);
    const r = applyOrderBrowserCheck({ ...base, record: rec, id: "bid_cars", summary: "Captcha netika aizpildīta" });
    expect(r).toMatchObject({ ok: true, check: "found", record: rec });
  });

  it("avotu ārpus saraksta un cita VIN ierakstu noraida", () => {
    expect(applyOrderBrowserCheck({ ...base, record: record(), id: "carvertical", status: "none" }).ok).toBe(false);
    expect(applyOrderBrowserCheck({ ...base, record: record(), id: "csdd", status: "none" }).ok).toBe(false);
    expect(applyOrderBrowserCheck({ ...base, vin: US_VIN, record: record(), id: "bid_cars", status: "none" }).ok).toBe(false);
  });

  it("rezultāts paliek pēc saglabāšanas un redzams esošajā sarakstā ar trim vārdiem", () => {
    let rec = record();
    for (const [id, status, summary] of [
      ["stat_vin", "found", "Copart 2020"],
      ["poctra", "none", "Nav"],
      ["bidfax", "unknown", "Captcha netika aizpildīta"],
    ] as const) {
      const r = applyOrderBrowserCheck({ ...base, record: rec, id, status, summary });
      if (!r.ok) throw new Error(id);
      rec = r.record;
    }
    const saved = parseOrderVinScanRecord(JSON.parse(JSON.stringify(rec)))!;
    const layout = buildVinScanV4Layout(saved.indicators);
    expect(layout.groups.flatMap((g) => g.items.map((i) => i.id))).toEqual(["stat_vin"]);
    expect(Object.fromEntries(layout.empty.map((r) => [r.id, vinScanV4Notice(r).status]))).toEqual({
      poctra: "nav ierakstu",
      bidfax: "jāpārbauda ar roku",
    });
    expect(browserCheckTallyLine(tallyBrowserChecks(saved.indicators))).toBe("ir ieraksti 1 · nav ierakstu 1 · jāpārbauda ar roku 1");
  });
});

/* ---------- Userscript: rinda no admina caur avotu lapām un atpakaļ ---------- */

const ADMIN = "https://www.provin.lv/admin/orders/x";
const gmOf = (run: ReturnType<typeof runUserscriptAt>) => Object.fromEntries(run.gm.set);

function startChain(sources: string[]) {
  const admin = runUserscriptAt(ADMIN);
  admin.html.setAttribute("data-provin-scan-chain", VIN);
  admin.fire("provin-vin-scan-browser", { vin: VIN, sources, chain: true });
  return admin;
}

function openSource(id: string, gm: Record<string, unknown>, bodyText: string, elements: FakeElement[] = []) {
  return runUserscriptAt(vinScanCatalogItem(id as "bid_cars").openUrl(VIN), { gm, bodyText, elements });
}

function sync(from: ReturnType<typeof runUserscriptAt>, to: ReturnType<typeof runUserscriptAt>) {
  to.gm.set.clear();
  for (const [k, v] of from.gm.set) to.gm.set.set(k, v);
}

const results = (run: ReturnType<typeof runUserscriptAt>) =>
  run.dispatched.filter((e) => e.type === "provin-vin-scan-result").map((e) => parseVinScanBrowserEventDetail(e.detail));

function tick(run: ReturnType<typeof runUserscriptAt>, times: number, ms = 500) {
  for (let i = 0; i < times; i += 1) {
    run.advance(ms);
    run.tickIntervals(500);
  }
}

describe("userscript: avoti pēc kārtas", () => {
  it("avota cilne pati pāriet uz nākamo, admins saņem abus rezultātus un neatver cilnes reizē", () => {
    const admin = startChain(["bid_cars", "plc_auction"]);
    const first = openSource("bid_cars", gmOf(admin), `VIN ${VIN} no results`);
    tick(first, 3);
    expect(first.assigned).toEqual([]);
    first.flushTimeouts();
    expect(first.assigned).toEqual([vinScanCatalogItem("plc_auction").openUrl(VIN)]);

    const second = openSource("plc_auction", gmOf(first), "Sorry, could not find what you were looking for");
    tick(second, 3);
    second.flushTimeouts();
    expect(second.assigned).toEqual([]);

    sync(second, admin);
    admin.tickIntervals(500);
    expect(results(admin)).toMatchObject([
      { id: "bid_cars", vin: VIN, status: "none", check: true },
      { id: "plc_auction", vin: VIN, status: "none", check: true },
    ]);
    expect(admin.opened).toEqual([]);
    expect([...admin.gm.set.keys()].filter((k) => k.startsWith("provin_scan"))).toEqual([]);
    expect([admin, first, second].flatMap((r) => r.errors)).toEqual([]);
  });

  it("captcha: neko nespiež, gaida cilvēku un pēc tam nolasa rezultātu", () => {
    const admin = startChain(["bidfax"]);
    const button = new FakeElement("button", { text: "Search" });
    const input = new FakeElement("input", { attrs: { name: "vin", type: "text" } });
    const page = openSource("bidfax", gmOf(admin), "Just a moment... verify you are human", [button, input]);
    tick(page, 200);
    expect(button.clicks).toBe(0);
    expect(page.gm.set.has("provin_scan_chain_0")).toBe(false);
    page.body.innerText = `BMW ${VIN} auction lot sold bid 5000`;
    tick(page, 30);
    expect(JSON.parse(String(page.gm.set.get("provin_scan_chain_0")))).toMatchObject({ id: "bidfax", check: true });
  });

  it("neaizpildīta captcha beidzas ar «ar roku», nevis karājas", () => {
    const admin = startChain(["bid_cars"]);
    const page = openSource("bid_cars", gmOf(admin), "Just a moment... verify you are human");
    tick(page, 620);
    sync(page, admin);
    admin.tickIntervals(500);
    expect(results(admin)).toMatchObject([{ id: "bid_cars", status: "unknown", summary: "Captcha netika aizpildīta", check: true }]);
  });

  it("aizvērta avota cilne: atver nākamo, un pēc divām klusām lapām pārējie paliek cilvēkam", () => {
    const admin = startChain(["bid_cars", "plc_auction", "poctra"]);
    tick(admin, 1, 95_000);
    expect(admin.opened).toEqual([{ url: vinScanCatalogItem("plc_auction").openUrl(VIN), target: "provin-vin-scan" }]);
    tick(admin, 1, 95_000);
    expect(results(admin).map((r) => [r?.id, r?.status])).toEqual([
      ["bid_cars", "unknown"],
      ["plc_auction", "unknown"],
      ["poctra", "unknown"],
    ]);
    expect(admin.gm.set.has("provin_scan_job")).toBe(false);
  });

  it("cita admin lapa rezultātus nepatērē; apturēta pārbaude avota cilni vairs nevada", () => {
    const admin = startChain(["bid_cars", "plc_auction"]);
    const page = openSource("bid_cars", gmOf(admin), `VIN ${VIN} no results`);
    tick(page, 3);
    const other = runUserscriptAt("https://www.provin.lv/admin", { gm: gmOf(page) });
    other.tickIntervals(500);
    expect(results(other)).toEqual([]);
    expect(other.gm.set.has("provin_scan_chain_0")).toBe(true);

    admin.fire("provin-vin-scan-stop");
    sync(admin, page);
    page.flushTimeouts();
    expect(page.assigned).toEqual([]);
  });
});
