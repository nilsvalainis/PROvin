import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { normalizeAutoparksCar } from "@/lib/iriss-autoparks";
import { emptyV2Web, normalizeCarV2, type AutoparksCarV2, type V2Web } from "@/lib/iriss-autoparks-v2";

const mem = vi.hoisted(() => ({ car: null as unknown, v2: null as unknown, history: [] as Array<{ field: string; to: unknown }>, photos: ["id:a", "id:b", "id:c", "id:d", "id:e", "id:f"], broken: "" }));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/iriss-autoparks-v2-store", () => ({
  readAutoparksV2Car: async () => ({ car: mem.car, v2: mem.v2 }),
  readAutoparksV2State: async () => ({ version: 1, cars: { "ap-1": mem.v2 }, history: [] }),
  updateCarV2: async (_id: string, edit: (c: AutoparksCarV2) => { result: unknown; history?: Array<{ field: string; to: unknown }> }) => {
    const c = structuredClone(mem.v2) as AutoparksCarV2;
    const out = edit(c);
    mem.v2 = normalizeCarV2(c);
    mem.history.push(...(out.history ?? []));
    return out.result;
  },
}));
vi.mock("@/lib/iriss-autoparks-v2-photo", () => ({ autoparksV2StockPhotoCandidates: async () => mem.photos.map((id) => ({ id, name: id })) }));
vi.mock("@/lib/dropbox-client", () => ({
  getDropboxClient: () => ({
    download: async (id: string) => {
      if (id === mem.broken) return { bytes: Buffer.from("nav bilde") };
      const sharp = (await import("sharp")).default;
      return { bytes: await sharp({ create: { width: 2400, height: 1800, channels: 3, background: "#445" } }).jpeg().toBuffer() };
    },
  }),
}));

import { queueSiteSync, removeCarFromSite, signSiteRequest, siteSyncSecret, syncCarToSite, unlinkCarFromSite } from "@/lib/iriss-site-sync";

const KEY = "0123456789abcdef0123456789abcdef";
type Call = Record<string, unknown> & { action: string };
let calls: Call[] = [];
let site: { car: null | Record<string, unknown>; have: Set<string>; fail: Record<string, { status: number; error: string }>; candidates: unknown[] };
const current = { type: "sedan", krasas_kods: "", new_price: 0, pvn_cena: 0, freeall: 1, tradein: 0, freeocta: 0, freefuel: 0, description: "Lapas apraksts" };

function reply(c: Call): [number, Record<string, unknown>] {
  const f = site.fail[c.action];
  if (f) return [f.status, { ok: false, error: f.error }];
  const info = () => ({ ok: true, id: site.car!.id, plink: "volvo-xc60/", status: site.car!.status, photos: 7, current });
  if (c.action === "upsert") {
    if (!site.car) {
      if (c.dza_id) return [200, { ok: true, id: c.dza_id, plink: "volvo-xc60/", status: 1, photos: 7, current, diff: { price: ["15000", "15990"], short_name: ["INDIVIDUAL / AWD / 176 600 KM", "AWD / SUMMUM"] } }];
      if (c.dry_run) return [200, { ok: true, id: 0, candidates: site.candidates }];
      if (site.candidates.length && !c.create) return [409, { ok: false, error: "ir_lidzigi" }];
      site.car = { id: 501, status: 0 };
    }
    return [200, info()];
  }
  if (c.action === "link") {
    site.car = c.dza_id ? { id: c.dza_id, status: 1 } : null;
    return [200, site.car ? info() : { ok: true, id: 0 }];
  }
  if (c.action === "photos") {
    if (c.key) site.have.add(String(c.key));
    return [200, { ok: true, missing: c.keys ? (c.keys as string[]).filter((k) => !site.have.has(k)) : [] }];
  }
  if (site.car) site.car.status = c.action === "status" ? 1 : 0;
  return [200, { ok: true }];
}

const setCar = (o: Record<string, unknown> = {}) => (mem.car = normalizeAutoparksCar({ id: "ap-1", make: "Volvo", model: "XC60", year: "2013", status: "for_sale", listPriceEur: 15990, ...o }));
const setWeb = (web: Partial<V2Web>) => (mem.v2 = normalizeCarV2({ tech: { tradeActNo: "A1" }, web: { ...emptyV2Web(), show: true, ...web } }));
const web = () => (mem.v2 as AutoparksCarV2).web!;
const actions = () => calls.map((c) => c.action + (c.dry_run ? "?" : "") + (c.key ? "+" : ""));
async function all(opts: Parameters<typeof syncCarToSite>[1] = {}) {
  let skip: string[] = [];
  for (let i = 0; i < 20; i += 1) {
    const r = await syncCarToSite("ap-1", { ...opts, skip });
    if (r.state !== "photos") return r;
    skip = r.skip;
  }
  throw new Error("nebeidzas");
}

beforeEach(() => {
  vi.stubEnv("DZA_SYNC_SECRET", KEY);
  calls = [];
  site = { car: null, have: new Set(), fail: {}, candidates: [] };
  mem.history = [];
  mem.broken = "";
  setCar();
  setWeb({});
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    expect(url).toBe("https://www.dzintarzemeauto.lv/iriss_sync");
    const h = init.headers as Record<string, string>;
    expect(h["X-Iriss-Sign"]).toBe(signSiteRequest(KEY, h["X-Iriss-Time"]!, h["X-Iriss-Nonce"]!, String(init.body)));
    expect(JSON.stringify(h) + init.body).not.toContain(KEY);
    const c = JSON.parse(String(init.body)) as Call;
    calls.push(c);
    const [status, body] = reply(c);
    return new Response(JSON.stringify(body), { status });
  });
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("sūtīšana uz mājaslapu", () => {
  it("paraksta zināmais vektors (tas pats mājaslapas pusē)", () => {
    expect(signSiteRequest(KEY, "1798750000", "ab".repeat(16), '{"action":"upsert","x":"Āž"}')).toBe("9bdf285be079b901d05ca56371aabf0edeb86ab3bff335a57c678d3b634806a0");
  });

  it("bez noslēpuma nesūta neko", async () => {
    vi.stubEnv("DZA_SYNC_SECRET", "");
    expect(await syncCarToSite("ap-1")).toEqual({ state: "not_configured" });
    await queueSiteSync("ap-1");
    expect(calls).toEqual([]);
  });

  it("jauns auto: dati, visas bildes, tikai beigās redzams; otrreiz nesūta neko", async () => {
    expect(await all()).toEqual({ state: "sent" });
    const a = actions();
    expect(a.slice(0, 3)).toEqual(["upsert?", "upsert", "upsert"]);
    expect(a.filter((x) => x === "photos+")).toHaveLength(6);
    expect(a.at(-1)).toBe("status");
    expect(calls.at(-1)).toMatchObject({ status: 1, freeocta: 0, freefuel: 0 });
    expect(web().sync).toMatchObject({ siteId: 501, created: true, slug: "volvo-xc60/", error: "", sitePhotos: 6 });
    calls = [];
    expect(await all()).toEqual({ state: "sent" });
    expect(calls).toEqual([]);
  });

  it("līdzīgs auto lapā: jautā, rāda atšķirības un neko neieraksta pirms apstiprinājuma", async () => {
    site.candidates = [{ id: 210, title: "Volvo XC60" }];
    expect(await syncCarToSite("ap-1")).toEqual({ state: "candidates", candidates: site.candidates });
    expect(await syncCarToSite("ap-1", { choice: { siteId: 210, confirm: false } })).toEqual({
      state: "diff",
      siteId: 210,
      photos: 7,
      diff: [{ label: "Cena", from: "15 000 €", to: "15 990 €" }],
    });
    expect(calls.every((c) => c.dry_run === true)).toBe(true);
    expect(web().sync).toBeNull();
  });

  it("sasaistot esošu auto, apraksts un bildes lapā paliek, tukšie lauki paņemti no lapas", async () => {
    expect(await all({ choice: { siteId: 210, confirm: true } })).toEqual({ state: "sent" });
    expect(actions()).toEqual(["upsert?", "link", "upsert", "status"]);
    expect(calls[2]!.fields).not.toHaveProperty("description_lv");
    expect(web()).toMatchObject({ bodyType: "sedan", warranty: true, descriptionLv: "Lapas apraksts", photoIds: null });
    expect(web().sync).toMatchObject({ siteId: 210, created: false, sitePhotos: 7, keep: { short_name: "AWD / SUMMUM" } });
    expect(calls[2]!.fields).not.toHaveProperty("short_name");
  });

  it("statusa maiņa fonā: rezervēts - tikai atzīme, pārdots - noņem; «sold» nekad nesūta", async () => {
    await all();
    calls = [];
    setCar({ status: "reserved" });
    await queueSiteSync("ap-1");
    expect(calls).toHaveLength(1);
    expect(calls[0]).toMatchObject({ action: "status", status: 1, freefuel: 1 });
    setCar({ status: "sold" });
    await queueSiteSync("ap-1");
    expect(actions()).toEqual(["status", "unpublish"]);
    expect(JSON.stringify(calls)).not.toContain("sold");
    await queueSiteSync("ap-1");
    expect(calls).toHaveLength(2);
  });

  it("fonā nekad nepublicē auto, kas lapā vēl nav bijis", async () => {
    await queueSiteSync("ap-1");
    expect(calls).toEqual([]);
  });

  it("izslēgts «Rādīt» pirms pirmās sūtīšanas - lapai neko nesūta", async () => {
    setWeb({ show: false });
    expect(await syncCarToSite("ap-1")).toEqual({ state: "hidden" });
    expect(calls).toEqual([]);
  });

  it("kļūda saglabājas redzama un atkārtojot pazūd", async () => {
    site.fail.status = { status: 500, error: "db" };
    expect(await all()).toEqual({ state: "error", error: "db" });
    expect(web().sync!.error).toBe("db");
    site.fail = {};
    calls = [];
    expect(await all()).toEqual({ state: "sent" });
    expect(actions()).toEqual(["status"]);
    expect(web().sync!.error).toBe("");
  });

  it("noņemta akcijas cena tiek notīrīta arī lapā, vienreiz", async () => {
    setWeb({ actionPriceEur: 14990 });
    await all();
    mem.v2 = normalizeCarV2({ ...(mem.v2 as AutoparksCarV2), web: { ...web(), actionPriceEur: null } });
    calls = [];
    await all();
    expect(calls).toHaveLength(1);
    expect(calls[0]).toMatchObject({ action: "upsert", clear: ["new_price"] });
    calls = [];
    await all();
    expect(calls).toEqual([]);
  });

  it("nenolasāma bilde sūtīšanu neaptur", async () => {
    mem.broken = "id:c";
    expect(await all()).toEqual({ state: "error", error: "bilde" });
    expect(site.car!.status).toBe(1);
    expect(site.have.size).toBe(5);
  });

  it("dzēšot auto - noņem un atsaista; «Atsaistīt» lapas sludinājumu neaiztiek", async () => {
    await all();
    calls = [];
    expect(await removeCarFromSite("ap-1")).toBe(true);
    expect(calls).toMatchObject([{ action: "unpublish" }, { action: "link", dza_id: 0 }]);
    calls = [];
    expect((await unlinkCarFromSite("ap-1")).ok).toBe(true);
    expect(actions()).toEqual(["link"]);
    expect(web()).toMatchObject({ show: false, sync: null });
    site.fail.unpublish = { status: 500, error: "db" };
    setWeb({ sync: { siteId: 5 } as V2Web["sync"] });
    expect(await removeCarFromSite("ap-1")).toBe(false);
  });
});

describe("siteSyncSecret", () => {
  const relay = "releja-atslega-testam-0001";
  it("savs noslēpums vispirms; citādi atvasina tikai produkcijā un releja atslēgu neatklāj", () => {
    expect(siteSyncSecret({ DZA_SYNC_SECRET: KEY, IRISS_LISTINGS_RELAY_TOKEN: relay, VERCEL_ENV: "production" })).toBe(KEY);
    const d = siteSyncSecret({ IRISS_LISTINGS_RELAY_TOKEN: relay, VERCEL_ENV: "production" });
    expect(d).toMatch(/^[a-f0-9]{64}$/);
    expect(d).not.toContain(relay);
    expect(siteSyncSecret({ IRISS_LISTINGS_RELAY_TOKEN: relay, VERCEL_ENV: "preview" })).toBe("");
    expect(siteSyncSecret({ VERCEL_ENV: "production" })).toBe("");
  });
});
