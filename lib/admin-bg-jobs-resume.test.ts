/**
 * 03.12 (Nils prod): «Ielādēt datus» (OneAuto) -> pārslēdz sadaļu / pārlādē lapu -> nedrīkst izskatīties atcelts.
 * Darbs turpinās serverī (`after()`), josla pēc atgriešanās rāda «notiek», otrs klikšķis nemaksā vēlreiz.
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { decideBgJobCreate, isBgJobActive, type BgJob } from "@/lib/admin-bg-jobs-core";
import { followActiveBgJobStep } from "@/lib/admin-bg-jobs-view";
import { ASV_INGEST_JOB_TYPE, ONEAUTO_INGEST_JOB_TYPE, SPECKR_INGEST_JOB_TYPE } from "@/lib/admin-bg-jobs-source-ingest";

const active = (st: string) => isBgJobActive(st as BgJob["status"]);
const j = (id: string, type: string, status: string) => ({ id, type, status });

describe("avota josla seko serverī notiekošam darbam (sadaļas maiņa / pārlāde)", () => {
  it("atgriežoties darbs vēl notiek -> «notiek»; beidzas -> viens rezultāts; tālāk vairs neseko", () => {
    const s1 = followActiveBgJobStep([j("a", ONEAUTO_INGEST_JOB_TYPE, "running")], ONEAUTO_INGEST_JOB_TYPE, null, active);
    expect(s1.running?.id).toBe("a");
    const s2 = followActiveBgJobStep([j("a", ONEAUTO_INGEST_JOB_TYPE, "done")], ONEAUTO_INGEST_JOB_TYPE, "a", active);
    expect(s2).toEqual({ running: null, finished: expect.objectContaining({ id: "a", status: "done" }) });
    const s3 = followActiveBgJobStep([j("a", ONEAUTO_INGEST_JOB_TYPE, "done")], ONEAUTO_INGEST_JOB_TYPE, null, active);
    expect(s3).toEqual({ running: null, finished: null });
  });

  it("cita avota darbs joslu neaizņem", () => {
    const s = followActiveBgJobStep([j("b", ASV_INGEST_JOB_TYPE, "queued")], ONEAUTO_INGEST_JOB_TYPE, null, active);
    expect(s.running).toBeNull();
  });

  it("otrs klikšķis, kamēr darbs notiek -> tas pats darbs (nav dubultas maksas), arī ar «ielādēt vēlreiz»", () => {
    const nowMs = Date.parse("2026-12-03T15:00:00Z");
    const job = {
      id: "a",
      type: ONEAUTO_INGEST_JOB_TYPE,
      status: "running",
      sessionId: "s",
      contentKey: "k",
      createdAt: new Date(nowMs - 5_000).toISOString(),
      updatedAt: new Date(nowMs - 1_000).toISOString(),
      attempts: 1,
      maxAttempts: 1,
    } as unknown as BgJob;
    for (const allowRepeat of [false, true]) {
      expect(decideBgJobCreate({ jobs: [job] }, { type: ONEAUTO_INGEST_JOB_TYPE, contentKey: "k", nowMs, allowRepeat }).kind).toBe("existing");
    }
  });

  it("OneAuto / ASV / Speckr joslas lieto `useActiveBgJob` un poga ir aizņemta, kamēr darbs notiek", () => {
    for (const [file, type] of [
      ["components/admin/AdminOneautoIngestBar.tsx", "ONEAUTO_INGEST_JOB_TYPE"],
      ["components/admin/AdminAsvIngestBar.tsx", "ASV_INGEST_JOB_TYPE"],
      ["components/admin/AdminSpeckrCompactBar.tsx", "SPECKR_INGEST_JOB_TYPE"],
    ] as const) {
      const src = readFileSync(file, "utf8");
      expect(src).toContain(`useActiveBgJob(sessionId, ${type}`);
      expect(src).toContain("const busy = ownBusy || resumedJob != null;");
    }
    expect(SPECKR_INGEST_JOB_TYPE).toBeTruthy();
  });

  it("serveris darbu izpilda pēc atbildes (`after`), paziņojums stūrī ir admin izkārtojumā (arī telefonā)", () => {
    expect(readFileSync("app/api/admin/bg-jobs/route.ts", "utf8")).toMatch(/after\(\(\) => runAdminBgJob/);
    expect(readFileSync("app/admin/layout.tsx", "utf8")).toContain("<AdminBgJobsBanner />");
    const banner = readFileSync("components/admin/AdminBgJobsBanner.tsx", "utf8");
    expect(banner).toContain("mountedAt.current");
  });
});
