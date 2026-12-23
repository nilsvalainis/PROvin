import { beforeEach, describe, expect, it, vi } from "vitest";

let admin = false;
const limits: string[] = [];
let blocked = "";
const run = vi.fn();
vi.mock("@/lib/admin-auth", () => ({ getAdminSession: async () => admin }));
vi.mock("@/lib/rate-limit", () => ({
  checkRateLimit: async (key: string) => {
    limits.push(key);
    return blocked && key.startsWith(blocked) ? { ok: false, retryAfterSec: 60 } : { ok: true };
  },
}));
vi.mock("@/lib/vin-preview-sources", () => ({ runVinPreview: (...a: unknown[]) => run(...a) }));

const { POST } = await import("@/app/api/vin-prieksskats/route");

function req(vin: unknown, headers: Record<string, string> = {}) {
  return new Request("https://www.provin.lv/api/vin-prieksskats", {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-real-ip": "192.0.2.1", ...headers },
    body: JSON.stringify({ vin }),
  });
}
const lines = async (res: Response) => (await res.text()).trim().split("\n").map((l) => JSON.parse(l) as unknown);
const found = { items: [{ type: "mileage", count: 12 }], state: "found" };

beforeEach(() => {
  admin = false;
  blocked = "";
  limits.length = 0;
  run.mockReset();
  run.mockResolvedValue(found);
  vi.stubEnv("NEXT_PUBLIC_VIN_PREVIEW", "1");
});

describe("POST /api/vin-prieksskats", () => {
  it("karogs izslēgts: 404 bez avotu izsaukuma; admin sesija drīkst", async () => {
    vi.stubEnv("NEXT_PUBLIC_VIN_PREVIEW", "");
    expect((await POST(req("WVWZZZ3CZJE100001"))).status).toBe(404);
    expect(run).not.toHaveBeenCalled();
    admin = true;
    expect((await POST(req("WVWZZZ3CZJE100001"))).status).toBe(200);
  });

  it("straume: starprezultāts, tad gala stāvoklis; atbildē nav VIN", async () => {
    run.mockImplementation(async (_vin: string, o: { onItems: (i: unknown) => void }) => {
      o.onItems([{ type: "mileage", count: 3 }]);
      return found;
    });
    const res = await POST(req(" wvwzzz3czje100002 "));
    expect(res.headers.get("cache-control")).toBe("no-store");
    const text = await res.clone().text();
    expect(text).not.toContain("100002");
    expect(await lines(res)).toEqual([{ items: [{ type: "mileage", count: 3 }] }, found]);
    expect(run.mock.calls[0]?.[0]).toBe("WVWZZZ3CZJE100002");
  });

  it("kešs pēc VIN; nepilnu rezultātu nekešo", async () => {
    await (await POST(req("WVWZZZ3CZJE100003"))).text();
    expect(await lines(await POST(req("WVWZZZ3CZJE100003")))).toEqual([found]);
    expect(run).toHaveBeenCalledTimes(1);
    run.mockResolvedValue({ items: [], state: "unavailable" });
    await (await POST(req("WVWZZZ3CZJE100004"))).text();
    await (await POST(req("WVWZZZ3CZJE100004"))).text();
    expect(run).toHaveBeenCalledTimes(3);
  });

  it("nederīgs VIN, numurzīme, svešs avots - noraida pirms limitiem", async () => {
    for (const bad of ["AB1234", "WVWZZZ3CZJE10000", "../../x", 5, undefined]) expect((await POST(req(bad))).status).toBe(400);
    expect((await POST(req("WVWZZZ3CZJE100005", { "sec-fetch-site": "cross-site" }))).status).toBe(403);
    expect(limits).toEqual([]);
  });

  it("IP limits 429 un kopējie dienas griesti 503 aptur avotus; keša atbilde kopējos griestus netērē", async () => {
    for (const key of ["vin-preview-burst", "vin-preview-day"]) {
      blocked = key;
      const res = await POST(req("WVWZZZ3CZJE100006"));
      expect([res.status, res.headers.get("retry-after")]).toEqual([429, "60"]);
    }
    blocked = "vin-preview-global";
    expect((await POST(req("WVWZZZ3CZJE100006"))).status).toBe(503);
    expect(run).not.toHaveBeenCalled();
    blocked = "";
    await (await POST(req("WVWZZZ3CZJE100006"))).text();
    blocked = "vin-preview-global";
    expect((await POST(req("WVWZZZ3CZJE100006"))).status).toBe(200);
  });
});
