import "server-only";

/**
 * AI ģenerētā un nosūtītā teksta krātuve (Nils 29.12.2026, izmērāmība). Ceļš: `ai-text-pairs/<sid>/<fails>.json` -
 * katrs ieraksts savā failā (paralēli FlashMax darbi nepārraksta cits citu). Vercel Blob (privāti, ATSEVIŠĶA sakne - ne
 * pasūtījumu prefiksā, lai melnrakstu `list` / backup to nelasa) + lokālā mape
 * (`ADMIN_ORDER_DRAFT_DIR`), kā pasūtījumu melnrakstiem. Glabā pēdējos 200 pasūtījumus. Kļūda nekad neaptur
 * ģenerēšanu vai sūtīšanu.
 */
import fs from "fs/promises";
import path from "path";
import { del, get, list, put } from "@vercel/blob";
import { getOrderDraftBlobConfig, getOrderDraftStorageDir, isSafeOrderDraftSessionId } from "@/lib/admin-order-draft-store";
import {
  AI_TEXT_PAIRS_MAX_SESSIONS,
  pairFileTimestamp,
  pairRecordFileName,
  parsePairRecord,
  sessionsToPrune,
  type AiTextPairRecord,
} from "@/lib/ai-text-pairs";

export const AI_TEXT_PAIRS_ROOT = "ai-text-pairs/";
/** Vecāko sesiju tīrīšana ne katrā rakstā (ik 20. sūtīšanas ierakstam šajā instancē). */
const PRUNE_EVERY = 20;
let sentSincePrune = 0;

function fsRoot(dir: string): string {
  return path.join(dir, "ai-text-pairs");
}

export async function writeAiTextPairRecord(record: AiTextPairRecord | null): Promise<void> {
  if (!record || !isSafeOrderDraftSessionId(record.sessionId)) return;
  const body = JSON.stringify(record);
  const name = pairRecordFileName(record);
  const dir = getOrderDraftStorageDir();
  const blob = getOrderDraftBlobConfig();
  try {
    if (dir) {
      const sdir = path.join(fsRoot(dir), record.sessionId);
      await fs.mkdir(sdir, { recursive: true });
      await fs.writeFile(path.join(sdir, name), body, "utf8");
    }
    if (blob) {
      await put(`${AI_TEXT_PAIRS_ROOT}${record.sessionId}/${name}`, body, {
        access: "private",
        token: blob.token,
        addRandomSuffix: false,
        allowOverwrite: true,
        contentType: "application/json",
      });
    }
  } catch (e) {
    console.warn("[ai-text-pairs] write_failed", e instanceof Error ? e.message : e);
  }
  if (record.kind === "sent" && ++sentSincePrune >= PRUNE_EVERY) {
    sentSincePrune = 0;
    await pruneAiTextPairs().catch(() => undefined);
  }
}

/** Visu sesiju jaunākais ieraksta laiks (fs + Blob). */
export async function listAiTextPairSessions(): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  const bump = (sid: string, ts: string) => {
    if (ts && (!out.has(sid) || ts > out.get(sid)!)) out.set(sid, ts);
  };
  const dir = getOrderDraftStorageDir();
  if (dir) {
    try {
      for (const sid of await fs.readdir(fsRoot(dir))) {
        if (!isSafeOrderDraftSessionId(sid)) continue;
        for (const f of await fs.readdir(path.join(fsRoot(dir), sid)).catch(() => [] as string[])) bump(sid, pairFileTimestamp(f));
      }
    } catch {
      /* nav mapes */
    }
  }
  const blob = getOrderDraftBlobConfig();
  if (blob) {
    const root = `${AI_TEXT_PAIRS_ROOT}`;
    let cursor: string | undefined;
    try {
      for (let page = 0; page < 50; page++) {
        const res = await list({ prefix: root, token: blob.token, cursor, limit: 1000 });
        for (const b of res.blobs) {
          const [sid, file] = b.pathname.slice(root.length).split("/");
          if (sid && file) bump(sid, pairFileTimestamp(file));
        }
        if (!res.hasMore || !res.cursor) break;
        cursor = res.cursor;
      }
    } catch (e) {
      console.warn("[ai-text-pairs] list_failed", e instanceof Error ? e.message : e);
    }
  }
  return out;
}

export async function readAiTextPairRecords(sessionId: string): Promise<AiTextPairRecord[]> {
  if (!isSafeOrderDraftSessionId(sessionId)) return [];
  const byName = new Map<string, AiTextPairRecord>();
  const dir = getOrderDraftStorageDir();
  if (dir) {
    const sdir = path.join(fsRoot(dir), sessionId);
    for (const f of await fs.readdir(sdir).catch(() => [] as string[])) {
      try {
        const r = parsePairRecord(JSON.parse(await fs.readFile(path.join(sdir, f), "utf8")) as unknown);
        if (r) byName.set(f, r);
      } catch {
        /* bojāts fails */
      }
    }
  }
  const blob = getOrderDraftBlobConfig();
  if (blob) {
    const prefix = `${AI_TEXT_PAIRS_ROOT}${sessionId}/`;
    try {
      const res = await list({ prefix, token: blob.token, limit: 1000 });
      for (const b of res.blobs) {
        const name = b.pathname.slice(prefix.length);
        if (byName.has(name)) continue;
        const got = await get(b.pathname, { access: "private", token: blob.token, useCache: false });
        if (!got || got.statusCode !== 200 || !got.stream) continue;
        const r = parsePairRecord(JSON.parse(await new Response(got.stream).text()) as unknown);
        if (r) byName.set(name, r);
      }
    } catch (e) {
      console.warn("[ai-text-pairs] read_failed", e instanceof Error ? e.message : e);
    }
  }
  return [...byName.values()].sort((a, b) => a.ts.localeCompare(b.ts));
}

/** Patur pēdējos `AI_TEXT_PAIRS_MAX_SESSIONS` pasūtījumus; vecākos dzēš (fs + Blob). */
export async function pruneAiTextPairs(): Promise<number> {
  const victims = sessionsToPrune(await listAiTextPairSessions(), AI_TEXT_PAIRS_MAX_SESSIONS);
  if (victims.length === 0) return 0;
  const dir = getOrderDraftStorageDir();
  const blob = getOrderDraftBlobConfig();
  for (const sid of victims) {
    if (dir) await fs.rm(path.join(fsRoot(dir), sid), { recursive: true, force: true }).catch(() => undefined);
    if (blob) {
      try {
        const res = await list({ prefix: `${AI_TEXT_PAIRS_ROOT}${sid}/`, token: blob.token, limit: 1000 });
        if (res.blobs.length) await del(res.blobs.map((b) => b.pathname), { token: blob.token });
      } catch {
        /* nākamreiz */
      }
    }
  }
  return victims.length;
}
