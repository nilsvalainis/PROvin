import { beforeEach, describe, expect, it, vi } from "vitest";
import type { BgJobDoc } from "@/lib/admin-bg-jobs-core";

const SID = "manual_order_1700000000000_testaa";
const HTML = `admin-report-pdf/${SID}/1700000000000-atskaite.html`;

const m = vi.hoisted(() => {
  const rows = new Map<string, { value: unknown; etag: string }>();
  let seq = 0;
  return {
    rows,
    store: {
      async read(k: string) {
        const r = rows.get(k);
        return r ? { value: structuredClone(r.value), etag: r.etag } : { value: null, etag: null };
      },
      async write(k: string, v: unknown, etag: string | null) {
        if ((rows.get(k)?.etag ?? null) !== etag) throw Object.assign(new Error("precondition failed"), { name: "BlobPreconditionFailedError" });
        rows.set(k, { value: structuredClone(v), etag: `e${++seq}` });
      },
    },
    render: vi.fn(),
    notify: vi.fn(),
    get: vi.fn(async () => ({ statusCode: 200, stream: new Response("<html></html>").body })),
    put: vi.fn(async () => ({})),
    del: vi.fn(async () => undefined),
    sends: vi.fn(async () => [] as { sentAt: string }[]),
  };
});

vi.mock("@/lib/admin-bg-jobs-store", () => ({ adminBgJobStore: m.store, isAdminBgJobsEnabled: () => true }));
vi.mock("@/lib/report-pdf-server", () => ({ renderReportHtmlToPdf: m.render }));
vi.mock("@/lib/notify-report-ready-handler", () => ({ handleNotifyReportReady: m.notify }));
vi.mock("@vercel/blob", () => ({ get: m.get, put: m.put, del: m.del }));
vi.mock("@/lib/client-report-sends", () => ({ readClientReportSends: m.sends }));
vi.mock("@/lib/email/notify-blob-attachments-fetch", () => ({ deleteNotifyBlobUrls: async () => undefined }));

import { createBgJobInStore, type BgJobDocStore } from "@/lib/admin-bg-jobs-core";
import { reconcileStaleAdminBgJobs, runAdminBgJob } from "@/lib/admin-bg-jobs-server";

async function newJob() {
  const r = await createBgJobInStore(m.store as unknown as BgJobDocStore, SID, {
    id: "jtest0001",
    type: "report_send",
    label: "Mercedes · WDC",
    input: { htmlPathname: HTML, filename: "PROVIN_AUDITS_WDC.pdf", notify: { customSubject: "S", customText: "T", markComplete: true } },
    contentKey: "k",
    maxAttempts: 3,
    allowRepeat: false,
    nowMs: Date.now(),
  });
  return r.job;
}

function doc(): BgJobDoc {
  return m.rows.get(SID)!.value as BgJobDoc;
}

beforeEach(() => {
  m.rows.clear();
  vi.clearAllMocks();
  vi.useFakeTimers({ toFake: ["setTimeout"] });
  m.notify.mockImplementation(async () => Response.json({ ok: true, sentTo: "k@example.com", serverSend: { version: 2, completedAt: "x" } }));
});

async function run() {
  const p = runAdminBgJob(SID, "jtest0001");
  await vi.runAllTimersAsync();
  await p;
}

describe("report_send fona darbs", () => {
  it("PDF kļūda «browser has been closed» tiek atkārtota; e-pasts aiziet vienreiz ar servera PDF", async () => {
    await newJob();
    m.render
      .mockRejectedValueOnce(new Error("page.setContent: Target page, context or browser has been closed"))
      .mockResolvedValueOnce({ pdf: new Uint8Array([1, 2, 3]), ms: 10, fontsReady: true });
    await run();
    expect(m.render).toHaveBeenCalledTimes(2);
    expect(m.notify).toHaveBeenCalledTimes(1);
    const body = JSON.parse(await (m.notify.mock.calls[0]![0] as Request).text()) as Record<string, unknown>;
    expect(body.sessionId).toBe(SID);
    expect(String(body.serverPdfPathname)).toMatch(new RegExp(`^admin-report-pdf/${SID}/\\d+-PROVIN_AUDITS_WDC\\.pdf$`));
    expect(body.markComplete).toBe(true);
    // HTML izdzēsts tikai pēc veiksmīga PDF.
    expect(m.del).toHaveBeenCalledWith(HTML);
    const job = doc().jobs[0]!;
    expect(job.status).toBe("done");
    expect(job.result).toMatchObject({ sentTo: "k@example.com", version: 2 });
  });

  it("sūtīšanas kļūda - darbs «error», e-pasts netiek atkārtots automātiski", async () => {
    await newJob();
    m.render.mockResolvedValue({ pdf: new Uint8Array([1]), ms: 1, fontsReady: true });
    m.notify.mockImplementation(async () => Response.json({ error: "send_failed", message: "SMTP nepieejams" }, { status: 500 }));
    await run();
    expect(m.notify).toHaveBeenCalledTimes(1);
    expect(doc().jobs[0]).toMatchObject({ status: "error", error: "SMTP nepieejams" });
  });

  it("pārtraukts sūtīšanas laikā: ja žurnālā ir sūtījums - done, citādi «neskaidrs»", async () => {
    const job = await newJob();
    const old = new Date(Date.now() - 400_000).toISOString();
    const stuck = { ...job, status: "committing" as const, updatedAt: old, commitStartedAt: old };
    m.rows.set(SID, { value: { jobs: [stuck] }, etag: "e-old" });
    m.sends.mockResolvedValueOnce([{ sentAt: new Date().toISOString() }]);
    expect((await reconcileStaleAdminBgJobs([stuck]))[0]?.status).toBe("done");

    m.rows.set(SID, { value: { jobs: [stuck] }, etag: "e-old2" });
    m.sends.mockResolvedValueOnce([]);
    const r = (await reconcileStaleAdminBgJobs([stuck]))[0];
    expect(r).toMatchObject({ status: "error", uncertain: true });
  });
});
