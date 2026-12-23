import "server-only";

import fs from "fs/promises";
import path from "path";
import { get, put } from "@vercel/blob";
import {
  getOrderDraftBlobConfig,
  getOrderDraftStorageDir,
  isSafeOrderDraftSessionId,
} from "@/lib/admin-order-draft-store";
import { readOrderDraftJsonDoc } from "@/lib/order-draft-json-doc";
import { invalidateOrderFlags } from "@/lib/admin-orders-flags-index-store";

/**
 * „Izpildīts” — viens mazs fails uz pasūtījumu (nav kopīga indeksa → nav race).
 * Ceļš: {dir|blobPrefix}/audit_complete/{sessionId}.json
 */

const SUBDIR = "audit_complete";

type FlagDoc = { complete: true; at: string };

/**
 * Faila stāvoklis: `done` = «Izpildīts»; `reopened` = fails ir ar `complete:false` (kāds to APZINĀTI atvēra no jauna:
 * admins noņēma atzīmi vai apmaksāts piepirkums); `none` = faila nav (pasūtījums nekad nav atzīmēts).
 */
export type AuditFlagState = "done" | "reopened" | "none";

function fsFlagPath(dir: string, sessionId: string): string {
  return path.join(dir, SUBDIR, `${sessionId}.json`);
}

function blobFlagPath(prefix: string, sessionId: string): string {
  return `${prefix}${SUBDIR}/${sessionId}.json`;
}

/** Faila saturs -> stāvoklis; nederīgs JSON = «none». */
function stateFromRaw(raw: unknown): AuditFlagState {
  const c = (raw as { complete?: unknown } | null)?.complete;
  return c === true ? "done" : c === false ? "reopened" : "none";
}

/** Stāvoklis = droši zināms; null = lasīšanas kļūda (piem. Blob 429/tīkls) — NAV „neizpildīts”. */
async function readFlagOnce(sessionId: string): Promise<AuditFlagState | null> {
  const dir = getOrderDraftStorageDir();
  const blob = getOrderDraftBlobConfig();

  if (blob) {
    try {
      const res = await get(blobFlagPath(blob.prefix, sessionId), {
        access: "private",
        token: blob.token,
        useCache: false,
      });
      if (res?.statusCode === 200 && res.stream) {
        const st = stateFromRaw(JSON.parse(await new Response(res.stream).text()));
        if (st !== "none") return st;
      }
      if (process.env.VERCEL === "1" || !dir) return "none";
    } catch (e) {
      const name = (e as { name?: string })?.name ?? "";
      if (!/NotFound/i.test(name)) return null;
      if (process.env.VERCEL === "1" || !dir) return "none";
    }
  }

  if (dir && process.env.VERCEL !== "1") {
    try {
      const st = stateFromRaw(JSON.parse(await fs.readFile(fsFlagPath(dir, sessionId), "utf8")));
      if (st !== "none") return st;
    } catch {
      /* missing */
    }
  }

  return "none";
}

/**
 * Agrāk jebkura Blob kļūda klusi = „neizpildīts”. Ar ~60 paralēliem GET daļa trāpīja limitos,
 * tāpēc sānjoslas „Pasūtījumi” žetons rādīja nejaušu skaitu (23, 53…) pie 1 reāla aktīvā.
 * Tagad: atkārtojumi + ierobežota paralēle.
 */
async function readFlag(sessionId: string): Promise<AuditFlagState> {
  for (let attempt = 0; attempt < 4; attempt++) {
    const v = await readFlagOnce(sessionId);
    if (v !== null) return v;
    await new Promise((r) => setTimeout(r, 150 * 2 ** attempt));
  }
  console.warn("[audit-complete] flag read failed after retries", sessionId);
  return "none";
}

async function mapLimit<T>(items: T[], limit: number, fn: (item: T) => Promise<void>): Promise<void> {
  let i = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (i < items.length) await fn(items[i++]!);
  });
  await Promise.all(workers);
}

async function writeFlag(
  sessionId: string,
  complete: boolean,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const dir = getOrderDraftStorageDir();
  const blob = getOrderDraftBlobConfig();
  if (!dir && !blob) return { ok: false, error: "store_disabled" };
  if (process.env.VERCEL === "1" && !blob) return { ok: false, error: "store_not_durable" };

  let fsOk = false;
  let blobOk = false;

  if (dir && process.env.VERCEL !== "1") {
    try {
      const fp = fsFlagPath(dir, sessionId);
      await fs.mkdir(path.dirname(fp), { recursive: true });
      if (complete) {
        const doc: FlagDoc = { complete: true, at: new Date().toISOString() };
        const tmp = `${fp}.tmp`;
        await fs.writeFile(tmp, JSON.stringify(doc), "utf8");
        await fs.rename(tmp, fp);
      } else {
        // Tāpat kā Blob: fails ar complete:false = apzināti atvērts no jauna.
        const tmp = `${fp}.tmp`;
        await fs.writeFile(tmp, JSON.stringify({ complete: false }), "utf8");
        await fs.rename(tmp, fp);
      }
      fsOk = true;
    } catch {
      fsOk = false;
    }
  }

  if (blob) {
    try {
      if (complete) {
        const doc: FlagDoc = { complete: true, at: new Date().toISOString() };
        await put(blobFlagPath(blob.prefix, sessionId), JSON.stringify(doc), {
          access: "private",
          token: blob.token,
          addRandomSuffix: false,
          allowOverwrite: true,
          contentType: "application/json",
        });
      } else {
        // Nav del — pārrakstām kā incomplete, lai get skaidri rāda false
        await put(blobFlagPath(blob.prefix, sessionId), JSON.stringify({ complete: false }), {
          access: "private",
          token: blob.token,
          addRandomSuffix: false,
          allowOverwrite: true,
          contentType: "application/json",
        });
      }
      blobOk = true;
    } catch {
      blobOk = false;
    }
  }

  if (process.env.VERCEL === "1") {
    return blobOk ? { ok: true } : { ok: false, error: "store_not_durable" };
  }
  if (!fsOk && !blobOk) return { ok: false, error: "write_failed" };
  return { ok: true };
}

export async function setAuditDeadlineComplete(
  sessionId: string,
  complete: boolean,
): Promise<
  | { ok: true; completedAt: string | null; durable: boolean }
  | { ok: false; error: string }
> {
  if (!isSafeOrderDraftSessionId(sessionId)) return { ok: false, error: "invalid_session" };

  const write = await writeFlag(sessionId, complete);
  if (!write.ok) return write;
  await invalidateOrderFlags(sessionId);

  return {
    ok: true,
    completedAt: complete ? new Date().toISOString() : null,
    durable: Boolean(getOrderDraftBlobConfig()) || process.env.VERCEL !== "1",
  };
}

/** «Izpildīts» + «atvērts no jauna» no viena faila lasījuma (nav papildu Blob GET). */
export async function getAuditDeadlineStateMap(
  sessionIds: string[],
): Promise<Map<string, { complete: boolean; reopened: boolean }>> {
  const out = new Map<string, { complete: boolean; reopened: boolean }>();
  const ids = sessionIds.filter(isSafeOrderDraftSessionId);
  await mapLimit(ids, 8, async (id) => {
    const st = await readFlag(id);
    out.set(id, { complete: st === "done", reopened: st === "reopened" });
  });
  for (const id of sessionIds) {
    if (!out.has(id)) out.set(id, { complete: false, reopened: false });
  }
  return out;
}

export async function getAuditDeadlineCompleteMap(
  sessionIds: string[],
): Promise<Map<string, boolean>> {
  const states = await getAuditDeadlineStateMap(sessionIds);
  return new Map([...states].map(([id, st]) => [id, st.complete] as const));
}

/** «Izpildīts» brīdis (ISO) vai null - atsauksmju lūgumu rindai. Kļūda = null (nerāda rindā). */
async function readCompletedAtOnce(sessionId: string): Promise<string | null> {
  const dir = getOrderDraftStorageDir();
  const blob = getOrderDraftBlobConfig();
  const pick = (raw: unknown): string | null => {
    const r = raw as { complete?: unknown; at?: unknown } | null;
    return r?.complete === true && typeof r.at === "string" ? r.at : null;
  };
  if (blob) {
    try {
      const res = await get(blobFlagPath(blob.prefix, sessionId), { access: "private", token: blob.token, useCache: false });
      if (res?.statusCode === 200 && res.stream) return pick(JSON.parse(await new Response(res.stream).text()));
    } catch {
      /* nav faila */
    }
    if (process.env.VERCEL === "1" || !dir) return null;
  }
  if (dir && process.env.VERCEL !== "1") {
    try {
      return pick(JSON.parse(await fs.readFile(fsFlagPath(dir, sessionId), "utf8")));
    } catch {
      /* nav faila */
    }
  }
  return null;
}

/** Naudas lēmumiem: `null` tikai tad, ja droši nav «Izpildīts»; lasīšanas kļūda tiek mesta. */
export async function readAuditCompletedAtStrict(sessionId: string): Promise<string | null> {
  if (!isSafeOrderDraftSessionId(sessionId)) return null;
  const r = (await readOrderDraftJsonDoc(`${SUBDIR}/${sessionId}.json`)) as { complete?: unknown; at?: unknown } | null;
  return r?.complete === true && typeof r.at === "string" ? r.at : null;
}

export async function getAuditCompletedAtMap(sessionIds: string[]): Promise<Map<string, string | null>> {
  const out = new Map<string, string | null>();
  const ids = sessionIds.filter(isSafeOrderDraftSessionId);
  await mapLimit(ids, 8, async (id) => {
    out.set(id, await readCompletedAtOnce(id));
  });
  return out;
}
