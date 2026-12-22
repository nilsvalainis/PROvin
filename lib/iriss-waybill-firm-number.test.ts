/** P007xx ir gan DZA tagadējās, gan ĪRISS 2024. gada pavadzīmes: atslēga vienmēr ir firma + numurs. */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/pdf-text-extract-server", () => ({ extractPdfTextOnServer: async () => "" }));

import { clearTombstonesForNumber, isWaybillTombstoned } from "@/lib/iriss-pavadzimes-delete";
import { appendCsddOnlyRows } from "@/lib/iriss-pavadzimes-list";
import { readIrissPavadzimesCached, uploadIrissPavadzime } from "@/lib/iriss-pavadzimes-store";
import type { IrissPavadzimeListRow } from "@/lib/iriss-pavadzimes-types";
import { knownWaybillNumbers, mergeCsddActiveRows, type CsddPlatesDoc } from "@/lib/iriss-waybill-csdd-plates";
import { composeWaybillPlateStates } from "@/lib/iriss-waybill-live-plates";
import { waybillKey, withdrawnWaybillNos } from "@/lib/iriss-waybill-plates";
import type { WaybillRequest } from "@/lib/iriss-waybill-requests";
import { pendingStopForWaybill } from "@/lib/iriss-waybill-stop";
import { collectActiveWaybills } from "@/scripts/iriss-ttr/csdd-waybills-core.mjs";
import { createLedger } from "@/scripts/iriss-ttr/waybill-scripts-core.mjs";

const NO = "P00768";
const now = new Date("2026-12-18T12:00:00.000Z");
const until = "2026-12-19T10:00:00.000Z";
/** ĪRISS 2024. gada pavadzīme ar to pašu numuru, sen Arhīvā. */
const oldIriss = { number: NO, plate: "B193-7", issuedAt: "2024-03-01T08:00:00.000Z", validUntil: "2024-03-03T08:00:00.000Z", archived: true };
const csdd: CsddPlatesDoc = {
  version: 1,
  updatedAt: now.toISOString(),
  plates: [{ plate: "B192-7", ok: true, checkedAt: now.toISOString(), error: "", active: [{ waybillNo: NO, validUntil: until, brandModel: "SEAT ATECA" }] }],
};
const row = (r: object) => r as IrissPavadzimeListRow;

let dir: string;
const cwd = process.cwd();
beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "wb-firm-"));
});
afterEach(() => {
  process.chdir(cwd);
  vi.unstubAllEnvs();
  fs.rmSync(dir, { recursive: true, force: true });
});

describe("numura stāvoklis un saraksts", () => {
  it("vecā ĪRISS pavadzīme Arhīvā neatbrīvo un neaizstāj derīgo DZA ar to pašu numuru", () => {
    expect(waybillKey("B192-7", NO)).not.toBe(waybillKey("B193-7", NO));
    const plates = composeWaybillPlateStates([oldIriss], csdd, [], now);
    expect(plates.find((p) => p.plate === "B192-7")).toMatchObject({ busy: true, current: { number: NO } });
    expect(plates.find((p) => p.plate === "B193-7")?.busy).toBe(false);
    const dzaRow = expect.objectContaining({ number: NO, plate: "B192-7", brandModel: "SEAT ATECA" });
    expect(appendCsddOnlyRows([row(oldIriss)], csdd, withdrawnWaybillNos([oldIriss], csdd), now)).toContainEqual(dzaRow);
    expect(mergeCsddActiveRows([row(oldIriss)], csdd, now)).toContainEqual(dzaRow);
  });

  it("worker saņem tikai savas firmas zināmos numurus, un kartīti ar citas firmas numurzīmi neņem", async () => {
    expect(knownWaybillNumbers([oldIriss], csdd, ["B192-7"])).toEqual([NO]);
    expect(knownWaybillNumbers([], csdd, ["B193-7", "B762-7"])).toEqual([]);
    const card = { waybillNo: NO, status: "Derīgs", active: true, plate: "B142-4", validUntil: until, vin: "", brandModel: "X" };
    const res = await collectActiveWaybills({ plates: ["B192-7"], known: [NO], lookup: async (no) => (no === NO ? card : null), nowMs: now.getTime() });
    expect(res.plates["B192-7"]).toEqual([]);
  });
});

describe("pārtraukšana", () => {
  it("otras firmas «Pārtraukt» ar to pašu numuru nav tas pats darbs", () => {
    const stop = { id: "wbr_1", status: "queued", kind: "stop", stopWaybillNo: NO, vehicle: { plate: "B192-7" }, createdAt: now.toISOString(), updatedAt: now.toISOString(), validUntil: until } as WaybillRequest;
    expect(pendingStopForWaybill([stop], NO, "B192-7", now.getTime())?.id).toBe("wbr_1");
    expect(pendingStopForWaybill([stop], NO, "B193-7", now.getTime())).toBeNull();
  });

  it("citas numurzīmes pārtrauktā neatver dublikātu sargu", () => {
    const l = createLedger(path.join(dir, "l"));
    l.beginSave("a", { plate: "B193-7" });
    l.markSaved("a", { waybillNo: NO });
    l.writeStop("b", { waybillNo: NO, plate: "B192-7", done: true });
    expect(l.recentSameplate("c", "B193-7")).toMatchObject({ waybillNo: NO });
    l.writeStop("d", { waybillNo: NO, plate: "B193-7", done: true });
    expect(l.recentSameplate("c", "B193-7")).toBeNull();
  });
});

describe("saraksta indekss", () => {
  it("abu firmu PDF ar vienu numuru ir divi ieraksti; atkārtots tās pašas firmas PDF - viens", async () => {
    vi.stubEnv("BLOB_READ_WRITE_TOKEN", "");
    vi.stubEnv("VERCEL", "");
    process.chdir(dir);
    const up = (plate: string, brandModel: string) =>
      uploadIrissPavadzime({ fileName: `${NO}_X_${plate}.pdf`, bytes: Buffer.from("%PDF-1.4"), plate, brandModel });
    const iriss = await up("B193-7", "AUDI A6");
    const dza = await up("B192-7", "SEAT ATECA");
    expect([iriss.id, dza.id]).toEqual(["p00768", "p00768-dza"]);
    expect((await up("B192-7", "SEAT ATECA")).id).toBe(dza.id);
    expect((await readIrissPavadzimesCached()).map((x) => `${x.plate} ${x.brandModel}`).sort()).toEqual(["B192-7 SEAT ATECA", "B193-7 AUDI A6"]);
  });

  it("izdzēsta ĪRISS pavadzīme neslēpj DZA ar to pašu numuru; vecā atzīme bez numurzīmes strādā kā līdz šim", () => {
    const t = { id: "x", number: NO, plate: "B193-7", dropboxId: "", deletedAt: "", by: "" };
    expect(isWaybillTombstoned([t], { number: NO, plate: "B192-7" })).toBe(false);
    expect(isWaybillTombstoned([t], { number: NO, plate: "B193-7" })).toBe(true);
    expect(isWaybillTombstoned([{ ...t, plate: undefined }], { number: NO, plate: "B192-7" })).toBe(true);
    expect(clearTombstonesForNumber([t], NO, "B192-7")).toEqual([t]);
  });
});
