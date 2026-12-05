/**
 * Admin fona darbi: report_send preflight (bez sūtīšanas), avotu ielāde tikai ar create.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const SID = "cs_test_bgjobs_0001";

const m = vi.hoisted(() => {
  const rows = new Map<string, { value: unknown; etag: string }>();
  let seq = 0;
  const sessionId = "cs_test_bgjobs_0001";
  return {
    rows,
    session: true as boolean,
    order: {
      id: sessionId,
      paymentStatus: "paid",
      customerEmail: "k@example.com",
      vin: "WAUZZZ4G7FN012345",
      notes: "",
      partnerId: null,
    } as {
      id: string;
      paymentStatus: string;
      customerEmail: string;
      vin: string;
      notes: string;
      partnerId: null;
    } | null,
    runJob: vi.fn(async () => undefined),
    store: {
      async read(k: string) {
        const r = rows.get(k);
        return r ? { value: structuredClone(r.value), etag: r.etag } : { value: { jobs: [] }, etag: null };
      },
      async write(k: string, v: unknown, etag: string | null) {
        if ((rows.get(k)?.etag ?? null) !== etag && etag !== null) throw Object.assign(new Error("precondition failed"), { name: "BlobPreconditionFailedError" });
        rows.set(k, { value: structuredClone(v), etag: `e${++seq}` });
      },
    },
  };
});

vi.mock("next/server", async (importOriginal) => {
  const actual = await importOriginal<typeof import("next/server")>();
  return { ...actual, after: (fn: () => unknown) => void fn() };
});

vi.mock("@/lib/admin-auth", () => ({ getAdminSession: async () => (m.session ? { user: "admin" } : null) }));
vi.mock("@/lib/admin-bg-jobs-store", () => ({ adminBgJobStore: m.store, isAdminBgJobsEnabled: () => true }));
vi.mock("@/lib/admin-bg-jobs-server", () => ({ runAdminBgJob: m.runJob, reconcileStaleAdminBgJobs: async (jobs: unknown[]) => jobs, bgJobHandler: () => null, BG_JOB_MAX_ATTEMPTS: 3 }));
vi.mock("@/lib/admin-orders", () => ({ getCheckoutSessionDetail: async (id: string) => (id === SID ? m.order : null) }));
vi.mock("@/lib/admin-order-draft-store", () => ({ readOrderDraft: async () => null }));
vi.mock("@/lib/b2b-partner-store", () => ({ getB2bPartnerByEmail: async () => null }));

import { GET, POST } from "@/app/api/admin/bg-jobs/route";

function post(body: unknown) {
  return POST(
    new Request("http://www.provin.lv/api/admin/bg-jobs", {
      method: "POST",
      headers: { "Content-Type": "application/json", origin: "https://www.provin.lv", host: "www.provin.lv" },
      body: JSON.stringify(body),
    }),
  );
}

beforeEach(() => {
  m.rows.clear();
  m.session = true;
  m.order = { id: SID, paymentStatus: "paid", customerEmail: "k@example.com", vin: "WAUZZZ4G7FN012345", notes: "", partnerId: null };
  m.runJob.mockClear();
});

describe("GET /api/admin/bg-jobs", () => {
  it("bez sesijas - 401", async () => {
    m.session = false;
    expect((await GET(new Request(`http://x/api/admin/bg-jobs?sessionId=${SID}`))).status).toBe(401);
  });

  it("nederīgs sessionId - 400", async () => {
    expect((await GET(new Request("http://x/api/admin/bg-jobs?sessionId=../x"))).status).toBe(400);
  });
});

describe("POST /api/admin/bg-jobs", () => {
  it("report_send preflight - bez pasūtījuma 404, fona darbs nepalaižas", async () => {
    m.order = null;
    const res = await post({
      op: "preflight",
      type: "report_send",
      sessionId: SID,
      content: { customerEmail: "k@example.com", attachmentNames: [] },
    });
    expect(res.status).toBe(404);
    expect(m.runJob).not.toHaveBeenCalled();
  });

  it("report_send preflight - ok, nesūta e-pastu un neveido darbu", async () => {
    const res = await post({
      op: "preflight",
      type: "report_send",
      sessionId: SID,
      content: { customerEmail: "k@example.com", attachmentNames: ["a.pdf"] },
    });
    expect(res.status).toBe(200);
    expect(m.runJob).not.toHaveBeenCalled();
    const doc = m.rows.get(SID)?.value as { jobs: unknown[] } | undefined;
    expect(doc?.jobs?.length ?? 0).toBe(0);
  });

  it("oneauto_ingest: GET neizsauc; create palaiž fonu, otrais create atgriež existing bez atkārtošanas", async () => {
    expect((await GET(new Request(`http://x/api/admin/bg-jobs?sessionId=${SID}`))).status).toBe(200);
    expect(m.runJob).not.toHaveBeenCalled();

    const create = await post({
      op: "create",
      type: "oneauto_ingest",
      sessionId: SID,
      input: { vin: "WAUZZZ4G7FN012345", products: ["oe_service_history"] },
    });
    expect(create.status).toBe(200);
    expect(m.runJob).toHaveBeenCalledTimes(1);

    m.runJob.mockClear();
    const dup = await post({
      op: "create",
      type: "oneauto_ingest",
      sessionId: SID,
      input: { vin: "WAUZZZ4G7FN012345", products: ["oe_service_history"] },
    });
    expect(dup.status).toBe(200);
    expect(((await dup.json()) as { existing?: boolean }).existing).toBe(true);
    expect(m.runJob).not.toHaveBeenCalled();
  });

  it("oneauto_ingest: tas pats saturs 24 h logā bez allowRepeat - 409 duplicate", async () => {
    const first = await post({
      op: "create",
      type: "oneauto_ingest",
      sessionId: SID,
      input: { vin: "WAUZZZ4G7FN012345", products: ["oe_service_history"] },
      allowRepeat: true,
    });
    expect(first.status).toBe(200);
    m.runJob.mockClear();
    // Simulē pabeigtu darbu ar to pašu contentKey.
    const doc = m.rows.get(SID)?.value as { jobs: Array<Record<string, unknown>> };
    if (doc?.jobs[0]) doc.jobs[0].status = "done";
    m.rows.set(SID, { ...m.rows.get(SID)!, value: doc });

    const dup = await post({
      op: "create",
      type: "oneauto_ingest",
      sessionId: SID,
      input: { vin: "WAUZZZ4G7FN012345", products: ["oe_service_history"] },
    });
    expect(dup.status).toBe(409);
    expect(((await dup.json()) as { error?: string }).error).toBe("duplicate");
    expect(m.runJob).not.toHaveBeenCalled();
  });
});