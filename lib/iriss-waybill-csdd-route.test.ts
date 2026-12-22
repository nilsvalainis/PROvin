/** API: «Pārbaudīt CSDD», vienreizējā atļauja, ar roku ievadīta pavadzīme. Krātuves atmiņā, CSDD nav. */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { NextResponse } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ docs: {} as Record<string, unknown>, role: "admin" as "admin" | "staff" | "partner", audits: [] as { action: string; userId: string; meta?: object }[] }));

vi.mock("@/lib/b2b-json-doc-store", () => ({
  createJsonDocStore: (o: { blobPrefix: string; parse: (raw: unknown) => unknown; empty: () => unknown }) => ({
    read: async (key: string) => o.parse(h.docs[o.blobPrefix + key] ?? o.empty()),
    update: async (key: string, fn: (doc: unknown) => Promise<{ value: unknown; next?: unknown }>) => {
      const d = await fn(o.parse(h.docs[o.blobPrefix + key] ?? o.empty()));
      if (d.next !== undefined) h.docs[o.blobPrefix + key] = JSON.parse(JSON.stringify(d.next));
      return d.value;
    },
  }),
}));
vi.mock("@/lib/staff-store", () => ({ appendStaffAudit: async (e: (typeof h.audits)[number]) => void h.audits.push(e) }));
vi.mock("@/lib/staff-auth", () => ({
  requireIrissSectionApi: async () => ({ ok: true, actor: h.role === "admin" ? { kind: "admin", name: "Nils" } : { kind: "staff", user: { id: "u7", name: "X" } } }),
  isWaybillOnlyActor: () => h.role === "partner",
  waybillOnlyForbidden: () => NextResponse.json({ error: "forbidden" }, { status: 403 }),
}));
vi.mock("@/lib/admin-push", () => ({ sendAdminPush: async () => ({ sent: 0, removed: 0 }) }));
vi.mock("@/lib/email/send-transactional", () => ({ sendAdminAlertEmail: async () => false }));
vi.mock("@/lib/pdf-text-extract-server", () => ({ extractPdfTextOnServer: async () => "" }));
vi.mock("@/lib/iriss-aivars-api-token", () => ({ irissAivarsApiTokenConfigured: () => true, verifyIrissAivarsApiToken: (v: string | null) => v === "Bearer t" }));

const { GET: status, POST: csdd } = await import("@/app/api/admin/iriss/waybill-csdd/route");
const { POST: manual } = await import("@/app/api/admin/iriss/waybill-manual/route");
const { POST: jobPost } = await import("@/app/api/iriss/aivars/csdd-job/route");
const { POST: platesPost } = await import("@/app/api/iriss/aivars/waybill-plates/route");
const { readIrissPavadzimesCached, uploadIrissPavadzime } = await import("@/lib/iriss-pavadzimes-store");
const { composeWaybillPlateStates } = await import("@/lib/iriss-waybill-live-plates");
const { readCsddPlatesDoc } = await import("@/lib/iriss-waybill-csdd-plates-store");

const req = (body: object, token = false) => new Request("https://x.test/api", { method: "POST", body: JSON.stringify(body), headers: token ? { authorization: "Bearer t" } : {} });
const HOUR = 3_600_000;
const isoIn = (ms: number) => new Date(Date.now() + ms).toISOString();
const control = (over: object = {}) => {
  h.docs["iriss-ttr-control/control"] = { worker: { live: true, seenAt: new Date().toISOString() }, csddAlerts: [], ...over };
};
const stopped = () => control({ csddAlerts: [{ account: "IRISS", kind: "rejected", at: isoIn(-HOUR), text: "", notifiedAt: isoIn(-HOUR) }] });
const plates = (active: Record<string, { waybillNo: string; validUntil: string }[]>) =>
  platesPost(req({ plates: Object.entries(active).map(([plate, a]) => ({ plate, ok: true, checkedAt: isoIn(1000), active: a })) }, true));

let dir: string;
const cwd = process.cwd();
beforeEach(() => {
  h.docs = {};
  h.role = "admin";
  h.audits = [];
  control();
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "wbm-"));
  process.chdir(dir);
  vi.stubEnv("BLOB_READ_WRITE_TOKEN", "");
  vi.stubEnv("VERCEL", "");
});
afterEach(() => {
  process.chdir(cwd);
  vi.unstubAllEnvs();
  fs.rmSync(dir, { recursive: true, force: true });
});

describe("POST waybill-csdd", () => {
  it("check: 202 -> worker paņem vienreiz -> rezultāts un «Pēdējā CSDD pārbaude»", async () => {
    h.role = "staff";
    const res = await csdd(req({ action: "check" }));
    expect(res.status).toBe(202);
    const { job } = await res.json();
    expect(job).toMatchObject({ kind: "check", status: "queued" });
    expect(job).not.toHaveProperty("requestedBy");
    expect((await jobPost(req({ id: job.id, action: "claim" }))).status).toBe(401);
    expect((await jobPost(req({ id: job.id, action: "claim" }, true))).status).toBe(200);
    expect((await jobPost(req({ id: job.id, action: "claim" }, true))).status).toBe(409);
    await plates({ "B193-7": [], "B762-7": [] });
    await jobPost(req({ id: job.id, action: "result", ok: true }, true));
    const s = await (await status()).json();
    expect(s).toMatchObject({ job: { id: job.id, status: "done" }, csddAccount: { stopped: false } });
    expect(Date.parse(s.lastCheckedAt)).toBeGreaterThan(0);
    const cool = await csdd(req({ action: "check" }));
    expect(cool.status).toBe(429);
    expect(Number(cool.headers.get("retry-after"))).toBeGreaterThan(100);
    expect(h.audits).toEqual([]);
  });

  it("apturēts konts: check 409 ar iemeslu; partnerim nekas; nezināma darbība 400", async () => {
    stopped();
    const res = await csdd(req({ action: "check" }));
    expect(res.status).toBe(409);
    expect((await res.json()).error).toContain("CSDD noraidīja pieslēgšanos");
    expect(await (await status()).json()).toMatchObject({ csddAccount: { stopped: true, reason: "CSDD noraidīja pieslēgšanos" } });
    expect((await csdd(req({ action: "allow" }))).status).toBe(400);
    h.role = "partner";
    for (const r of [await csdd(req({ action: "check" })), await csdd(req({ action: "try_login" })), await status()]) expect(r.status).toBe(403);
  });

  it("try_login: tikai Nils, tikai apturētam ĪRISS; auditā; viens spiediens = viena atļauja", async () => {
    expect((await csdd(req({ action: "try_login" }))).status).toBe(409);
    stopped();
    h.role = "staff";
    expect((await csdd(req({ action: "try_login" }))).status).toBe(403);
    h.role = "admin";
    expect((await csdd(req({ action: "try_login", account: "DZA" }))).status).toBe(403);
    expect(h.audits).toEqual([]);
    const a = await (await csdd(req({ action: "try_login" }))).json();
    const b = await (await csdd(req({ action: "try_login" }))).json();
    expect(b.job.id).toBe(a.job.id);
    expect(h.audits).toMatchObject([{ action: "csdd_login_permit", userId: "env-admin", meta: { account: "IRISS" } }]);
    await jobPost(req({ id: a.job.id, action: "claim" }, true));
    await jobPost(req({ id: a.job.id, action: "result", ok: false, error: "noraidīts" }, true));
    // Rezultāts pats jaunu atļauju nerada.
    expect((await jobPost(req({ id: a.job.id, action: "claim" }, true))).status).toBe(409);
    const c = await (await csdd(req({ action: "try_login" }))).json();
    expect(c.job.id).not.toBe(a.job.id);
    expect(h.audits).toHaveLength(2);
  });
});

describe("POST waybill-manual", () => {
  const body = (over: object = {}) => ({ plate: "B193-7", number: "P02976", brandModel: "Volvo V60", validUntil: isoIn(24 * HOUR), ...over });

  it("pievieno ar atzīmi; numurs aizņemts; tas pats firma+numurs - 409, otras firmas - drīkst", async () => {
    h.role = "staff";
    const res = await manual(req(body()));
    expect(res.status).toBe(201);
    expect(await res.json()).toMatchObject({ waybill: { manual: true, number: "P02976" } });
    expect((await manual(req(body({ plate: "B762-7" })))).status).toBe(409);
    expect((await manual(req(body({ plate: "B192-7" })))).status).toBe(201);
    const rows = await readIrissPavadzimesCached();
    expect(rows.every((r) => r.manual)).toBe(true);
    expect(composeWaybillPlateStates(rows).map((p) => p.busy)).toEqual([true, false, true]);
    expect(h.audits.map((a) => a.action)).toEqual(["waybill_manual_added", "waybill_manual_added"]);
    h.role = "partner";
    expect((await manual(req(body({ number: "P02977" })))).status).toBe(403);
  });

  it("pārbaudes: numurs, zīme, auto, termiņš (48 h robeža)", async () => {
    for (const bad of [{ number: "2976" }, { number: "P123" }, { plate: "B999-9" }, { brandModel: "<b>" }, { brandModel: "" }, { validUntil: "x" }, { validUntil: isoIn(-1000) }, { validUntil: isoIn(48 * HOUR + 6 * 60_000) }]) {
      expect((await manual(req(body(bad)))).status, JSON.stringify(bad)).toBe(400);
    }
    expect((await manual(req(body({ validUntil: isoIn(48 * HOUR) })))).status).toBe(201);
    h.docs["iriss-waybill-requests/queue"] = {
      requests: [{ id: "wbr_a1", createdAt: isoIn(-HOUR), status: "issued", waybillNo: "P02980", vehicle: { plate: "B193-7", brandModel: "X" } }],
    };
    expect((await manual(req(body({ number: "P02980" })))).status).toBe(409);
  });

  it("nākamais CSDD nolasījums ņem virsroku: izlabo derīgumu; ja derīgas nav - numurs brīvs", async () => {
    await manual(req(body()));
    const real = isoIn(10 * HOUR);
    await plates({ "B193-7": [{ waybillNo: "P02976", validUntil: real }] });
    expect((await readIrissPavadzimesCached())[0]).toMatchObject({ validUntil: real, manual: true });
    await plates({ "B193-7": [] });
    const state = composeWaybillPlateStates(await readIrissPavadzimesCached(), await readCsddPlatesDoc());
    expect(state.find((p) => p.plate === "B193-7")?.busy).toBe(false);
  });

  it("kad pienāk PDF, tas pats ieraksts, atzīmes vairs nav", async () => {
    await manual(req(body()));
    const rec = await uploadIrissPavadzime({ fileName: "P02976_VOLVO_V60_B193-7.pdf", bytes: Buffer.from("%PDF-1.4"), plate: "B193-7" });
    const rows = await readIrissPavadzimesCached();
    expect(rows).toHaveLength(1);
    expect(rows[0].id).toBe(rec.id);
    expect(rows[0].manual).toBeUndefined();
  });
});
