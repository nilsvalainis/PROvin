import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from "vitest";

import {
  CRON_ROUTE_SPECS,
  FAKE_CRON_SECRET,
  INTERNAL_BEARER_ROUTE_SPECS,
  cronRouteFileExists,
  cronRouteUsesAuthGuard,
  listCronRouteSlugs,
  readVercelCronPaths,
  responseBodyLooksSafe,
  type CronRouteSpec,
  type InternalBearerRouteSpec,
} from "@/lib/cron-route-auth.harness";
import { cronRouteImporters } from "@/lib/cron-route-dynamic-imports";

vi.mock("next/server", async (importOriginal) => {
  const actual = await importOriginal<typeof import("next/server")>();
  return {
    ...actual,
    after: () => {
      /* fona darbu testos nepalaižam */
    },
  };
});

function stubCronEnv(spec: CronRouteSpec) {
  vi.stubEnv("CRON_SECRET", FAKE_CRON_SECRET);
  vi.stubEnv("ADMIN_DRAFT_BACKUP_CRON_SECRET", "");
  vi.stubEnv("ADMIN_DEALER_DATA_CRON_SECRET", "");
  vi.stubEnv("ADMIN_IRISS_LISTINGS_CRON_SECRET", "");
  if (spec.extraEnv) {
    for (const [k, v] of Object.entries(spec.extraEnv)) vi.stubEnv(k, v);
  }
}

function applyLibMocks(mocks: Array<{ module: string; exportName: string }>): Map<string, ReturnType<typeof vi.fn>> {
  const spies = new Map<string, ReturnType<typeof vi.fn>>();
  const byModule = new Map<string, Set<string>>();
  for (const { module, exportName } of mocks) {
    if (!byModule.has(module)) byModule.set(module, new Set());
    byModule.get(module)!.add(exportName);
  }
  for (const [module, exportNames] of byModule) {
    vi.doMock(module, async (importOriginal) => {
      const actual = (await importOriginal()) as Record<string, unknown>;
      const bag: Record<string, unknown> = { ...actual };
      for (const exportName of exportNames) {
        const spy = vi.fn().mockResolvedValue({ ok: true });
        spies.set(`${module}::${exportName}`, spy);
        bag[exportName] = spy;
      }
      return bag;
    });
  }
  return spies;
}

async function importCronRoute(spec: CronRouteSpec) {
  vi.resetModules();
  const spies = applyLibMocks(spec.mocks);
  stubCronEnv(spec);
  const mod = await cronRouteImporters[spec.slug]!();
  return { mod, spies };
}

type RouteHandlers = { GET?: (req: Request) => Promise<Response>; POST?: (req: Request) => Promise<Response> };

async function invokeCronHandler(mod: RouteHandlers, spec: CronRouteSpec, req: Request): Promise<Response> {
  const handler = spec.method === "POST" ? mod.POST : mod.GET;
  if (!handler) throw new Error(`Trūkst ${spec.method} handler ${spec.slug}`);
  return handler(req);
}

async function invokeInternalHandler(mod: RouteHandlers, spec: InternalBearerRouteSpec, req: Request): Promise<Response> {
  const handler = spec.method === "POST" ? mod.POST : mod.GET;
  if (!handler) throw new Error(`Trūkst ${spec.method} handler ${spec.pathname}`);
  return handler(req);
}

function cronRequest(spec: CronRouteSpec, headers: Record<string, string> = {}) {
  const url = `http://test.local/api/cron/${spec.slug}`;
  if (spec.method === "POST") {
    return new Request(url, {
      method: "POST",
      headers: { "content-type": "application/json", ...headers },
      body: JSON.stringify({ sessionId: "cs_test_session_id_xx", vin: "ZZ999999999ZZZZZ9" }),
    });
  }
  return new Request(url, { headers });
}

async function importInternalRoute(spec: InternalBearerRouteSpec) {
  vi.resetModules();
  const spies = applyLibMocks(spec.mocks);
  vi.stubEnv(spec.envKey, spec.envValue);
  const mod = await import(spec.importPath);
  return { mod, spies };
}

function internalRequest(spec: InternalBearerRouteSpec, headers: Record<string, string> = {}) {
  const url = spec.url ?? `http://test.local${spec.pathname}`;
  if (spec.method === "POST") {
    return new Request(url, {
      method: "POST",
      headers: { "content-type": "application/json", ...headers },
      body: spec.body ?? "{}",
    });
  }
  return new Request(url, { headers });
}

describe("vercel.json cron manifests", () => {
  const vercelPaths = readVercelCronPaths();

  it("katram cron ceļam ir route.ts un auth vārti", () => {
    for (const p of vercelPaths) {
      expect(p).toMatch(/^\/api\/cron\/[a-z0-9-]+$/);
      const slug = p.replace("/api/cron/", "");
      expect(cronRouteFileExists(slug)).toBe(true);
      expect(cronRouteUsesAuthGuard(slug)).toBe(true);
    }
  });

  it("visi app/api/cron maršruti iekļauti CRON_ROUTE_SPECS", () => {
    const slugs = listCronRouteSlugs();
    const specSlugs = new Set(CRON_ROUTE_SPECS.map((s) => s.slug));
    for (const slug of slugs) {
      expect(specSlugs.has(slug)).toBe(true);
    }
  });

  it("cronRouteImporters sedz katru cron slug", () => {
    for (const slug of listCronRouteSlugs()) {
      expect(typeof cronRouteImporters[slug]).toBe("function");
    }
  });
});

describe("cron maršrutu auth (katrs handlers)", () => {
  let fetchSpy: MockInstance;

  beforeEach(() => {
    fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response("{}", { status: 200 })) as MockInstance;
  });

  afterEach(() => {
    fetchSpy.mockRestore();
    vi.unstubAllEnvs();
    vi.doUnmock("@/lib/admin-audit-sla-warning-run");
    vi.resetModules();
  });

  it.each(CRON_ROUTE_SPECS.map((s) => [s.slug, s] as const))("%s: nepareizs tokens -> 403, bez ārējiem izsaukumiem", async (slug, spec) => {
    const { mod, spies } = await importCronRoute(spec);
    const res = await invokeCronHandler(mod, spec, cronRequest(spec, { authorization: "Bearer wrong-token-value-xx" }));
    expect(res.status).toBe(403);
    const text = await res.text();
    expect(responseBodyLooksSafe(text)).toBe(true);
    expect(fetchSpy).not.toHaveBeenCalled();
    for (const spy of spies.values()) expect(spy).not.toHaveBeenCalled();
    void slug;
  });

  it.each(CRON_ROUTE_SPECS.map((s) => [s.slug, s] as const))("%s: bez Authorization -> 401 vai zināms trūkums", async (slug, spec) => {
    const { mod, spies } = await importCronRoute(spec);
    const res = await invokeCronHandler(mod, spec, cronRequest(spec));
    const routes403WithoutAuth = new Set([
      "csdd-paid-auto",
      "quick-eval-cleanup",
      "vin-memory-auction-ingest",
      "vin-memory-lot-vins",
      "vin-memory-sync",
      "vin-model-learn",
      "dealer-coverage-refresh",
      "iriss-marketplace-ttl",
    ]);
    if (routes403WithoutAuth.has(slug)) {
      expect(res.status).toBe(403);
    } else {
      expect(res.status).toBe(401);
    }
    expect(fetchSpy).not.toHaveBeenCalled();
    for (const spy of spies.values()) expect(spy).not.toHaveBeenCalled();
  });

  it.each(CRON_ROUTE_SPECS.map((s) => [s.slug, s] as const))("%s: bez CRON_SECRET -> aizvērts (503 vai zināms trūkums)", async (slug, spec) => {
    vi.resetModules();
    applyLibMocks(spec.mocks);
    vi.stubEnv("CRON_SECRET", "");
    vi.stubEnv("ADMIN_DRAFT_BACKUP_CRON_SECRET", "");
    vi.stubEnv("ADMIN_DEALER_DATA_CRON_SECRET", "");
    vi.stubEnv("ADMIN_IRISS_LISTINGS_CRON_SECRET", "");
    const mod = await cronRouteImporters[spec.slug]!();
    const res = await invokeCronHandler(mod, spec, cronRequest(spec, { authorization: "Bearer anything" }));
    if (slug === "iriss-marketplace-ttl") {
      expect(res.status).toBe(403);
    } else {
      expect(res.status).toBe(503);
    }
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});

describe("iekšējie Bearer maršruti", () => {
  let fetchSpy: MockInstance;

  beforeEach(() => {
    fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response("{}", { status: 200 })) as MockInstance;
  });

  afterEach(() => {
    fetchSpy.mockRestore();
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it.each(INTERNAL_BEARER_ROUTE_SPECS.map((s) => [s.pathname, s] as const))(
    "%s: bez env noslēpuma -> 401, bez fetch",
    async (pathname, spec) => {
      vi.resetModules();
      applyLibMocks(spec.mocks);
      vi.stubEnv(spec.envKey, "");
      const mod = (await import(spec.importPath)) as RouteHandlers;
      const res = await invokeInternalHandler(mod, spec, internalRequest(spec, { authorization: `Bearer ${spec.envValue}` }));
      expect(res.status).toBe(401);
      const text = await res.text();
      expect(responseBodyLooksSafe(text)).toBe(true);
      expect(fetchSpy).not.toHaveBeenCalled();
      void pathname;
    },
  );

  it.each(INTERNAL_BEARER_ROUTE_SPECS.map((s) => [s.pathname, s] as const))(
    "%s: nepareizs tokens -> 401, bez fetch",
    async (pathname, spec) => {
      const { mod, spies } = await importInternalRoute(spec);
      const res = await invokeInternalHandler(mod, spec, internalRequest(spec, { authorization: "Bearer wrong-internal-token-xx" }));
      expect(res.status).toBe(401);
      expect(fetchSpy).not.toHaveBeenCalled();
      for (const spy of spies.values()) expect(spy).not.toHaveBeenCalled();
      void pathname;
    },
  );

  it.each(INTERNAL_BEARER_ROUTE_SPECS.map((s) => [s.pathname, s] as const))(
    "%s: bez Authorization -> 401",
    async (pathname, spec) => {
      const { mod, spies } = await importInternalRoute(spec);
      const res = await invokeInternalHandler(mod, spec, internalRequest(spec));
      expect(res.status).toBe(401);
      for (const spy of spies.values()) expect(spy).not.toHaveBeenCalled();
      void pathname;
    },
  );
});

describe("zināmi auth trūkumi (ne labo kodu)", () => {
  it.todo("P2: /api/cron/iriss-marketplace-ttl - bez CRON_SECRET atgriež 403, ne 503 (missing_cron_secret)");
  it.todo("P2: /api/cron/iriss-marketplace-ttl - bez Authorization atgriež 403, ne 401");
  it.todo("P2: /api/cron/csdd-paid-auto - bez Authorization atgriež 403, ne 401 (nav missing_authorization)");
  it.todo("P2: /api/cron/quick-eval-cleanup - bez Authorization atgriež 403, ne 401");
  it.todo("P2: /api/cron/dealer-coverage-refresh un vin-memory-* - bez Authorization atgriež 403, ne 401");
  it.todo("P2: vercel.json nesatur /api/cron/order-auto-intake un order-listing-history-retry (fona POST, nav plānotā crona)");
  it.todo("P2: vercel.json nesatur /api/cron/contradiction-dismissed-digest (manuāls/admin, nav plānotā crona)");
});