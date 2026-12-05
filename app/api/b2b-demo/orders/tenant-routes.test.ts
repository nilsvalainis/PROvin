import { createHmac } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  addB2bDemoTenantOrder,
  createB2bDemoTenantWithOwner,
  createMemoryB2bDemoRepository,
  setB2bDemoRepositoryForTests,
} from "@/lib/b2b-demo-store";
import { B2B_DEMO_SESSION_COOKIE, resolveB2bDemoSessionSecret } from "@/lib/b2b-demo-session-token";
import type { B2bDemoSession } from "@/lib/b2b-demo-types";

const jar = new Map<string, string>();
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (jar.has(name) ? { name, value: jar.get(name)! } : undefined),
    set: (name: string, value: string) => jar.set(name, value),
  }),
  headers: async () => new Headers(),
}));

function signDemoSession(session: B2bDemoSession): string {
  const secret = resolveB2bDemoSessionSecret({ NODE_ENV: "development" });
  const exp = Date.now() + 60_000;
  const payload = Buffer.from(JSON.stringify({ ...session, exp }), "utf8").toString("base64url");
  const sig = createHmac("sha256", secret).update(payload).digest("hex");
  return `${payload}.${sig}`;
}

describe("B2B demo pasūtījumu API tenant izolācija", () => {
  let tenantA: string;
  let tenantB: string;
  let orderA: string;
  let orderB: string;
  let sessionA: B2bDemoSession;

  beforeEach(async () => {
    jar.clear();
    vi.stubEnv("NODE_ENV", "development");
    const repo = createMemoryB2bDemoRepository();
    setB2bDemoRepositoryForTests(repo);
    const a = await createB2bDemoTenantWithOwner(
      { name: "A Auto", slug: "a-auto", ownerEmail: "a@demo.lv", ownerName: "A", ownerPassword: "pass-a-999" },
      repo,
    );
    const b = await createB2bDemoTenantWithOwner(
      { name: "B Auto", slug: "b-auto", ownerEmail: "b@demo.lv", ownerName: "B", ownerPassword: "pass-b-999" },
      repo,
    );
    tenantA = a.tenant.tenantId;
    tenantB = b.tenant.tenantId;
    orderA = (await addB2bDemoTenantOrder(tenantA, { clientName: "Klients A", brandModel: "BMW" }, repo)).orderId;
    orderB = (await addB2bDemoTenantOrder(tenantB, { clientName: "Klients B", brandModel: "Audi" }, repo)).orderId;
    sessionA = { tenantId: tenantA, userId: a.owner.userId, email: a.owner.email, role: "owner" };
    jar.set(B2B_DEMO_SESSION_COOKIE, signDemoSession(sessionA));
  });

  afterEach(() => {
    setB2bDemoRepositoryForTests(null);
    vi.unstubAllEnvs();
  });

  it("GET saraksts rāda tikai sava tenanta pasūtījumus", async () => {
    const { GET } = await import("@/app/api/b2b-demo/orders/route");
    const res = await GET(new Request("http://localhost/api/b2b-demo/orders?page=1&limit=20"));
    expect(res.status).toBe(200);
    const page = (await res.json()) as { rows: { orderId: string; clientName?: string }[] };
    expect(page.rows).toHaveLength(1);
    expect(page.rows[0]?.orderId).toBe(orderA);
    expect(page.rows.some((row) => row.orderId === orderB)).toBe(false);
  });

  it("GET cita tenanta orderId ar A sesiju -> 404", async () => {
    const { GET } = await import("@/app/api/b2b-demo/orders/[id]/route");
    const res = await GET(new Request("http://localhost"), { params: Promise.resolve({ id: orderB }) });
    expect(res.status).toBe(404);
    const own = await GET(new Request("http://localhost"), { params: Promise.resolve({ id: orderA }) });
    expect(own.status).toBe(200);
    const body = (await own.json()) as { order: { clientName: string } };
    expect(body.order.clientName).toBe("Klients A");
  });

});