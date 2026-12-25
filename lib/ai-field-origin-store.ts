import "server-only";

/**
 * AI ierakstu nospiedumi pa laukiem (manuālo lauku aizsardzība, lib/ai-field-origin.ts).
 * Viens mazs JSON uz pasūtījumu (`ai-field-origins/<sessionId>.json`) blakus melnrakstiem - nevis pasūtījuma
 * darba zonā (tā PATCH nezināmus laukus izmet) un nevis kopīgajā revīziju dokumentā (tas aug ar tekstiem).
 * Nav faila - vecs pasūtījums, aizpildīts lauks skaitās «nav zināms» (aizsargāts).
 */

import fs from "fs/promises";
import path from "path";
import { get, put } from "@vercel/blob";
import {
  getOrderDraftBlobConfig,
  getOrderDraftStorageDir,
  isSafeOrderDraftSessionId,
} from "@/lib/admin-order-draft-store";
import { makeFieldOriginStamp, parseFieldOriginStamps, type FieldOriginStamps } from "@/lib/ai-field-origin";

const DIR = "ai-field-origins";

type Doc = { version: 1; fields: FieldOriginStamps };

function fileName(sessionId: string): string {
  return `${DIR}/${sessionId}.json`;
}

async function readFs(dir: string, sessionId: string): Promise<FieldOriginStamps | null> {
  try {
    const raw = JSON.parse(await fs.readFile(path.join(dir, fileName(sessionId)), "utf8")) as { fields?: unknown };
    return parseFieldOriginStamps(raw?.fields);
  } catch {
    return null;
  }
}

async function readBlob(blob: { token: string; prefix: string }, sessionId: string): Promise<FieldOriginStamps | null> {
  try {
    const res = await get(`${blob.prefix}${fileName(sessionId)}`, { access: "private", token: blob.token, useCache: false });
    if (!res || res.statusCode !== 200 || !res.stream) return null;
    const raw = JSON.parse(await new Response(res.stream).text()) as { fields?: unknown };
    return parseFieldOriginStamps(raw?.fields);
  } catch {
    return null;
  }
}

/** Visi lauku nospiedumi pasūtījumam (kļūda / nav faila -> tukšs). */
export async function readFieldOriginStamps(sessionId: string): Promise<FieldOriginStamps> {
  if (!isSafeOrderDraftSessionId(sessionId)) return {};
  const blob = getOrderDraftBlobConfig();
  if (blob) {
    const fromBlob = await readBlob(blob, sessionId);
    if (fromBlob) return fromBlob;
  }
  const dir = getOrderDraftStorageDir();
  return (dir ? await readFs(dir, sessionId) : null) ?? {};
}

/** Pēc AI ieraksta: lauka `scope` nospiedums no ierakstītā teksta. Kļūda nav fatāla (lauks paliek «nav zināms»). */
export async function recordAiFieldWrite(
  sessionId: string,
  scope: string,
  writtenPlain: string,
  opts: { manualBase?: boolean; reviewed?: boolean } = {},
): Promise<void> {
  if (!isSafeOrderDraftSessionId(sessionId) || !scope) return;
  try {
    const cur = await readFieldOriginStamps(sessionId);
    const doc: Doc = { version: 1, fields: { ...cur, [scope]: makeFieldOriginStamp(writtenPlain, undefined, opts) } };
    const body = JSON.stringify(doc);
    const blob = getOrderDraftBlobConfig();
    const dir = getOrderDraftStorageDir();
    if (blob) {
      await put(`${blob.prefix}${fileName(sessionId)}`, body, {
        access: "private",
        token: blob.token,
        addRandomSuffix: false,
        allowOverwrite: true,
        contentType: "application/json",
      });
    }
    if (dir && !(process.env.VERCEL === "1" && blob)) {
      const fp = path.join(dir, fileName(sessionId));
      await fs.mkdir(path.dirname(fp), { recursive: true });
      await fs.writeFile(`${fp}.tmp`, body, "utf8");
      await fs.rename(`${fp}.tmp`, fp);
    }
  } catch (e) {
    console.warn("[ai-field-origin] stamp_write_failed", { scope, message: (e instanceof Error ? e.message : String(e)).slice(0, 160) });
  }
}
