import fs from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { listApiRouteFiles } from "@/lib/api-route-coverage";

const CRON_SECRET = "cron-test-secret-".padEnd(24, "z");

function cronRoutes(): string[] {
  return listApiRouteFiles().filter((r) => r.startsWith("app/api/cron/"));
}

const CRON_GATE_MARKERS = [
  "cronSecretGate",
  "bearerMatchesAnySecret",
  "authorizeMorningSummaryCron",
  "listingHistoryRetryRouteGate",
  "orderAutoIntakeRouteGate",
  "authorizeCostSnapshotCron",
  "function isAuthorized",
  "CRON_SECRET",
] as const;

function cronRouteHasAuthGate(src: string): boolean {
  if (CRON_GATE_MARKERS.some((m) => src.includes(m))) return true;
  return /missing_cron_secret|missing_authorization/.test(src) && /Bearer/.test(src);
}

describe("cron maršruti: statiska autentifikācija", () => {
  it.each(cronRoutes())("%s aizsargāts ar cron-bearer vai atvasinātu gate", (rel) => {
    const src = fs.readFileSync(path.join(process.cwd(), rel), "utf8");
    expect(cronRouteHasAuthGate(src)).toBe(true);
    const positions = [
      ...CRON_GATE_MARKERS.map((needle) => src.indexOf(needle)),
      src.search(/function isAuthorized/),
    ].filter((i) => i >= 0);
    const gateIdx = positions.length ? Math.min(...positions) : -1;
    const handlerIdx = src.search(/export async function (GET|POST)/);
    expect(gateIdx).toBeGreaterThan(-1);
    expect(handlerIdx).toBeGreaterThan(-1);
    expect(gateIdx).toBeLessThan(handlerIdx + 800);
  });
});

describe("cron handler piemēri (bez tīkla)", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it("GET /api/cron/unpaid-orders-remind: bez Bearer - 401", async () => {
    vi.doMock("@/lib/admin-unpaid-remind-cron", () => ({
      runUnpaidOrdersAdminReminder: vi.fn(async () => ({ ok: true, notified: 0, pushSent: 0 })),
    }));
    const { GET } = await import("@/app/api/cron/unpaid-orders-remind/route");
    vi.stubEnv("CRON_SECRET", CRON_SECRET);
    const bare = await GET(new Request("http://x/api/cron/unpaid-orders-remind"));
    expect(bare.status).toBe(401);
    const bad = await GET(
      new Request("http://x/api/cron/unpaid-orders-remind", { headers: { authorization: "Bearer wrong" } }),
    );
    expect(bad.status).toBe(403);
    const ok = await GET(
      new Request("http://x/api/cron/unpaid-orders-remind", {
        headers: { authorization: `Bearer ${CRON_SECRET}` },
      }),
    );
    expect(ok.status).toBe(200);
  });

  it("POST /api/cron/order-listing-history-retry: bez Bearer - 401", async () => {
    const { POST } = await import("@/app/api/cron/order-listing-history-retry/route");
    vi.stubEnv("CRON_SECRET", CRON_SECRET);
    const res = await POST(
      new Request("http://x/api/cron/order-listing-history-retry", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ sessionId: "cs_test_session_1", listingUrl: "https://www.ss.lv/msg/example.html" }),
      }),
    );
    expect(res.status).toBe(401);
  });
});