import { readFileSync } from "node:fs";
import path from "node:path";

import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const scanFetch = vi.fn();
vi.mock("@/lib/vin-scan/http", () => ({
  scanFetch: (...args: unknown[]) => scanFetch(...args),
  scanFetchSmart: vi.fn(),
  scanChallengeReason: vi.fn(() => ""),
}));
const stickyProxy = vi.fn<() => string | undefined>(() => undefined);
vi.mock("@/lib/captcha-solver", async (orig) => ({
  ...(await orig<typeof import("@/lib/captcha-solver")>()),
  vinStickyHttpProxyUrl: () => stickyProxy(),
}));

import { atraFreeGroups } from "@/lib/atra-parbaude";
import { defaultVinScanSourceIds, vinScanCatalogItem } from "@/lib/vin-scan/catalog";
import {
  autoistorijaPreviewUrl,
  classifyAutoistorijaResponse,
  parseAutoistorijaDetail,
  parseAutoistorijaPreview,
} from "@/lib/vin-scan/parse-autoistorija";
import { emptyVinScanPlates } from "@/lib/vin-scan/plates";
import { probeAutoistorija } from "@/lib/vin-scan/probe-autoistorija";
import { vinScanProbeFor } from "@/lib/vin-scan/probes";
import { vinScanRowTtlMs } from "@/lib/vin-scan/source-ttl";

const FIX = path.join(__dirname, "__fixtures__", "autoistorija");
const html = (name: string) => readFileSync(path.join(FIX, name), "utf8");

const VOLVO = "YV1BZ8256D1149766";
const SUBARU = "JF1SJGL85EG000001";
const HONDA = "1HGCM82633A004352";
const ctx = (vin: string) => ({ vin, plates: emptyVinScanPlates(), listingUrl: "" });

beforeEach(() => {
  scanFetch.mockReset();
  stickyProxy.mockReset();
  stickyProxy.mockReturnValue(undefined);
});

describe("autoistorija.lt priekšskatījuma parseris", () => {
  it("Volvo: auto dati, ierakstu skaits, sadaļas ar stāvokli", () => {
    const p = parseAutoistorijaPreview(html("volvo-xc70-preview.html"), VOLVO);
    expect(p).not.toBeNull();
    expect(p).toMatchObject({ make: "Volvo", model: "XC70", year: "2012", records: 4, recordsLabel: "4+" });
    expect(p!.engine).toBe("2400 cm³, 215 HP (158 kW)");
    expect(p!.fuel).toBe("Dyzelinas");
    expect(p!.gearbox).toBe("Automatinė");
    const image = p!.sections.find((s) => s.key === "image");
    expect(image).toMatchObject({ state: "found", count: null });
    expect(p!.sections.find((s) => s.key === "damage")?.state).toBe("pending");
  });

  it("Subaru: «Rasta 8» nobraukumam ir skaits; «Neprieinama» ir nav pieejams", () => {
    const p = parseAutoistorijaPreview(html("subaru-forester-preview.html"), SUBARU)!;
    expect(p.records).toBe(25);
    expect(p.sections.find((s) => s.key === "mileage")).toMatchObject({ state: "found", count: 8 });
    expect(p.sections.find((s) => s.key === "history")?.state).toBe("found");
    expect(p.sections.find((s) => s.key === "service")?.state).toBe("unavailable");
  });

  it("cits VIN lapā vai sveša lapa: null (nepieņem nepareizu auto)", () => {
    expect(parseAutoistorijaPreview(html("volvo-xc70-preview.html"), SUBARU)).toBeNull();
    expect(parseAutoistorijaPreview("<html><h1>Just a moment...</h1></html>", VOLVO)).toBeNull();
  });

  it("found rinda: latvisks kopsavilkums un detail, sadaļas un tulkoti tehniskie dati", () => {
    const row = classifyAutoistorijaResponse({ vin: SUBARU, status: 200, html: html("subaru-forester-preview.html") });
    expect(row.status).toBe("found");
    expect(row.summary).toBe("autoistorija.lt priekšskatījums: 25+ ieraksti · nobraukums 8 · sludinājumi · bildes");
    expect(row.vehicle).toEqual({ make: "Subaru", model: "Forester", year: "2014" });
    expect(row.openUrl).toBe(autoistorijaPreviewUrl(SUBARU));
    const lines = (row.detail ?? "").split("\n");
    expect(lines[0]).toBe("Ieraksti: 25+");
    expect(lines).toContain("Auto: Subaru Forester, 2014");
    expect(lines).toContain("Dzinējs: 1998 cm³, 241 ZS (177 kW)");
    expect(lines).toContain("Degviela: Benzīns");
    expect(lines).toContain("Ātrumkārba: Automātiskā CVT");
    expect(lines).toContain("Nobraukuma ieraksti: atrasts (8)");
    expect(lines).toContain("Negadījumi un bojājumi: tikai maksas atskaitē");
    expect(lines).toContain("Apkopes: nav pieejams");
    expect(row.detail).toContain("nepērkam");
    expect(row.summary + (row.detail ?? "")).not.toMatch(/[—–]/);
  });

  it("detail lasāms atpakaļ: ierakstu skaits un atrastās sadaļas", () => {
    const row = classifyAutoistorijaResponse({ vin: SUBARU, status: 200, html: html("subaru-forester-preview.html") });
    expect(parseAutoistorijaDetail(row.detail)).toEqual({ records: 25, found: ["mileage", "history", "image"] });
  });

  it("ASV auto bez dzinēja datiem: CARFAX piezīme paliek kā teksts, rinda found", () => {
    const row = classifyAutoistorijaResponse({ vin: HONDA, status: 200, html: html("honda-accord-us-preview.html") });
    expect(row.status).toBe("found");
    expect(row.summary).toContain("48+ ieraksti");
    expect(row.detail).toContain("CARFAX atskaite: Automobiliams iš JAV ir ES");
    expect(row.detail).not.toContain("Dzinējs:");
  });

  it("302 uz /lookup/ (priekšskatījums vēl nav): saite pārlūkā, nevis «nav»", () => {
    const row = classifyAutoistorijaResponse({
      vin: VOLVO,
      status: 302,
      html: "",
      location: `https://autoistorija.lt/lookup/${VOLVO}`,
    });
    expect(row.status).toBe("browser_only");
    expect(row.summary).toContain("atver pārlūkā");
  });

  it("Cloudflare / 403 ir bloķēts, 404 ir nav, 500 un neatpazīta lapa ir unknown", () => {
    expect(classifyAutoistorijaResponse({ vin: VOLVO, status: 403, html: "", isChallenge: true }).status).toBe("blocked");
    expect(classifyAutoistorijaResponse({ vin: VOLVO, status: 403, html: "" }).status).toBe("blocked");
    expect(classifyAutoistorijaResponse({ vin: VOLVO, status: 404, html: "" }).status).toBe("none");
    expect(classifyAutoistorijaResponse({ vin: VOLVO, status: 500, html: "" }).status).toBe("unknown");
    expect(classifyAutoistorijaResponse({ vin: VOLVO, status: 200, html: "<html></html>" }).status).toBe("unknown");
  });

  it("nulle ierakstu un nekas nav atrasts: none", () => {
    const zero = html("volvo-xc70-preview.html")
      .replace(/Rasta <b>4\+<\/b>/g, "Rasta <b>0</b>")
      .replace(/>\s*Rasta\s*<\/span>/g, ">Bus patikrinta</span>");
    const row = classifyAutoistorijaResponse({ vin: VOLVO, status: 200, html: zero });
    expect(row.status).toBe("none");
  });
});

describe("autoistorija.lt zonde", () => {
  it("nesek pārsūtījumam uz /lookup/ (robots.txt) un prasa tikai priekšskatījuma lapu", async () => {
    scanFetch.mockResolvedValue({ status: 302, text: "", cookie: "", location: `https://autoistorija.lt/lookup/${VOLVO}` });
    const row = await probeAutoistorija(ctx(VOLVO));
    expect(row.status).toBe("browser_only");
    expect(scanFetch).toHaveBeenCalledTimes(1);
    const [url, init] = scanFetch.mock.calls[0] as [string, { redirect?: string }];
    expect(url).toBe(`https://autoistorija.lt/istorijos-patikra-pagal-vin/${VOLVO}`);
    expect(init.redirect).toBe("manual");
  });

  it("found rinda ar avota nosaukumu un valsti", async () => {
    scanFetch.mockResolvedValue({ status: 200, text: html("volvo-xc70-preview.html"), cookie: "" });
    const row = await probeAutoistorija(ctx(VOLVO));
    expect(row).toMatchObject({ id: "autoistorija_lt", label: "autoistorija.lt", country: "LT", status: "found" });
    expect(row.summary).toBe("autoistorija.lt priekšskatījums: 4+ ieraksti · bildes");
  });

  it("Cloudflare no Vercel: vienreiz atkārto caur Hetzner proxy", async () => {
    stickyProxy.mockReturnValue("http://proxy.invalid:8899");
    scanFetch
      .mockResolvedValueOnce({ status: 403, text: "<title>Just a moment...</title>", cookie: "" })
      .mockResolvedValueOnce({ status: 200, text: html("volvo-xc70-preview.html"), cookie: "" });
    const row = await probeAutoistorija(ctx(VOLVO));
    expect(row.status).toBe("found");
    expect(scanFetch).toHaveBeenCalledTimes(2);
    expect((scanFetch.mock.calls[1] as [string, { proxyUrl?: string }])[1].proxyUrl).toBe("http://proxy.invalid:8899");
  });

  it("noildze ir timeout, tīkla kļūda unknown", async () => {
    scanFetch.mockRejectedValueOnce(new Error("timeout"));
    expect((await probeAutoistorija(ctx(VOLVO))).status).toBe("timeout");
    scanFetch.mockRejectedValueOnce(new Error("ECONNRESET"));
    expect((await probeAutoistorija(ctx(VOLVO))).status).toBe("unknown");
  });
});

describe("autoistorija.lt katalogā", () => {
  it("bezmaksas automātiskais avots (vēsture, LT) ar zondi, 30 d kešu atrastam un grupu «Izsoles un foto»", () => {
    const item = vinScanCatalogItem("autoistorija_lt");
    expect(item).toMatchObject({ country: "LT", category: "vesture", needs: ["vin"] });
    expect(item.openUrl(VOLVO)).toBe(`https://autoistorija.lt/istorijos-patikra-pagal-vin/${VOLVO}`);
    expect(defaultVinScanSourceIds()).toContain("autoistorija_lt");
    expect(vinScanProbeFor("autoistorija_lt")).toBeTypeOf("function");
    expect(vinScanRowTtlMs("autoistorija_lt", "found")).toBe(30 * 24 * 60 * 60 * 1000);
    const group = atraFreeGroups(false).find((g) => g.items.some((i) => i.id === "autoistorija_lt"));
    expect(group?.id).toBe("izsoles");
  });

  it("«Neradome pakankamai duomenų» = nav datu, nevis neatpazīta lapa", () => {
    const vin = "WVWZZZ1KZ00000000";
    const page = (body: string) => classifyAutoistorijaResponse({ vin, status: 200, html: `<html><body>${body}</body></html>` });
    expect(page("<h1>Atsiprašome</h1><p>Neradome pakankamai&nbsp;duomenų apie šį automobilį</p>").status).toBe("none");
    expect(page("<script>var t='Neradome pakankamai duomenų';</script><h1>Kraunama</h1>").status).toBe("unknown");
  });
});
