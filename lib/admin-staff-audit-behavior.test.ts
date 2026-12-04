/**
 * Galveno admin darbību audita uzvedība ar mock / FS (bez tīkla un prod).
 */
import { mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { parseCreateWaybillInput } from "@/lib/iriss-waybill-create";
import { staffAuditMetaLooksSafe } from "@/lib/staff-audit-entry-safety";

const mem = vi.hoisted(() => ({
  doc: null as unknown,
  audits: [] as Array<Record<string, unknown>>,
}));

vi.mock("@/lib/b2b-json-doc-store", () => ({
  createJsonDocStore: (opts: { parse: (raw: unknown) => unknown; empty: () => unknown }) => ({
    read: async () => opts.parse(mem.doc ?? opts.empty()),
    update: async (_key: string, fn: (doc: unknown) => Promise<{ value: unknown; next?: unknown }>) => {
      const decision = await fn(opts.parse(mem.doc ?? opts.empty()));
      if (decision.next !== undefined) mem.doc = JSON.parse(JSON.stringify(decision.next));
      return decision.value;
    },
  }),
}));

vi.mock("@/lib/staff-store", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/staff-store")>();
  return {
    ...actual,
    appendStaffAudit: async (entry: Record<string, unknown>) => {
      mem.audits.push(entry);
    },
  };
});

vi.mock("@/lib/admin-push", () => ({ sendAdminPush: vi.fn(async () => ({ sent: 0, removed: 0 })) }));
vi.mock("next/server", () => ({ after: (fn: () => unknown) => fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@vercel/blob", () => ({
  get: vi.fn(async () => {
    throw new Error("blob disabled in test");
  }),
  put: vi.fn(async () => {
    throw new Error("blob disabled in test");
  }),
}));

describe("pavadzīmju pieprasījuma staff audits", () => {
  beforeEach(() => {
    mem.doc = null;
    mem.audits = [];
  });

  it("createWaybillRequest ieraksta actor, target id un numura zīmi meta laukā", async () => {
    const parsed = parseCreateWaybillInput({ plate: "B192-7", brandModel: "VW Golf", vin: "WVWZZZ1KZAW123456" });
    if (!parsed.ok) throw new Error("parse");
    const { createWaybillRequest } = await import("@/lib/iriss-waybill-requests-store");
    await createWaybillRequest({
      createdBy: "usr_audit12345678",
      createdByName: "Testa Operators",
      payload: parsed.value,
    });
    const row = mem.audits.find((a) => a.action === "waybill_requested");
    expect(row?.userId).toBe("usr_audit12345678");
    expect(row?.target).toMatch(/^wbr_/);
    expect((row?.meta as { plate?: string })?.plate).toBeTruthy();
    expect(staffAuditMetaLooksSafe((row?.meta ?? {}) as Record<string, unknown>)).toBe(true);
  });
});

describe("IRISS pasūtījuma izmaiņu vēsture", () => {
  const dirs: string[] = [];

  afterEach(() => {
    for (const dir of dirs) rmSync(dir, { recursive: true, force: true });
    dirs.length = 0;
    vi.resetModules();
    vi.unstubAllEnvs();
  });

  it("writeIrissPasutijums ar diff pievieno change-history ierakstu ar field diff", async () => {
    const dir = mkdtempSync(path.join(os.tmpdir(), "provin-iriss-audit-"));
    dirs.push(dir);
    vi.stubEnv("ADMIN_IRISS_PASUTIJUMI_DIR", dir);
    vi.stubEnv("VERCEL", "");
    vi.stubEnv("BLOB_READ_WRITE_TOKEN", "");
    vi.stubEnv("IRISS_PASUTIJUMI_LOCAL_MIRROR_DIR", "disabled");
    vi.stubEnv("IRISS_PASUTIJUMI_LOCAL_FULL_BUNDLE", "0");
    vi.resetModules();

    const store = await import("@/lib/iriss-pasutijumi-store");
    const { listAdminChangeHistory } = await import("@/lib/admin-change-history-store");

    const created = await store.createIrissPasutijums({ brandModel: "Audi A4" });
    if (!created.ok) throw new Error("create");
    const saved = await store.writeIrissPasutijums(
      { ...created.record, brandModel: "Audi A6" },
      { historyBy: "admin-audit-test" },
    );
    expect(saved.ok).toBe(true);

    const views = await listAdminChangeHistory("iriss-order", created.id, { kind: "operator" });
    expect(views.length).toBeGreaterThan(0);
    const brandChange = views.flatMap((v) => v.fields).find((f) => f.field === "brandModel");
    expect(brandChange).toEqual({ field: "brandModel", before: "Audi A4", after: "Audi A6" });
    expect(views.at(-1)?.by).toBe("admin-audit-test");
  });
});