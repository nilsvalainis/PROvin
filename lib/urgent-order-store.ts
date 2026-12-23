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
import { parseUrgentSettings, type UrgentSettings } from "@/lib/urgent-order";

/**
 * «Steidzami» krātuve - tas pats Blob/FS, kas pasūtījumu melnrakstiem (nav jaunu atslēgu):
 * - `settings/urgent.json` - admin iestatījumi (slēdzis, robežlaiks, limits, automātiskā atmaksa);
 * - `urgent_refund/{sessionId}.json` - piemaksas atmaksas žurnāls (viens fails uz pasūtījumu).
 */

const SETTINGS_FILE = "settings/urgent.json";
const REFUND_DIR = "urgent_refund";

async function readJson(rel: string): Promise<unknown | null> {
  const blob = getOrderDraftBlobConfig();
  const dir = getOrderDraftStorageDir();
  if (blob) {
    try {
      const res = await get(`${blob.prefix}${rel}`, { access: "private", token: blob.token, useCache: false });
      if (res?.statusCode === 200 && res.stream) return JSON.parse(await new Response(res.stream).text());
    } catch {
      /* nav faila */
    }
    if (process.env.VERCEL === "1" || !dir) return null;
  }
  if (dir && process.env.VERCEL !== "1") {
    try {
      return JSON.parse(await fs.readFile(path.join(dir, rel), "utf8"));
    } catch {
      /* nav faila */
    }
  }
  return null;
}

async function writeJson(rel: string, value: unknown): Promise<boolean> {
  const body = JSON.stringify(value);
  const blob = getOrderDraftBlobConfig();
  if (blob) {
    try {
      await put(`${blob.prefix}${rel}`, body, {
        access: "private",
        token: blob.token,
        addRandomSuffix: false,
        allowOverwrite: true,
        contentType: "application/json",
      });
      return true;
    } catch {
      if (process.env.VERCEL === "1") return false;
    }
  }
  const dir = getOrderDraftStorageDir();
  if (dir && process.env.VERCEL !== "1") {
    try {
      const fp = path.join(dir, rel);
      await fs.mkdir(path.dirname(fp), { recursive: true });
      await fs.writeFile(`${fp}.tmp`, body, "utf8");
      await fs.rename(`${fp}.tmp`, fp);
      return true;
    } catch {
      return false;
    }
  }
  return false;
}

export function isUrgentStoreDurable(): boolean {
  if (getOrderDraftBlobConfig()) return true;
  return Boolean(getOrderDraftStorageDir()) && process.env.VERCEL !== "1";
}

/* ---------------- iestatījumi ---------------- */

const SETTINGS_TTL_MS = 30_000;
let settingsMemo: { at: number; value: UrgentSettings } | null = null;

export async function readUrgentSettings(opts: { fresh?: boolean } = {}): Promise<UrgentSettings> {
  if (!opts.fresh && settingsMemo && Date.now() - settingsMemo.at < SETTINGS_TTL_MS) return settingsMemo.value;
  const value = parseUrgentSettings(await readJson(SETTINGS_FILE));
  settingsMemo = { at: Date.now(), value };
  return value;
}

export async function writeUrgentSettings(settings: UrgentSettings): Promise<boolean> {
  const ok = await writeJson(SETTINGS_FILE, { ...settings, updatedAt: new Date().toISOString() });
  if (ok) settingsMemo = { at: Date.now(), value: settings };
  return ok;
}

/* ---------------- atmaksas žurnāls ---------------- */

export type UrgentRefundRecord = {
  status: "claimed" | "refunded" | "failed";
  at: string;
  amountCents: number;
  deadlineIso: string;
  stripeRefundId?: string;
  error?: string;
};

function parseRefundRecord(raw: unknown): UrgentRefundRecord | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  if (r.status !== "claimed" && r.status !== "refunded" && r.status !== "failed") return null;
  if (typeof r.at !== "string" || typeof r.amountCents !== "number" || typeof r.deadlineIso !== "string") return null;
  return {
    status: r.status,
    at: r.at,
    amountCents: r.amountCents,
    deadlineIso: r.deadlineIso,
    ...(typeof r.stripeRefundId === "string" ? { stripeRefundId: r.stripeRefundId } : {}),
    ...(typeof r.error === "string" ? { error: r.error.slice(0, 300) } : {}),
  };
}

export async function readUrgentRefundRecord(sessionId: string): Promise<UrgentRefundRecord | null> {
  if (!isSafeOrderDraftSessionId(sessionId)) return null;
  // Lasīšanas kļūda tiek mesta: «žurnāla nav» nozīmētu, ka drīkst atmaksāt vēlreiz.
  return parseRefundRecord(await readOrderDraftJsonDoc(`${REFUND_DIR}/${sessionId}.json`));
}

export async function writeUrgentRefundRecord(sessionId: string, rec: UrgentRefundRecord): Promise<boolean> {
  if (!isSafeOrderDraftSessionId(sessionId)) return false;
  return writeJson(`${REFUND_DIR}/${sessionId}.json`, rec);
}

export async function readUrgentRefundMap(sessionIds: string[]): Promise<Map<string, UrgentRefundRecord>> {
  const out = new Map<string, UrgentRefundRecord>();
  await Promise.all(
    sessionIds.map(async (id) => {
      const rec = await readUrgentRefundRecord(id).catch(() => null);
      if (rec) out.set(id, rec);
    }),
  );
  return out;
}
