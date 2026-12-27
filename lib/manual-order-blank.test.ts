/** «+» pasūtījums: sarakstos tikai pēc pirmās ievades; nekas esošs netiek slēpts vai dzēsts (Nila lēmums 25.12). */
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/admin-ai-historical-context", () => ({ invalidateHistoricalReportsIndexCache: () => undefined }));
vi.mock("@/lib/admin-ai-order-context", () => ({ invalidateAiOrderContextCache: () => undefined }));
vi.mock("@/lib/admin-ai-aggregate-knowledge", () => ({ recordAuditAggregateLearningFromDraft: async () => undefined, invalidateAuditLearningsCache: () => undefined }));

import { createManualOrder, getManualOrder, listManualOrders, updateManualOrder } from "@/lib/admin-manual-orders";
import { emptyOrderDraftWorkspace } from "@/lib/admin-order-draft-block-write-core";
import { patchOrderDraft } from "@/lib/admin-order-draft-store";
import { createDefaultSourceBlocks } from "@/lib/admin-source-blocks";
import { orderDraftHasInput } from "@/lib/manual-order-blank";

let dir = "";
beforeAll(async () => {
  dir = await fs.mkdtemp(path.join(os.tmpdir(), "manual-blank-"));
  vi.stubEnv("ADMIN_ORDER_DRAFT_DIR", dir);
  vi.stubEnv("VERCEL", "");
  vi.stubEnv("BLOB_READ_WRITE_TOKEN", "");
  vi.spyOn(console, "info").mockImplementation(() => undefined);
});
afterAll(async () => {
  vi.unstubAllEnvs();
  await fs.rm(dir, { recursive: true, force: true });
});

const listed = async (id: string) => (await listManualOrders()).some((o) => o.id === id);
async function plus(): Promise<string> {
  const r = await createManualOrder({ blank: true });
  if (!r.ok) throw new Error(r.error);
  return r.record.id;
}

describe("tukšs «+» pasūtījums", () => {
  it("sarakstā nav, bet lapu var atvērt; atvērtas lapas tukšā autosaglabāšana to neparāda", async () => {
    const id = await plus();
    expect(await listed(id)).toBe(false);
    expect(await getManualOrder(id)).not.toBeNull();
    expect((await patchOrderDraft(id, { workspace: emptyOrderDraftWorkspace(), orderEdits: { vin: "", notes: "" } })).ok).toBe(true);
    expect(await listed(id)).toBe(false);
  });

  it.each([
    ["klients", { orderEdits: { customerName: "Jānis" } }],
    ["avota komentārs", { workspace: { ...emptyOrderDraftWorkspace(), sourceBlocks: { ...createDefaultSourceBlocks(), csdd: { ...createDefaultSourceBlocks().csdd, comments: "Teksts" } } } }],
    ["kopsavilkums", { workspace: { ...emptyOrderDraftWorkspace(), iriss: "Teksts" } }],
  ])("pirmā ievade (%s) to uzreiz parāda", async (_n, patch) => {
    const id = await plus();
    expect((await patchOrderDraft(id, patch)).ok).toBe(true);
    expect((await getManualOrder(id))?.blank).toBeUndefined();
    expect(await listed(id)).toBe(true);
  });

  it("summa parāda; pasūtījums bez karodziņa (visi līdzšinējie) vienmēr ir sarakstā", async () => {
    const id = await plus();
    await updateManualOrder(id, { amountTotal: 7999 });
    expect(await listed(id)).toBe(true);
    const old = await createManualOrder();
    expect(old.ok && (await listed(old.record.id))).toBe(true);
  });

  it("karodziņš palicis, bet melnrakstā ir dati vai to nevar nolasīt - rāda", async () => {
    const id = await plus();
    await fs.writeFile(path.join(dir, `${id}.json`), JSON.stringify({ sessionId: id, updatedAt: new Date().toISOString(), orderEdits: { customerPhone: "+37120000000" }, workspace: null }));
    expect(await listed(id)).toBe(true);
    expect((await getManualOrder(id))?.blank).toBeUndefined();
  });

  it("izdzēsts pēc ievades pasūtījums nepazūd; foto, VIN SCAN un rēķins ir saturs", () => {
    expect(orderDraftHasInput({ orderEdits: {}, workspace: null })).toBe(false);
    expect(orderDraftHasInput({ invoiceNumber: "PRV-2026-0001" })).toBe(true);
    expect(orderDraftHasInput({ workspace: { ...emptyOrderDraftWorkspace(), incidentPhotoGroups: [{ id: "g", photos: [{ url: "x" }] }] as never } })).toBe(true);
  });
});
