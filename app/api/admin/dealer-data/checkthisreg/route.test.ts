import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ session: true as boolean, writes: [] as [string, unknown][] }));

vi.mock("@/lib/admin-auth", () => ({ getAdminSession: async () => (h.session ? { sub: "admin" } : null) }));
vi.mock("@/lib/checkthisreg-ingest", () => ({ readCtrOrderRecord: async () => null }));
vi.mock("@/lib/dealer-data-job-store", () => ({ readDealerDataJob: async () => null }));
vi.mock("@/lib/checkthisreg-task-store", () => ({
  readCtrTaskMark: async () => null,
  writeCtrTaskMark: async (id: string, mark: unknown) => {
    h.writes.push([id, mark]);
    return true;
  },
  loadCtrTaskView: async () => ({ view: null, mark: null }),
}));

import { POST } from "@/app/api/admin/dealer-data/checkthisreg/route";

function req(body: unknown, origin = "https://www.provin.lv"): Request {
  return new Request("https://www.provin.lv/api/admin/dealer-data/checkthisreg", {
    method: "POST",
    headers: { "content-type": "application/json", host: "www.provin.lv", origin },
    body: JSON.stringify(body),
  });
}

describe("POST /api/admin/dealer-data/checkthisreg (uzdevuma atzīme)", () => {
  beforeEach(() => {
    h.session = true;
    h.writes.length = 0;
  });

  it("bez admina sesijas - 401", async () => {
    h.session = false;
    expect((await POST(req({ sessionId: "cs_abc", action: "ordered" }))).status).toBe(401);
  });

  it("svešs Origin - 403", async () => {
    expect((await POST(req({ sessionId: "cs_abc", action: "ordered" }, "https://evil.example"))).status).toBe(403);
    expect(h.writes).toHaveLength(0);
  });

  it("validācija: sessionId un darbība", async () => {
    expect((await POST(req({ sessionId: "../x", action: "ordered" }))).status).toBe(400);
    expect((await POST(req({ sessionId: "cs_abc", action: "anulet" }))).status).toBe(400);
    expect(h.writes).toHaveLength(0);
  });

  it("Pasūtīts / Nav vajadzīgs / atcelt", async () => {
    expect((await POST(req({ sessionId: "cs_abc", action: "ordered" }))).status).toBe(200);
    expect((await POST(req({ sessionId: "cs_abc", action: "dismissed" }))).status).toBe(200);
    expect((await POST(req({ sessionId: "cs_abc", action: "clear" }))).status).toBe(200);
    expect(h.writes.map(([, m]) => (m as { state?: string } | null)?.state ?? null)).toEqual(["ordered", "dismissed", null]);
  });
});
