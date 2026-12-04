import "server-only";

import fs from "fs/promises";
import path from "path";
import { get, put } from "@vercel/blob";
import { getOrderDraftBlobConfig, getOrderDraftStorageDir } from "@/lib/admin-order-draft-storage-env";
import {
  OPERATIONAL_ALERT_MAX,
  type OperationalAlertRecord,
  operationalAlertsForMorning,
  parseOperationalAlertRecord,
  pruneOperationalAlerts,
  sanitizeOperationalAlertMessage,
} from "@/lib/admin-operational-alerts";

const REL_PATH = "operational_alerts/recent.json";

type OperationalAlertDoc = { alerts: OperationalAlertRecord[] };

const memoryDoc: OperationalAlertDoc = { alerts: [] };

function parseDoc(raw: unknown): OperationalAlertRecord[] {
  if (!raw || typeof raw !== "object") return [];
  const arr = (raw as { alerts?: unknown }).alerts;
  if (!Array.isArray(arr)) return [];
  const out: OperationalAlertRecord[] = [];
  for (const item of arr) {
    const row = parseOperationalAlertRecord(item);
    if (row) out.push(row);
  }
  return out;
}

async function readDoc(): Promise<OperationalAlertRecord[]> {
  const blob = getOrderDraftBlobConfig();
  if (blob) {
    try {
      const res = await get(`${blob.prefix}${REL_PATH}`, { access: "private", token: blob.token, useCache: false });
      if (res?.statusCode === 200 && res.stream) {
        return parseDoc(JSON.parse(await new Response(res.stream).text()));
      }
    } catch {
      /* nav vēl */
    }
    if (process.env.VERCEL === "1") return memoryDoc.alerts;
  }
  const dir = getOrderDraftStorageDir();
  if (dir && process.env.VERCEL !== "1") {
    try {
      return parseDoc(JSON.parse(await fs.readFile(path.join(dir, REL_PATH), "utf8")));
    } catch {
      /* nav vēl */
    }
  }
  return memoryDoc.alerts;
}

async function writeDoc(alerts: OperationalAlertRecord[]): Promise<void> {
  const payload = JSON.stringify({ alerts } satisfies OperationalAlertDoc);
  const blob = getOrderDraftBlobConfig();
  if (blob) {
    try {
      await put(`${blob.prefix}${REL_PATH}`, payload, {
        access: "private",
        token: blob.token,
        addRandomSuffix: false,
        allowOverwrite: true,
        contentType: "application/json",
      });
      return;
    } catch {
      if (process.env.VERCEL === "1") {
        memoryDoc.alerts = alerts;
        return;
      }
    }
  }
  const dir = getOrderDraftStorageDir();
  if (dir && process.env.VERCEL !== "1") {
    const fp = path.join(dir, REL_PATH);
    await fs.mkdir(path.dirname(fp), { recursive: true });
    const tmp = `${fp}.tmp`;
    await fs.writeFile(tmp, payload, "utf8");
    await fs.rename(tmp, fp);
    return;
  }
  memoryDoc.alerts = alerts;
}

export type OperationalAlertInput = {
  kind: OperationalAlertRecord["kind"];
  code: string;
  message: string;
  sessionId?: string;
  route?: string;
};

export async function appendOperationalAlert(input: OperationalAlertInput): Promise<void> {
  const at = new Date().toISOString();
  const row: OperationalAlertRecord = {
    kind: input.kind,
    code: input.code.trim().slice(0, 64),
    message: sanitizeOperationalAlertMessage(input.message || input.code),
    at,
    sessionId: input.sessionId,
    route: input.route,
  };
  const nowMs = Date.parse(at);
  const merged = pruneOperationalAlerts([row, ...(await readDoc())], nowMs, OPERATIONAL_ALERT_MAX);
  try {
    await writeDoc(merged);
  } catch (err) {
    console.error("[operational-alerts] persist failed", {
      kind: row.kind,
      code: row.code,
      err: err instanceof Error ? err.message.slice(0, 120) : "error",
    });
    memoryDoc.alerts = merged;
  }
}

export async function listOperationalAlertMorningLines(nowMs = Date.now()): Promise<string[]> {
  const rows = await readDoc().catch(() => [] as OperationalAlertRecord[]);
  return operationalAlertsForMorning(rows, nowMs);
}

/** Tikai testiem. */
export function resetOperationalAlertsMemoryForTests(): void {
  memoryDoc.alerts = [];
}