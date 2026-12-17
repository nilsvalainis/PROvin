import "server-only";

import fs from "node:fs/promises";
import path from "node:path";
import { get, put } from "@vercel/blob";
import { getOrderDraftBlobConfig, getOrderDraftStorageDir } from "@/lib/admin-order-draft-store";
import { adminGenerateRawTextWithWebSearch } from "@/lib/admin-ai-dispatch";
import {
  lookupTimingDrive,
  normalizeEngineCode,
  type TimingDriveFact,
  type TimingDriveKind,
} from "@/lib/unit-facts/timing-drive";
import {
  timingFactFromVerification,
  verifyTimingDriveWithTwoModels,
  type TimingDriveVerification,
  type VerifyGenerate,
} from "@/lib/tech-risk-verify";

/**
 * Sadales piedziņas kešs (Nils 17.12, B): kodiem, kuru nav tabulā, divu modeļu verifikācijas rezultāts ar
 * avotiem. Statuss «neapstiprināts» (unconfirmed / mismatch), līdz operators apstiprina vai noraida.
 * Privāts Blob / lokāli disks `timing_drive_cache/v1.json` (viens fails - ieraksti reti).
 * Apstiprināts ieraksts strādā kā tabula (verified). Noraidīts - kā mismatch (tekstā ķēdi/siksnu nesauc).
 */

const REL = "timing_drive_cache/v1.json";

export type TimingDriveCacheEntry = TimingDriveVerification & {
  decision?: { action: "approved" | "rejected"; drive?: TimingDriveKind; count?: number; at: string; by?: string };
};

export type TimingDriveCacheDoc = { v: 1; entries: Record<string, TimingDriveCacheEntry> };

function pfx(prefix: string): string {
  return prefix.endsWith("/") ? prefix : `${prefix}/`;
}

function localDir(): string | null {
  const dir = getOrderDraftStorageDir();
  return dir && process.env.VERCEL !== "1" ? dir : null;
}

export async function readTimingDriveCache(): Promise<TimingDriveCacheDoc> {
  const empty: TimingDriveCacheDoc = { v: 1, entries: {} };
  let raw: string | null = null;
  const blob = getOrderDraftBlobConfig();
  if (blob) {
    try {
      const res = await get(`${pfx(blob.prefix)}${REL}`, { access: "private", token: blob.token, useCache: false });
      if (res?.statusCode === 200 && res.stream) raw = await new Response(res.stream).text();
    } catch {
      /* fall through */
    }
  }
  const dir = localDir();
  if (raw == null && dir) {
    raw = await fs.readFile(path.join(dir, REL), "utf8").catch(() => null);
  }
  if (!raw) return empty;
  try {
    const o = JSON.parse(raw) as TimingDriveCacheDoc;
    return o && typeof o === "object" && o.entries && typeof o.entries === "object" ? { v: 1, entries: o.entries } : empty;
  } catch {
    return empty;
  }
}

async function writeTimingDriveCache(doc: TimingDriveCacheDoc): Promise<boolean> {
  const body = JSON.stringify(doc);
  const blob = getOrderDraftBlobConfig();
  const dir = localDir();
  let ok = false;
  if (blob) {
    try {
      await put(`${pfx(blob.prefix)}${REL}`, body, {
        access: "private",
        token: blob.token,
        addRandomSuffix: false,
        allowOverwrite: true,
        contentType: "application/json",
      });
      ok = true;
    } catch {
      ok = false;
    }
  }
  if (dir) {
    try {
      const dest = path.join(dir, REL);
      await fs.mkdir(path.dirname(dest), { recursive: true });
      await fs.writeFile(`${dest}.tmp`, body);
      await fs.rename(`${dest}.tmp`, dest);
      ok = ok || process.env.VERCEL !== "1";
    } catch {
      /* ignore */
    }
  }
  return ok;
}

/** Keša ieraksts -> fakts (operatora lēmums ir svarīgāks par modeļiem). */
export function timingFactFromCacheEntry(entry: TimingDriveCacheEntry): TimingDriveFact {
  const base = timingFactFromVerification(entry);
  const d = entry.decision;
  if (d?.action === "approved") {
    const drive = d.drive ?? entry.drive;
    return drive
      ? { ...base, drive, ...(d.count ? { count: d.count } : {}), status: "verified" }
      : { ...base, drive: null, status: "mismatch" };
  }
  if (d?.action === "rejected") return { ...base, drive: null, status: "mismatch" };
  return base;
}

/** Operatora lēmums: apstiprināt (var labot tipu/skaitu), noraidīt vai dzēst ierakstu. */
export async function decideTimingDriveCacheEntry(input: {
  code: string;
  action: "approve" | "reject" | "delete";
  drive?: TimingDriveKind;
  count?: number;
  by?: string;
}): Promise<{ ok: boolean; entry?: TimingDriveCacheEntry | null }> {
  const code = normalizeEngineCode(input.code);
  if (!code) return { ok: false };
  const doc = await readTimingDriveCache();
  const cur = doc.entries[code];
  if (input.action === "delete") {
    if (!cur) return { ok: true, entry: null };
    delete doc.entries[code];
    return { ok: await writeTimingDriveCache(doc), entry: null };
  }
  const now = new Date().toISOString();
  const base: TimingDriveCacheEntry = cur ?? { code, status: "mismatch", drive: null, answers: [], checkedAt: now };
  const entry: TimingDriveCacheEntry = {
    ...base,
    decision: {
      action: input.action === "approve" ? "approved" : "rejected",
      ...(input.drive ? { drive: input.drive } : {}),
      ...(input.count ? { count: input.count } : {}),
      at: now,
      ...(input.by ? { by: input.by } : {}),
    },
  };
  doc.entries[code] = entry;
  return { ok: await writeTimingDriveCache(doc), entry };
}

/** Divi neatkarīgi modeļi ar meklēšanu: Gemini Flash (grounding) + Claude Sonnet (web search). */
function defaultVerifiers(): { first: { model: string; generate: VerifyGenerate }; second: { model: string; generate: VerifyGenerate } } {
  return {
    first: {
      model: "gemini-flash",
      generate: (o) =>
        adminGenerateRawTextWithWebSearch({ ...o, modelTier: "gemini-flash", skipLatvianPolish: true }),
    },
    second: {
      model: "claude-sonnet",
      generate: (o) =>
        adminGenerateRawTextWithWebSearch({ ...o, modelTier: "flash", temperature: 0.1, maxSearches: 3, skipLatvianPolish: true }),
    },
  };
}

/**
 * Sadales piedziņa pasūtījumam: tabula -> kešs -> (ja nav) divu modeļu verifikācija + ieraksts kešā.
 * Kods nav zināms -> null (teksts ķēdi/siksnu nenosauc). Kļūda kešā nedrīkst apturēt ģenerēšanu.
 */
export async function resolveTimingDriveForOrder(input: {
  engineCode: string | null | undefined;
  vehicleLabel?: string;
  verifiers?: ReturnType<typeof defaultVerifiers>;
}): Promise<TimingDriveFact | null> {
  const code = normalizeEngineCode(input.engineCode);
  if (code.length < 3) return null;
  const table = lookupTimingDrive(code);
  if (table) return table;
  const doc = await readTimingDriveCache().catch(() => ({ v: 1 as const, entries: {} as Record<string, TimingDriveCacheEntry> }));
  const cached = doc.entries[code];
  if (cached) return timingFactFromCacheEntry(cached);
  const verification = await verifyTimingDriveWithTwoModels({
    code,
    vehicleLabel: input.vehicleLabel,
    ...(input.verifiers ?? defaultVerifiers()),
  });
  try {
    const fresh = await readTimingDriveCache();
    if (!fresh.entries[code]) {
      fresh.entries[code] = verification;
      await writeTimingDriveCache(fresh);
    }
  } catch (e) {
    console.warn("[timing-drive] cache_write_failed", e instanceof Error ? e.message : e);
  }
  return timingFactFromVerification(verification);
}
