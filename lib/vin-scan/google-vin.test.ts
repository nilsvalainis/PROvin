import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { atraDefaultSourceIds, atraFreeGroups, atraFreeSourceIds } from "@/lib/atra-parbaude";
import { defaultVinScanSourceIds, vinScanCatalogItem, vinScanFastSourceIds, vinScanPipelineSourceIds } from "@/lib/vin-scan/catalog";
import { freeVinScanSourceIds, isFreeVinScanSourceId, isMeteredVinScanSourceId, vinScanAutoSourceIds } from "@/lib/vin-scan/free-sources";
import {
  filterGoogleVinHits,
  GOOGLE_VIN_DAY_LIMIT_SUMMARY,
  GOOGLE_VIN_LIMIT_SUMMARY,
  googleVinCounterLabel,
  googleVinParseFromRelay,
  isGoogleVinBlockedDomain,
  readGoogleVinRelayConfig,
  safeHttpUrl,
  sanitizeWebHits,
} from "@/lib/vin-scan/google-vin";
import { fetchGoogleVinStatus, probeGoogleVin, runGoogleVinSource } from "@/lib/vin-scan/google-vin-probe";
import { runVinScan, sanitizeVinScanSourceIds } from "@/lib/vin-scan/run";
import { emptyVinScanPlates } from "@/lib/vin-scan/plates";

/** Izdomāts VIN (ne īsts auto). */
const VIN = "ZZZFAKE0000000001";
const ENV = { IRISS_LISTINGS_RELAY_URL: "https://relay.example/listings", IRISS_LISTINGS_RELAY_TOKEN: "tok-tok-tok-tok-1234" };
const ctx = { vin: VIN, plates: emptyVinScanPlates(), listingUrl: "" };

const okRes = (body: unknown, status = 200) => ({ ok: status >= 200 && status < 300, status, json: async () => body });

afterEach(() => vi.unstubAllGlobals());

describe("Google (precīzs VIN): rezultātu filtrs", () => {
  it("atstāj tikai rezultātus, kuros VIN ir burtiski (arī ar atstarpēm/defisēm), un izmet pārdevēju reklāmlapas", () => {
    const hits = filterGoogleVinHits(VIN, [
      { title: `Audi A4 ${VIN} izsole`, link: "https://bid.example.com/lot/1", snippet: "Lots", date: "Jan 5, 2026" },
      { title: "ZZZ FAKE 0000 000001 sludinājums", link: "https://ads.example.org/a", snippet: "" },
      { title: `Atskaite ${VIN}`, link: "https://www.autoistorija.lt/x", snippet: VIN },
      { title: `Check ${VIN}`, link: "https://vininfo.ee/vin/x", snippet: "" },
      { title: `Check ${VIN}`, link: "https://www.carvertical.com/lv/x", snippet: "" },
      { title: `Check ${VIN}`, link: "https://autodna.lv/x", snippet: "" },
      { title: `Check ${VIN}`, link: "https://vindecoderz.com/x", snippet: "" },
      { title: "Cits VIN", link: "https://other.example.com/b", snippet: "ZZZFAKE0000000002" },
    ]);
    expect(hits.map((h) => h.domain)).toEqual(["bid.example.com", "ads.example.org"]);
    expect(hits[0]).toMatchObject({ title: `Audi A4 ${VIN} izsole`, date: "Jan 5, 2026" });
  });

  it("bloķēto domēnu saraksts atbilst arī apakšdomēniem un autodna.* visos TLD", () => {
    expect(isGoogleVinBlockedDomain("lv.autodna.com")).toBe(true);
    expect(isGoogleVinBlockedDomain("autodna.pl")).toBe(true);
    expect(isGoogleVinBlockedDomain("m.vininfo.ee")).toBe(true);
    expect(isGoogleVinBlockedDomain("notautoistorija.lt")).toBe(false);
    expect(isGoogleVinBlockedDomain("bid.cars")).toBe(false);
  });

  it("saites tikai http/https; javascript:, data:, tukšs un bojāts tiek izmests", () => {
    expect(safeHttpUrl("https://a.example/x")).toBe("https://a.example/x");
    expect(safeHttpUrl("javascript:alert(1)")).toBe("");
    expect(safeHttpUrl("data:text/html,x")).toBe("");
    expect(safeHttpUrl("//a.example")).toBe("");
    const hits = filterGoogleVinHits(VIN, [
      { title: VIN, link: "javascript:alert(1)", snippet: VIN },
      { title: VIN, link: "data:text/html,<script>", snippet: VIN },
    ]);
    expect(hits).toEqual([]);
  });

  it("HTML paliek tekstā (netiek interpretēts), vadības rakstzīmes un garums tiek notīrīti, dublikāti izmesti, max 10", () => {
    const evil = `<img src=x onerror=alert(1)> ${VIN}\u0000\u200b`;
    const hits = filterGoogleVinHits(VIN, [
      { title: evil, link: "https://a.example/1", snippet: "x".repeat(900) },
      { title: evil, link: "https://a.example/1", snippet: "dublikāts" },
      ...Array.from({ length: 20 }, (_, i) => ({ title: VIN, link: `https://b.example/${i}`, snippet: "" })),
    ]);
    expect(hits).toHaveLength(10);
    expect(hits[0]!.title).toBe(`<img src=x onerror=alert(1)> ${VIN}`);
    expect(hits[0]!.snippet.length).toBeLessThanOrEqual(400);
    expect(hits[0]!.title).not.toMatch(/[\u0000\u200b]/);
  });

  it("klienta tīrīšana izmet ierakstus bez drošas saites", () => {
    expect(
      sanitizeWebHits([
        { title: "a", domain: "a.example", url: "javascript:1", snippet: "" },
        { title: "b", domain: "b.example", url: "http://b.example/x", snippet: "s" },
        "nav objekts",
      ]),
    ).toEqual([{ title: "b", domain: "b.example", url: "http://b.example/x", snippet: "s" }]);
  });
});

describe("Google (precīzs VIN): releja atbilde -> rinda", () => {
  const good = { ok: true, results: [{ title: VIN, link: "https://a.example/1", snippet: "" }] };

  it("atrasts, nav datu, limits, dienas limits, kļūda", () => {
    expect(googleVinParseFromRelay(VIN, good)).toMatchObject({ status: "found", summary: "1 rezultāts" });
    expect(googleVinParseFromRelay(VIN, { ok: true, results: [] })).toEqual({ status: "none", summary: "nav datu" });
    // visi rezultāti atfiltrēti -> parasts «nav datu»
    expect(googleVinParseFromRelay(VIN, { ok: true, results: [{ title: VIN, link: "https://vininfo.ee/x", snippet: "" }] }).status).toBe("none");
    const total = googleVinParseFromRelay(VIN, { ok: false, reason: "limits", limit: "total" });
    expect(total).toEqual({ status: "blocked", summary: "Google meklējumu limits iztērēts (2400)" });
    expect(GOOGLE_VIN_LIMIT_SUMMARY).toBe("Google meklējumu limits iztērēts (2400)");
    expect(googleVinParseFromRelay(VIN, { ok: false, reason: "limits", limit: "day" }).summary).toBe(GOOGLE_VIN_DAY_LIMIT_SUMMARY);
    expect(googleVinParseFromRelay(VIN, { ok: false, reason: "error" })).toEqual({ status: "unknown", summary: "neizdevās" });
    expect(googleVinParseFromRelay(VIN, null)).toEqual({ status: "unknown", summary: "neizdevās" });
  });

  it("katalogs: kategorija, nosaukums, Google saite ar VIN pēdiņās", () => {
    const item = vinScanCatalogItem("google_vin");
    expect(item.category).toBe("izsoles");
    expect(item.label).toBe("Google (precīzs VIN)");
    expect(decodeURIComponent(item.openUrl(VIN))).toBe(`https://www.google.com/search?q="${VIN}"`);
    expect(googleVinCounterLabel({ used: 22, cap: 2400 })).toBe("Google: 22 no 2400");
  });
});

describe("Google (precīzs VIN): releja konfigurācija", () => {
  it("izmanto to pašu releju un token kā provin-listings, bez jauniem env", () => {
    expect(readGoogleVinRelayConfig(ENV)).toEqual({ baseUrl: "https://relay.example/google-vin", token: ENV.IRISS_LISTINGS_RELAY_TOKEN });
  });
  it("atsevišķie GOOGLE_VIN_RELAY_* ir priekšā; http un tukšs nederīgs", () => {
    expect(readGoogleVinRelayConfig({ ...ENV, GOOGLE_VIN_RELAY_URL: "https://x.example/gv/", GOOGLE_VIN_RELAY_TOKEN: "abc" })).toEqual({
      baseUrl: "https://x.example/gv",
      token: "abc",
    });
    expect(readGoogleVinRelayConfig({})).toBeNull();
    expect(readGoogleVinRelayConfig({ IRISS_LISTINGS_RELAY_URL: "http://relay.example/listings", IRISS_LISTINGS_RELAY_TOKEN: "t" })).toBeNull();
  });
});

describe("Google (precīzs VIN): zonde", () => {
  it("viens GET uz releju ar Bearer, bez atkārtojuma; atgriež atrastos", async () => {
    const f = vi.fn(async () => okRes({ ok: true, results: [{ title: VIN, link: "https://a.example/1", snippet: "s" }] }));
    const row = await probeGoogleVin(ctx, { env: ENV, fetchImpl: f });
    expect(f).toHaveBeenCalledTimes(1);
    const [url, init] = f.mock.calls[0] as unknown as [string, { headers: Record<string, string> }];
    expect(url).toBe(`https://relay.example/google-vin/search?vin=${VIN}`);
    expect(init.headers.Authorization).toBe(`Bearer ${ENV.IRISS_LISTINGS_RELAY_TOKEN}`);
    expect(row.status).toBe("found");
    expect(row.webHits?.[0]?.url).toBe("https://a.example/1");
    expect(row.id).toBe("google_vin");
  });

  it("nederīgs VIN vai nav konfigurācijas: tīklā neiet nemaz", async () => {
    const f = vi.fn();
    expect((await probeGoogleVin({ ...ctx, vin: "abc" }, { env: ENV, fetchImpl: f as never })).status).toBe("needs_input");
    expect((await probeGoogleVin(ctx, { env: {}, fetchImpl: f as never })).status).toBe("config_missing");
    expect(f).not.toHaveBeenCalled();
  });

  it("HTTP kļūda, noildze un bojāts JSON = «neizdevās» (ne limits), joprojām viens izsaukums", async () => {
    for (const impl of [async () => okRes({}, 500), async () => okRes({}, 401), async () => { throw new Error("boom"); }, async () => ({ ok: true, status: 200, json: async () => { throw new Error("bad"); } })]) {
      const f = vi.fn(impl as never);
      const row = await runGoogleVinSource(VIN, { env: ENV, fetchImpl: f as never });
      expect(row.status).toBe("unknown");
      expect(row.summary).toBe("neizdevās");
      expect(f).toHaveBeenCalledTimes(1);
    }
  });

  it("limits tiek parādīts ar skaidru tekstu", async () => {
    const f = vi.fn(async () => okRes({ ok: false, reason: "limits", limit: "total", used: 2400, cap: 2400 }));
    const row = await probeGoogleVin(ctx, { env: ENV, fetchImpl: f });
    expect(row.status).toBe("blocked");
    expect(row.summary).toBe("Google meklējumu limits iztērēts (2400)");
  });

  it("skaitītājs lasa /status (Serper netiek saukts)", async () => {
    const f = vi.fn(async () => okRes({ ok: true, used: 22, cap: 2400, today: 2, day_cap: 60 }));
    expect(await fetchGoogleVinStatus({ env: ENV, fetchImpl: f })).toEqual({ used: 22, cap: 2400, today: 2, dayCap: 60 });
    expect((f.mock.calls[0] as unknown as [string])[0]).toBe("https://relay.example/google-vin/status");
    expect(await fetchGoogleVinStatus({ env: {}, fetchImpl: f })).toBeNull();
  });
});

describe("Google (precīzs VIN): kredītu aizsardzība (nekad ārpus admina VIN SCAN)", () => {
  it("nav nevienā automātiskajā / bezmaksas / noklusējuma sarakstā", () => {
    for (const list of [
      freeVinScanSourceIds(),
      vinScanAutoSourceIds(),
      vinScanAutoSourceIds({ sourceIds: ["google_vin"] }),
      defaultVinScanSourceIds(),
      vinScanPipelineSourceIds(),
      vinScanFastSourceIds(),
    ]) {
      expect(list).not.toContain("google_vin");
    }
    expect(isFreeVinScanSourceId("google_vin")).toBe(false);
    expect(isMeteredVinScanSourceId("google_vin")).toBe(true);
  });

  it("runVinScan to nekad nepalaiž, pat ja to pieprasa tieši vai ar allowPaid; tīklā neiet", async () => {
    const f = vi.fn();
    vi.stubGlobal("fetch", f);
    vi.stubEnv("IRISS_LISTINGS_RELAY_URL", ENV.IRISS_LISTINGS_RELAY_URL);
    vi.stubEnv("IRISS_LISTINGS_RELAY_TOKEN", ENV.IRISS_LISTINGS_RELAY_TOKEN);
    expect(await runVinScan({ vin: VIN, sourceIds: ["google_vin"] })).toEqual([]);
    expect(await runVinScan({ vin: VIN, sourceIds: ["google_vin"], allowPaid: ["google_vin"] })).toEqual([]);
    expect(sanitizeVinScanSourceIds(["google_vin"], ["google_vin"])).toBeUndefined();
    expect(f).not.toHaveBeenCalled();
    vi.unstubAllEnvs();
  });

  it("Ātrās pārbaudes lapā Google redzams tikai adminam un noklusējumā ir ieslēgts (Nils 01.01.2027)", () => {
    expect(atraFreeSourceIds(false, false)).not.toContain("google_vin");
    expect(atraFreeSourceIds(false, true)).toContain("google_vin");
    expect(atraFreeGroups(false, false).flatMap((g) => g.items.map((i) => i.id))).not.toContain("google_vin");
    expect(atraFreeGroups(false, true).flatMap((g) => g.items.map((i) => i.id))).toContain("google_vin");
    expect(atraDefaultSourceIds(atraFreeSourceIds(true, true))).toContain("google_vin");
    expect(atraDefaultSourceIds(atraFreeSourceIds(true, false))).not.toContain("google_vin");
  });

  it("zondi importē tikai admina maršruts un admina lapas skaitītājs (publiskais, B2B, canary, cron - nē)", () => {
    const root = path.resolve(__dirname, "../..");
    const allowed = new Set(["app/api/admin/vin-scan/route.ts", "app/admin/(dashboard)/vin-scan/page.tsx"]);
    const offenders: string[] = [];
    const walk = (dir: string) => {
      for (const name of readdirSync(dir)) {
        if (name === "node_modules" || name.startsWith(".") || name === "relay") continue;
        const full = path.join(dir, name);
        if (statSync(full).isDirectory()) {
          walk(full);
          continue;
        }
        if (!/\.(ts|tsx)$/.test(name) || /\.test\.tsx?$/.test(name)) continue;
        const rel = path.relative(root, full).split(path.sep).join("/");
        if (rel === "lib/vin-scan/google-vin-probe.ts") continue;
        if (!/vin-scan\/google-vin-probe/.test(readFileSync(full, "utf8"))) continue;
        if (!allowed.has(rel)) offenders.push(rel);
      }
    };
    for (const d of ["app", "lib", "components"]) walk(path.join(root, d));
    expect(offenders).toEqual([]);
  });
});
