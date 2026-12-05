/**
 * Pavadzīmes pieprasījums: admin izveide -> Aivars API rinda -> claim -> result (bez CSDD tīkla).
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { WaybillRequest, WaybillRequestsDoc } from "@/lib/iriss-waybill-requests";

const mem = vi.hoisted(() => ({
  doc: null as unknown,
  after: [] as Array<() => unknown>,
  woken: [] as string[],
}));

vi.mock("next/server", async (orig) => ({
  ...(await orig<typeof import("next/server")>()),
  after: (fn: () => unknown) => {
    mem.after.push(fn);
  },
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
vi.mock("@/lib/staff-store", () => ({ appendStaffAudit: async () => undefined }));
vi.mock("@/lib/admin-push", () => ({ sendAdminPush: vi.fn(async () => ({ sent: 0, removed: 0 })) }));
vi.mock("@/lib/iriss-aivars-api-token", () => ({
  irissAivarsApiTokenConfigured: () => true,
  verifyIrissAivarsApiToken: (h: string | null) => h === "Bearer test-token-waybill123456",
}));
vi.mock("@/lib/iriss-aivars-wake", () => ({
  wakeAivars: async (id: string) => {
    mem.woken.push(id);
    return { ok: true, status: 200 };
  },
}));
vi.mock("@/lib/iriss-pavadzimes-store", () => ({ uploadIrissPavadzime: vi.fn() }));
vi.mock("@/lib/iriss-waybill-dropbox", () => ({ ensureWaybillRequestInDropbox: vi.fn() }));
vi.mock("@/lib/iriss-waybill-auto-server", () => ({
  loadWaybillPlateOccupancy: async () => ({ plates: [], withdrawnNos: new Set(), csdd: null }),
  busyWaybillPlatesNow: async () => () => false,
  waybillAutoContext: async () => ({ enabled: false, replaceEnabled: false }),
}));
vi.mock("@/lib/iriss-waybill-csdd-plates-store", () => ({
  readCsddPlatesDocSafe: async () => null,
  saveCsddPlatesReport: vi.fn(async () => ({ version: 1 as const, updatedAt: "", plates: [] })),
}));
vi.mock("@/lib/iriss-ttr-control-store", () => ({
  readTtrControlDoc: async () => null,
  noteWaybillWorkerHeartbeat: vi.fn(),
  noteWaybillPageSeen: vi.fn(),
}));
vi.mock("@/lib/iriss-pavadzimes-store", () => ({ readIrissPavadzimesCached: async () => [] }));
vi.mock("@/lib/iriss-waybill-auto", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/iriss-waybill-auto")>();
  return { ...actual, autoWaybillEnabled: () => false };
});

const AUTH = "Bearer test-token-waybill123456";
const nowMs = Date.now();
const now = new Date(nowMs);

async function flushAfter() {
  for (const fn of mem.after.splice(0)) await fn();
}

const { createWaybillRequest } = await import("@/lib/iriss-waybill-requests-store");
const { GET: listGet } = await import("@/app/api/iriss/aivars/waybill-requests/route");
const { POST: claimPost } = await import("@/app/api/iriss/aivars/waybill-requests/[id]/claim/route");
const { POST: resultPost } = await import("@/app/api/iriss/aivars/waybill-requests/[id]/result/route");

describe("pavadzīmes pieprasījuma plūsma (Aivars API, mock)", () => {
  beforeEach(() => {
    mem.doc = JSON.parse(JSON.stringify({ version: 1, updatedAt: now.toISOString(), requests: [], events: [] } satisfies WaybillRequestsDoc));
    mem.after.length = 0;
    mem.woken.length = 0;
  });

  it("izveide -> rindā -> claim -> izdota pavadzīme", async () => {
    const created = await createWaybillRequest({
      createdBy: "usr_test",
      createdByName: "Tests",
      payload: {
        plate: "B762-7",
        brandModel: "VW Passat",
        vin: "",
        orderId: "",
        routeFrom: "",
        routeTo: "",
        validFrom: now.toISOString(),
        validUntil: new Date(nowMs + 48 * 3_600_000).toISOString(),
        validDays: 2,
        validHours: 48,
        noteUntrusted: "",
        tradeAct: false,
        representative: "",
      },
    });

    const listRes = await listGet(new Request("https://www.provin.lv/api/iriss/aivars/waybill-requests", { headers: { authorization: AUTH } }));
    const listBody = (await listRes.json()) as { requests: { id: string }[] };
    expect(listRes.status).toBe(200);
    expect(listBody.requests.map((r) => r.id)).toContain(created.id);

    const claimRes = await claimPost(
      new Request(`https://www.provin.lv/api/iriss/aivars/waybill-requests/${created.id}/claim`, {
        method: "POST",
        headers: { authorization: AUTH, "content-type": "application/json" },
        body: "{}",
      }),
      { params: Promise.resolve({ id: created.id }) },
    );
    expect(claimRes.status).toBe(200);

    const resultRes = await resultPost(
      new Request(`https://www.provin.lv/api/iriss/aivars/waybill-requests/${created.id}/result`, {
        method: "POST",
        headers: { authorization: AUTH, "content-type": "application/json" },
        body: JSON.stringify({ ok: true, waybillNo: "P09999", by: "aivars" }),
      }),
      { params: Promise.resolve({ id: created.id }) },
    );
    await flushAfter();
    expect(resultRes.status).toBe(200);
    const done = (await resultRes.json()) as { status: string; waybillNo: string };
    expect(done).toMatchObject({ status: "issued", waybillNo: "P09999" });

    const doc = mem.doc as WaybillRequestsDoc;
    const row = doc.requests.find((r) => r.id === created.id) as WaybillRequest | undefined;
    expect(row?.status).toBe("issued");
    expect(row?.waybillNo).toBe("P09999");
  });
});