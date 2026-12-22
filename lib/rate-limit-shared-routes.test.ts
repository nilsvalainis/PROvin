/**
 * Maršruti, kas agrāk skaitīja tikai savas instances atmiņā, tagad lieto kopīgo `checkRateLimit`.
 * Bez Redis/KV jāstrādā kā līdz šim; ar Redis limits ir kopīgs visām instancēm; Redis kļūda klientu neaptur.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const partner = vi.hoisted(() => ({ current: null as { id: string; dealerEnabled: boolean } | null, walletCalls: 0 }));

vi.mock("@/lib/admin-ad-visit-store", () => ({ incrementAdVisit: async () => undefined }));
vi.mock("@/lib/sample-report-click-store", () => ({ incrementSampleReportClick: async () => undefined }));
vi.mock("@/lib/blog/posts", () => ({ getBlogPost: () => ({ slug: "raksts" }), normalizeBlogSlug: (s: string) => s }));
vi.mock("@/lib/blog/view-store", () => ({ incrementBlogView: async () => 1 }));
vi.mock("@/lib/b2b-partner-auth", () => ({ resolveActiveB2bPartner: async () => partner.current }));
vi.mock("@/lib/b2b-partner-credit-store", () => ({
  updateB2bCreditWallet: async () => {
    partner.walletCalls += 1;
    return { ok: false };
  },
}));
vi.mock("@/lib/b2b-partner-place-vin-order", () => ({
  createPartnerCreditVinOrder: async () => ({ ok: false }),
  schedulePartnerCreditVinOrderFollowups: () => undefined,
}));

import { POST as adVisit } from "@/app/api/ad-visit/route";
import { POST as blogView } from "@/app/api/blog-views/route";
import { POST as testPricing } from "@/app/api/checkout/test-pricing/route";
import { POST as partnerOrder } from "@/app/api/partner/orders/route";
import { POST as partnerBulk } from "@/app/api/partner/orders/bulk/route";
import { POST as sampleClick } from "@/app/api/sample-report-click/route";
import { B2B_PARTNER_ORDER_RATE_MAX } from "@/lib/b2b-partner-order-rate-limit";

let seq = 0;
const nextIp = () => `198.51.100.${++seq}`;
const req = (ip: string, body: unknown = {}) =>
  new Request("http://localhost/api/x", {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-forwarded-for": ip },
    body: JSON.stringify(body),
  });

const PUBLIC: { name: string; max: number; post: (r: Request) => Promise<Response>; body: unknown }[] = [
  { name: "ad-visit", max: 40, post: adVisit, body: {} },
  { name: "blog-views", max: 40, post: blogView, body: { slug: "raksts" } },
  { name: "sample-report-click", max: 30, post: sampleClick, body: {} },
  { name: "checkout/test-pricing", max: 40, post: testPricing, body: {} },
];

/** Viltots Redis: katrs pipeline = INCR; `count` ir kopīgs «visām instancēm». */
function stubRedis(respond: () => Response) {
  vi.stubEnv("KV_REST_API_URL", "https://redis.test");
  vi.stubEnv("KV_REST_API_TOKEN", "test");
  const f = vi.fn(async () => respond());
  vi.stubGlobal("fetch", f);
  return f;
}
const redisCount = (n: number) => () => Response.json([{ result: n }, { result: 1 }, { result: 60_000 }]);

beforeEach(() => {
  partner.current = null;
  partner.walletCalls = 0;
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe.each(PUBLIC)("$name", ({ post, body, max }) => {
  it("bez Redis: tieši tikpat pieprasījumu kā līdz šim, tad 429; cita IP nav skarta", async () => {
    const ip = nextIp();
    for (let i = 0; i < max; i++) expect((await post(req(ip, body))).status).not.toBe(429);
    const blocked = await post(req(ip, body));
    expect(blocked.status).toBe(429);
    expect(Number(blocked.headers.get("Retry-After"))).toBeGreaterThan(0);
    expect((await post(req(nextIp(), body))).status).not.toBe(429);
  });

  it("ar Redis: citas instances patērēts limits skaitās", async () => {
    const redis = stubRedis(redisCount(max + 1));
    expect((await post(req(nextIp(), body))).status).toBe(429);
    expect(redis).toHaveBeenCalled();
  });

  it("Redis kļūda klientu neaptur", async () => {
    stubRedis(() => new Response("", { status: 500 }));
    expect((await post(req(nextIp(), body))).status).not.toBe(429);
  });
});

describe("partnera pasūtījumi", () => {
  const order = { vin: "WBAFF41000L090020", plan: "business", auditPurpose: "purchase" };

  it("limits ir uz partneri (ne IP), kopīgs abiem maršrutiem, un maku pēc tā neaiztiek", async () => {
    partner.current = { id: "p-limits", dealerEnabled: true };
    for (let i = 0; i < B2B_PARTNER_ORDER_RATE_MAX; i++) {
      const res = await (i % 2 ? partnerBulk(req(nextIp())) : partnerOrder(req(nextIp(), order)));
      expect(res.status).not.toBe(429);
    }
    const before = partner.walletCalls;
    for (const post of [partnerOrder, partnerBulk]) {
      const res = await post(req(nextIp(), order));
      expect(res.status).toBe(429);
      expect(await res.json()).toEqual({ error: "rate_limited" });
    }
    expect(partner.walletCalls).toBe(before);

    partner.current = { id: "p-cits", dealerEnabled: true };
    expect((await partnerOrder(req("198.51.100.1", order))).status).not.toBe(429);
  });

  it("bez sesijas: 401, limits netiek tērēts", async () => {
    const redis = stubRedis(redisCount(1));
    expect((await partnerOrder(req(nextIp(), order))).status).toBe(401);
    expect((await partnerBulk(req(nextIp(), order))).status).toBe(401);
    expect(redis).not.toHaveBeenCalled();
  });
});
