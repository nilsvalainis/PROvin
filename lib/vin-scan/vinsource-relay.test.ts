import { readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

import {
  CARFAX_RELAY_TIMEOUT_MS,
  VINSOURCE_RELAY_TIMEOUT_MS,
  fetchVinSourceViaRelay,
  vinScanParseFromVinSource,
  vinSourceRelayTimeoutMs,
} from "@/lib/vin-scan/vinsource-relay";

const ENV = {
  IRISS_LISTINGS_RELAY_URL: "https://csdd-relay.provin.lv/listings",
  IRISS_LISTINGS_RELAY_TOKEN: "t0ken-t0ken-t0ken-t0ken",
};
const VIN = "WBA5R1C0XLFH42873";

function reply(status: number, body: unknown) {
  return async (url: string, init?: RequestInit) => {
    expect(url).toBe("https://csdd-relay.provin.lv/listings/vinsource");
    expect(JSON.parse(String(init?.body))).toEqual({ source: "bid_cars", vin: VIN });
    return new Response(JSON.stringify(body), { status });
  };
}

describe("releja /vinsource klients", () => {
  it("bid.cars found: lota HTML -> VIN SCAN rinda ar izsoli un bildēm", async () => {
    const html = readFileSync(path.join(__dirname, "__fixtures__", "bidcars", `lot-${VIN}.html`), "utf8");
    const lotUrl = "https://bid.cars/en/lot/0-27382814/2020-BMW-3-Series-WBA5R1C0XLFH42873";
    const got = await fetchVinSourceViaRelay("bid_cars", VIN, {
      env: ENV,
      fetchImpl: reply(200, { ok: true, kind: "found", html, finalUrl: lotUrl, search: { results: 1, lotUrl } }),
    });
    expect(got.ok).toBe(true);
    if (!got.ok) return;
    const p = vinScanParseFromVinSource("bid_cars", VIN, got, "https://bid.cars/en/search?q=x")!;
    expect(p.status).toBe("found");
    expect(p.openUrl).toBe(lotUrl);
    expect(p.auctions?.[0]?.photoCount).toBe(10);
  });

  it("bid.cars none -> «Nav izsoles arhīvā»", async () => {
    const got = await fetchVinSourceViaRelay("bid_cars", VIN, { env: ENV, fetchImpl: reply(200, { ok: true, kind: "none", search: { results: 0 } }) });
    expect(got.ok && vinScanParseFromVinSource("bid_cars", VIN, got, "u")).toMatchObject({ status: "none" });
  });

  it("blocked/error/vecs relejs -> ok:false ar iemeslu (pārlūka josla paliek)", async () => {
    const blocked = await fetchVinSourceViaRelay("bid_cars", VIN, {
      env: ENV,
      fetchImpl: reply(200, { ok: true, kind: "blocked", note: "bid.cars: Cloudflare izaicinājums nenokrita" }),
    });
    expect(blocked).toEqual({ ok: false, kind: "blocked", reason: "bid.cars: Cloudflare izaicinājums nenokrita" });
    const old = await fetchVinSourceViaRelay("bid_cars", VIN, { env: ENV, fetchImpl: reply(404, { ok: false, error: "nav" }) });
    expect(old).toEqual({ ok: false, reason: "Relejā vēl nav /vinsource (vajag releja deploy)" });
    const limit = await fetchVinSourceViaRelay("bid_cars", VIN, { env: ENV, fetchImpl: reply(429, { ok: false, error: "dienas limits 400" }) });
    expect(limit).toEqual({ ok: false, reason: "dienas limits 400" });
    expect(await fetchVinSourceViaRelay("bid_cars", VIN, { env: {} })).toEqual({ ok: false, reason: "Relejs nav konfigurēts" });
  });

  it("found ar svešu lapu -> null (nepieņem)", () => {
    expect(
      vinScanParseFromVinSource("bid_cars", VIN, { ok: true, kind: "found", html: "<html><title>x</title></html>", cached: false }, "u"),
    ).toBeNull();
  });

  it("kfz_at: sūta VIN + datumu, saņem saraksta rindas; rinda (queued) -> ok:false ar iemeslu", async () => {
    const KVIN = "WBAFB71080LV66575";
    const calls: unknown[] = [];
    const fetchImpl = (body: unknown) => async (_url: string, init?: RequestInit) => {
      calls.push(JSON.parse(String(init?.body)));
      return new Response(JSON.stringify(body), { status: 200 });
    };
    const got = await fetchVinSourceViaRelay("kfz_at", KVIN, {
      env: ENV,
      date: "20.08.2004",
      fetchImpl: fetchImpl({
        ok: true,
        kind: "found",
        rows: [{ date: "13.11.2015", model: "BMW X5", plate: "W 44154Z", vin: KVIN }, { date: "bad" }],
      }),
    });
    expect(calls[0]).toEqual({ source: "kfz_at", vin: KVIN, date: "20.08.2004" });
    expect(got).toMatchObject({ ok: true, kind: "found", rows: [{ date: "13.11.2015", plate: "W 44154Z", model: "BMW X5" }] });
    const queued = await fetchVinSourceViaRelay("kfz_at", KVIN, {
      env: ENV,
      date: "20.08.2004",
      fetchImpl: fetchImpl({ ok: true, kind: "queued", note: "kfzgutachten.at: rindā 1. - nolasīs ap 21:02" }),
    });
    expect(queued).toEqual({ ok: false, kind: "queued", reason: "kfzgutachten.at: rindā 1. - nolasīs ap 21:02" });
  });

  it("03.12: «Pārskenēt» (noCache) sūta nocache:true; parastā skenēšana - nē", async () => {
    const bodies: unknown[] = [];
    const fetchImpl = async (_url: string, init?: RequestInit) => {
      bodies.push(JSON.parse(String(init?.body)));
      return new Response(JSON.stringify({ ok: true, kind: "none" }), { status: 200 });
    };
    await fetchVinSourceViaRelay("carfax_eu", VIN, { env: ENV, fetchImpl, noCache: true });
    await fetchVinSourceViaRelay("carfax_eu", VIN, { env: ENV, fetchImpl });
    await fetchVinSourceViaRelay("kfz_at", VIN, { env: ENV, fetchImpl, date: "20.08.2004", noCache: true });
    expect(bodies).toEqual([
      { source: "carfax_eu", vin: VIN, nocache: true },
      { source: "carfax_eu", vin: VIN },
      { source: "kfz_at", vin: VIN, date: "20.08.2004", nocache: true },
    ]);
  });
});

describe("A6 04.12: CARFAX.eu releja termiņš (Chrome + captcha risinātājs)", () => {
  it("CARFAX.eu gaida ilgāk nekā bid.cars; releja žurnālā 65-127 s atbildes ietilpst termiņā", () => {
    expect(vinSourceRelayTimeoutMs("carfax_eu")).toBe(CARFAX_RELAY_TIMEOUT_MS);
    expect(vinSourceRelayTimeoutMs("bid_cars")).toBe(VINSOURCE_RELAY_TIMEOUT_MS);
    expect(CARFAX_RELAY_TIMEOUT_MS).toBeGreaterThan(127_230 + 10_000);
  });

  it("gaida lēnu releja atbildi, nevis pārtrauc pēc 47 s", async () => {
    const seen: { aborted: boolean | null } = { aborted: null };
    const fetchImpl = async (_url: string, init?: RequestInit) => {
      await new Promise((r) => setTimeout(r, 30));
      seen.aborted = init?.signal?.aborted ?? null;
      return new Response(JSON.stringify({ ok: true, kind: "none", json: null, cached: false }), { status: 200 });
    };
    const got = await fetchVinSourceViaRelay("carfax_eu", VIN, { env: ENV, fetchImpl });
    expect(got.ok).toBe(true);
    expect(seen.aborted).toBe(false);
  });
});
