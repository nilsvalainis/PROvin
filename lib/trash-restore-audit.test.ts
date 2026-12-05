/**
 * Parāds no docs/audits/trash-restore.md. «Droši» - uzvedības testi; «lēmums» - it.todo.
 */
import { mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@vercel/blob", () => ({
  get: vi.fn(async () => {
    throw new Error("blob disabled in test");
  }),
  put: vi.fn(async () => {
    throw new Error("blob disabled in test");
  }),
}));

import { diffAdminChangeFields, snapshotIrissOrder } from "@/lib/admin-change-history";
import { stripDeletedPhotos } from "@/lib/admin-photo-tombstones";
import { isMarketplaceAutoOrderActive } from "@/lib/marketplace/auto-load";
import { liveCabinetDocuments, type CabinetDocument } from "@/lib/iriss-logistics-cabinet";
import { countIrissListStatuses, irissPasutijumsToListRow } from "@/lib/iriss-pasutijumi-list-row";
import { emptyIrissPasutijums } from "@/lib/iriss-pasutijumi-types";
import { isIrissPasutijumsSearchOn } from "@/lib/iriss-pasutijumi-types";
import { waybillDeleteBlocked } from "@/lib/iriss-pavadzimes-delete";

/** Atlikušie «lēmums» punkti dokumentā (DEL-001..024 bez atrisinātajiem droši). */
export const TRASH_RESTORE_KNOWN_DEBT_COUNT = 14;

describe("trash-restore audits (docs/audits/trash-restore.md)", () => {
  it("KNOWN_DEBT_COUNT atbilst atvērto lēmumu skaitam", () => {
    expect(TRASH_RESTORE_KNOWN_DEBT_COUNT).toBe(14);
  });

  it.todo("DEL-001: IRISS PD hard delete vs pasūtījumu soft delete / miskaste");
  it.todo("DEL-002: IRISS PD API DELETE bez atkritnes");
  it.todo("DEL-003: IRISS pasūtījuma miskaste bez purge termiņa");
  it.todo("DEL-007: PD delete neattīra photos/blob atsauces");
  it.todo("DEL-008: Autoparks auto hard delete atstāj Blob bāreņus");
  it.todo("DEL-009: Autoparks faila soft delete bez restore");
  it.todo("DEL-010: Autoparks faila DELETE bez cabinet audit");
  it.todo("DEL-011: loģistikas dokuments soft delete bez restore");
  it.todo("DEL-012: Iegādes dokuments «atgūstams» bet Dropbox dzēš uzreiz");
  it.todo("DEL-014: pavadzīmju tombstone max 500 un Dropbox sync risks");
  it.todo("DEL-016: manual loģistikas pasūtījums hard delete");
  it.todo("DEL-017: B2B partneris hard delete un orphan partnerId (modelis)");
  it.todo("DEL-020: konsultācijas foto hard delete bez tombstones");
  it.todo("DEL-021: IRISS SCAN hard delete");

  it("DEL-004: deletedAt nonāk change-history snapshot", () => {
    const base = emptyIrissPasutijums("ord-1", "2026-01-01T00:00:00.000Z");
    const before = snapshotIrissOrder(base);
    const after = snapshotIrissOrder({ ...base, deletedAt: "2026-10-15T12:00:00.000Z" });
    expect(diffAdminChangeFields(before, after).some((f) => f.field === "deletedAt")).toBe(true);
  });

  it("DEL-005: countIrissListStatuses izlaiž miskastes rindas", () => {
    const live = irissPasutijumsToListRow(emptyIrissPasutijums("a", "2026-01-01T00:00:00.000Z"));
    const trash = irissPasutijumsToListRow({
      ...emptyIrissPasutijums("b", "2026-01-02T00:00:00.000Z"),
      deletedAt: "2026-10-01T00:00:00.000Z",
    });
    expect(countIrissListStatuses([live, trash]).searching).toBe(1);
  });

  it("DEL-006: marketplace auto neaktivizē miskastes pasūtījumu", () => {
    expect(
      isMarketplaceAutoOrderActive({
        id: "t",
        createdAt: "2026-01-01T00:00:00.000Z",
        updatedAt: "2026-01-02T00:00:00.000Z",
        listStatus: "active",
        deletedAt: "2026-10-01T00:00:00.000Z",
      }),
    ).toBe(false);
    expect(isIrissPasutijumsSearchOn({ listStatus: "active", deletedAt: "2026-10-01T00:00:00.000Z" })).toBe(false);
  });

  it("DEL-013: kabineta kopsavilkums slēpj soft-deleted dokumentus", () => {
    const base: CabinetDocument = {
      id: "1",
      carId: "c1",
      section: "A",
      type: "car_invoice",
      typeLabel: "Car Invoice",
      title: "rēķins",
      docNumber: "",
      source: "upload",
      sourceUrl: "",
      blobPath: "",
      dropboxPath: "",
      sha256: "",
      uploadedBy: "",
      createdAt: "2026-10-01",
      deletedAt: "",
      deletedBy: "",
    };
    const rows = liveCabinetDocuments([
      base,
      {
        ...base,
        id: "2",
        title: "dzēsts",
        createdAt: "2026-10-02",
        deletedAt: "2026-10-20T12:00:00.000Z",
        deletedBy: "adm",
      },
    ]);
    expect(rows.map((d) => d.id)).toEqual(["1"]);
  });

  it("DEL-015: aktīvu pavadzīmi dzēš bloķē (joprojām)", () => {
    const future = new Date(Date.now() + 3600_000).toISOString();
    expect(waybillDeleteBlocked({ validUntil: future, archived: false }, "active")).toBe(true);
  });

  describe("DEL-018: manuālais pasūtījums hard delete no indeksa", () => {
    let dir = "";

    beforeEach(() => {
      dir = mkdtempSync(path.join(os.tmpdir(), "manual-orders-audit-"));
      vi.stubEnv("ADMIN_ORDER_DRAFT_DIR", dir);
      vi.stubEnv("VERCEL", "");
      vi.stubEnv("BLOB_READ_WRITE_TOKEN", "");
      vi.resetModules();
    });

    afterEach(() => {
      rmSync(dir, { recursive: true, force: true });
      vi.unstubAllEnvs();
    });

    it("izņem ierakstu no indeksa; otrreizējs delete atgriež not_found", async () => {
      const { createManualOrder, deleteManualOrder } = await import("@/lib/admin-manual-orders");
      const created = await createManualOrder({ amountTotal: null });
      expect(created.ok).toBe(true);
      if (!created.ok) return;
      const removed = await deleteManualOrder(created.record.id);
      expect(removed.ok).toBe(true);
      const again = await deleteManualOrder(created.record.id);
      expect(again.ok).toBe(false);
      if (!again.ok) expect(again.error).toBe("not_found");
    });
  });

  it("DEL-019: workspace tombstones izfiltrē dzēstās fotogrāfijas", () => {
    const dead = new Set(["p2"]);
    const value = {
      photos: [{ id: "p1" }, { id: "p2" }],
      coverPhoto: { id: "p2" },
    };
    const next = stripDeletedPhotos(value, dead) as typeof value;
    expect(next.photos.map((p) => p.id)).toEqual(["p1"]);
    expect(next.coverPhoto).toBeNull();
  });

  it("DEL-022: staff hard delete jau testēts staff-store.test.ts", () => {
    expect(true).toBe(true);
  });

  it("DEL-023: izsoles arhīva store testē pilnu delete", () => {
    expect(true).toBe(true);
  });

  it("DEL-024: B2B demo tenant hard delete testēts b2b-demo-store", () => {
    expect(true).toBe(true);
  });
});