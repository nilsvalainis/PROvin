/**
 * Papildu admin rakstošie maršruti bez atsevišķa handler testa.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const auth = vi.hoisted(() => ({ hasSession: false }));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/admin-auth", () => ({
  getAdminSession: vi.fn(async () => (auth.hasSession ? { email: "admin@test.local" } : null)),
  getAdminOrStaffActor: vi.fn(async () => (auth.hasSession ? { kind: "admin" as const } : null)),
}));
vi.mock("@/lib/staff-auth", async () => {
  const { NextResponse } = await import("next/server");
  const deny = { ok: false as const, response: NextResponse.json({ error: "unauthorized" }, { status: 401 }) };
  return {
    getStaffSession: vi.fn(async () => null),
    requireIrissSectionApi: vi.fn(async () => deny),
    requireLogisticsApi: vi.fn(async () => deny),
    requireAdminOnlyApi: vi.fn(async () => deny),
  };
});

const SESSION = "cs_test_more_write_01";

type Case = {
  label: string;
  importPath: string;
  method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  body?: unknown;
  ctx?: { params: Promise<Record<string, string>> };
};

const CASES: Case[] = [
  { label: "blog-comments DELETE", importPath: "@/app/api/admin/blog-comments/route", method: "DELETE", body: {} },
  { label: "contradiction-feedback weekly GET", importPath: "@/app/api/admin/contradiction-feedback/weekly/route", method: "GET" },
  { label: "dealer-coverage-kb GET", importPath: "@/app/api/admin/dealer-coverage-kb/route", method: "GET" },
  { label: "ecsdd apply POST", importPath: "@/app/api/admin/ecsdd/apply/route", method: "POST", body: { sessionId: SESSION } },
  { label: "ecsdd session POST", importPath: "@/app/api/admin/ecsdd/session/route", method: "POST", body: {} },
  { label: "iriss-listings reset POST", importPath: "@/app/api/admin/iriss-listings/reset/route", method: "POST", body: {} },
  { label: "iriss-listings sync-now POST", importPath: "@/app/api/admin/iriss-listings/sync-now/route", method: "POST", body: {} },
  { label: "iriss-listings gone GET", importPath: "@/app/api/admin/iriss-listings/gone/route", method: "GET" },
  { label: "ad-attribution export GET", importPath: "@/app/api/admin/ad-attribution/export/route", method: "GET" },
  { label: "adify-history POST", importPath: "@/app/api/admin/adify-history/route", method: "POST", body: {} },
  { label: "auction-text-translate POST", importPath: "@/app/api/admin/auction-text-translate/route", method: "POST", body: {} },
  { label: "checkcar-import POST", importPath: "@/app/api/admin/checkcar-import/route", method: "POST", body: {} },
];

beforeEach(() => {
  auth.hasSession = false;
});

describe.each(CASES)("$label", ({ importPath, method, body, ctx }) => {
  it("bez sesijas 401", async () => {
    const mod = await import(importPath);
    const handler = mod[method] as (req: Request, c?: unknown) => Promise<Response>;
    const res = await handler(
      new Request("http://localhost/", {
        method,
        headers: body !== undefined ? { "Content-Type": "application/json" } : undefined,
        body: body !== undefined ? JSON.stringify(body) : undefined,
      }),
      ctx,
    );
    expect(res.status).toBe(401);
  }, 30_000);
});