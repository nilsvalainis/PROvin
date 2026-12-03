import { readFileSync } from "node:fs";
import path from "node:path";

import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const scanFetch = vi.fn();
vi.mock("@/lib/vin-scan/http", () => ({
  scanFetch: (...args: unknown[]) => scanFetch(...args),
  scanFetchSmart: vi.fn(),
  scanCaptchaTokenPlaceholder: vi.fn(() => ""),
  solveScanRecaptcha: vi.fn(),
  scanChallengeReason: vi.fn(() => ""),
  runWithVinScanDeadline: (_deadline: number, job: () => unknown) => job(),
}));

import { emptyVinScanPlates } from "@/lib/vin-scan/plates";
import { probeRdw } from "@/lib/vin-scan/probes-extra";

function body(name: string): string {
  const raw = JSON.parse(readFileSync(path.join(process.cwd(), "lib/vin-scan/__fixtures__/rdw", name), "utf8")) as {
    body: unknown;
  };
  return JSON.stringify(raw.body);
}

/** Atbild pēc datu kopas ID URL ceļā. */
function routeRdw(overrides: Record<string, { status: number; text: string }> = {}) {
  scanFetch.mockImplementation(async (url: string) => {
    const id = /resource\/([a-z0-9-]+)\.json/.exec(url)?.[1] ?? "";
    if (overrides[id]) return overrides[id];
    return { status: 200, text: body(`${id}.json`) };
  });
}

const ctx = (nl: string, vin = "WVWZZZE1ZMP012345") => ({ vin, plates: { ...emptyVinScanPlates(), nl }, listingUrl: "" });

describe("probeRdw (bez tīkla, RDW fikstūras)", () => {
  beforeEach(() => {
    scanFetch.mockReset();
  });

  it("nolasa pamatdatus, APK defektus, atsaukumus un degvielu; saite uz ovi.rdw.nl ar numuru", async () => {
    routeRdw();
    const row = await probeRdw(ctx("GX441K"));
    expect(row.status).toBe("found");
    expect(row.summary).toContain("NAP: loģisks");
    expect(row.detail).toContain("APK 23.12.2024 - 3 defekti");
    expect(row.detail).toContain("Atsaukums MGP260229 26.06.2026 [atvērts]");
    expect(row.openUrl).toBe("https://ovi.rdw.nl/?kenteken=GX441K");
    const urls = scanFetch.mock.calls.map((call) => String(call[0]));
    expect(urls[0]).toContain("m9d7-ebf2.json?kenteken=GX441K");
    expect(urls.some((u) => u.includes("a34c-vvps.json"))).toBe(true);
    expect(urls.some((u) => u.includes("aiee-iswj"))).toBe(false);
    const defs = decodeURIComponent((urls.find((u) => u.includes("hx2c-gt7k")) ?? "").replace(/\+/g, " "));
    expect(defs).toContain("gebrek_identificatie in('393','205','AC5')");
    const recalls = decodeURIComponent((urls.find((u) => u.includes("j9yg-7rg9")) ?? "").replace(/\+/g, " "));
    expect(recalls).toContain("referentiecode_rdw in('MGP240051','MGP260229')");
  });

  it("papildu kopu kļūda neaptur pamatdatus", async () => {
    routeRdw({ "a34c-vvps": { status: 500, text: "err" }, "j9yg-7rg9": { status: 503, text: "" } });
    const row = await probeRdw(ctx("GX441K"));
    expect(row.status).toBe("found");
    expect(row.detail).not.toContain("APK 23.12.2024");
    expect(row.detail).toContain("Atsaukums MGP260229 [atvērts]");
  });

  it("numurs nav reģistrā - none, papildu kopas nesauc", async () => {
    routeRdw({ "m9d7-ebf2": { status: 200, text: "[]" } });
    const row = await probeRdw(ctx("GX441K"));
    expect(row.status).toBe("none");
    expect(scanFetch).toHaveBeenCalledTimes(1);
  });

  it("VIN marka nesakrīt ar RDW marku - unknown ar brīdinājumu", async () => {
    routeRdw();
    const row = await probeRdw(ctx("GX441K", "WBA5R1C0XLFH42873"));
    expect(row.status).toBe("unknown");
    expect(row.summary).toContain("pieder citam auto");
  });
});
