import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ synced: null as string | null }));

vi.mock("@/lib/staff-auth", () => ({
  requireIrissSectionApi: async () => ({ ok: true as const, staff: { sub: "x" } }),
}));
vi.mock("@/lib/iriss-listings-sync", () => ({
  runIrissListingsOrderLinkSync: async (args: { orderId: string; sourceUrl: string }) => {
    h.synced = args.sourceUrl;
    return { ok: true, status: "ok", vehicleCount: 0, newCount: 0, warnings: [] };
  },
}));
vi.mock("@/lib/marketplace/view", () => ({ readIrissListingsLatestViewWithMarketplace: async () => ({ vehicles: [] }) }));
vi.mock("@/lib/iriss-pasutijumi-store", () => ({
  isSafeIrissPasutijumsId: (id: string) => /^ip_\d+$/.test(id),
  readIrissPasutijums: async () => null,
  readIrissListingOrderOv: async () => ({}),
}));
vi.mock("@/lib/iriss-listing-order-gate", () => ({ isEcarstradeNoPriceNoBid: () => false }));
vi.mock("@/lib/iriss-listing-match-store", () => ({ prepareIrissListingMatchWorkspace: async () => null, orderRoomMatchProps: () => null }));
vi.mock("@/lib/iriss-order-room", () => ({ buildIrissOrderRoomHits: () => [] }));

import { POST } from "@/app/api/admin/iriss-pasutijumi/[id]/read-listing/route";
import { NON_HTTP_SCHEMES, SSRF_FETCH_TARGETS } from "@/lib/security-url-test-vectors";

function req(body: unknown, id = "ip_1"): Request {
  return new Request(`https://www.provin.lv/api/admin/iriss-pasutijumi/${id}/read-listing`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

const ctx = { params: Promise.resolve({ id: "ip_1" }) };

describe("POST read-listing (sourceUrl drošība)", () => {
  beforeEach(() => {
    h.synced = null;
  });

  it("400 missing_url", async () => {
    expect((await POST(req({}), ctx)).status).toBe(400);
  });

  it("400 url_not_allowed: metadata, evil, javascript", async () => {
    for (const sourceUrl of [...NON_HTTP_SCHEMES, ...SSRF_FETCH_TARGETS, "https://evil.example/lot/1"]) {
      const res = await POST(req({ sourceUrl }), ctx);
      expect(res.status, sourceUrl).toBe(400);
      expect(await res.json()).toEqual({ error: "url_not_allowed" });
    }
    expect(h.synced).toBeNull();
  });

  it("atļauta openlane saite sinhronizē", async () => {
    const sourceUrl = "https://www.openlane.eu/en/findcar?makes=volvo";
    expect((await POST(req({ sourceUrl }), ctx)).status).toBe(200);
    expect(h.synced).toBe(sourceUrl);
  });
});