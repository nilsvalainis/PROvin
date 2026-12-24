import "server-only";

import { jsonDocShapeError } from "@/lib/json-doc-cas";
import { orderDraftJsonTarget, readOrderDraftJsonDoc, updateOrderDraftJsonDoc } from "@/lib/order-draft-json-doc";
import {
  UNPAID_REMINDER_STORE_TTL_MS,
  unpaidGroupKey,
  type UnpaidReminderState,
} from "@/lib/admin-unpaid-orders-core";

const REL = "unpaid_reminders/v1.json";

export type UnpaidReminderRecord = UnpaidReminderState & {
  createdAt: string;
  remindedBy?: string | null;
  newSessionId?: string | null;
  paymentTokenHash?: string | null;
  expiresAt?: string | null;
  /** Klienta valoda (Stripe `session.locale`): /apmaksa pāradresē uz /{lang}/pasutit. Nav = LV. */
  lang?: string | null;
};

type UnpaidReminderDoc = {
  version: 1;
  updatedAt: string;
  records: UnpaidReminderRecord[];
};

function emptyDoc(): UnpaidReminderDoc {
  return { version: 1, updatedAt: new Date(0).toISOString(), records: [] };
}

/** `null` = dokumenta vēl nav. Dokuments bez `records` masīva ir bojāts, nevis tukšs. */
function parseDoc(raw: unknown | null): UnpaidReminderDoc {
  if (raw === null) return emptyDoc();
  const o = raw as Record<string, unknown>;
  if (!Array.isArray(o.records)) throw jsonDocShapeError("unpaid_reminders");
  const recordsIn = o.records;
  const records: UnpaidReminderRecord[] = [];
  for (const item of recordsIn) {
    if (!item || typeof item !== "object") continue;
    const r = item as Record<string, unknown>;
    const sessionId = typeof r.sessionId === "string" ? r.sessionId.trim() : "";
    if (!sessionId) continue;
    const email = typeof r.email === "string" ? r.email : "";
    const vin = typeof r.vin === "string" ? r.vin : "";
    const createdAt = typeof r.createdAt === "string" ? r.createdAt : new Date(0).toISOString();
    const aliasSessionIds = Array.isArray(r.aliasSessionIds)
      ? r.aliasSessionIds.filter((x): x is string => typeof x === "string" && x.trim().length > 0)
      : [];
    records.push({
      sessionId,
      aliasSessionIds,
      email,
      vin,
      createdAt,
      remindedAt: typeof r.remindedAt === "string" ? r.remindedAt : null,
      remindedBy: typeof r.remindedBy === "string" ? r.remindedBy : null,
      newSessionId: typeof r.newSessionId === "string" ? r.newSessionId : null,
      paymentTokenHash: typeof r.paymentTokenHash === "string" ? r.paymentTokenHash : null,
      paymentPublicUrl: typeof r.paymentPublicUrl === "string" ? r.paymentPublicUrl : null,
      expiresAt: typeof r.expiresAt === "string" ? r.expiresAt : null,
      hidden: r.hidden === true,
      ...(r.lang === "en" || r.lang === "ru" || r.lang === "de" ? { lang: r.lang } : {}),
    });
  }
  return {
    version: 1,
    updatedAt: typeof o.updatedAt === "string" ? o.updatedAt : new Date(0).toISOString(),
    records,
  };
}

function prune(doc: UnpaidReminderDoc, nowMs: number): UnpaidReminderDoc {
  const records = doc.records.filter((r) => {
    const ts = Date.parse(r.remindedAt || r.createdAt);
    if (!Number.isFinite(ts)) return false;
    return nowMs - ts <= UNPAID_REMINDER_STORE_TTL_MS;
  });
  return { ...doc, records };
}

async function readDoc(): Promise<UnpaidReminderDoc> {
  return prune(parseDoc(await readOrderDraftJsonDoc(REL)), Date.now());
}

export async function listUnpaidReminderRecords(): Promise<UnpaidReminderRecord[]> {
  return (await readDoc()).records;
}

export function findUnpaidReminderRecord(
  records: readonly UnpaidReminderRecord[],
  opts: { sessionId?: string; email?: string; vin?: string; tokenHash?: string },
): UnpaidReminderRecord | null {
  if (opts.tokenHash) {
    const hit = records.find((r) => r.paymentTokenHash === opts.tokenHash);
    if (hit) return hit;
  }
  if (opts.sessionId) {
    const hit = records.find(
      (r) => r.sessionId === opts.sessionId || (r.aliasSessionIds ?? []).includes(opts.sessionId!),
    );
    if (hit) return hit;
  }
  if (opts.email || opts.vin) {
    const key = unpaidGroupKey({ sessionId: opts.sessionId, email: opts.email, vin: opts.vin });
    if (!key.startsWith("id:")) {
      const hit = records.find((r) => unpaidGroupKey(r) === key);
      if (hit) return hit;
    }
  }
  return null;
}

export async function upsertUnpaidReminderRecord(
  patch: UnpaidReminderRecord,
): Promise<UnpaidReminderRecord> {
  // Bez krātuves (izslēgta) - kā līdz šim: atgriež ierakstu, neko neglabā.
  if (!orderDraftJsonTarget(REL)) return patch;
  return updateOrderDraftJsonDoc<UnpaidReminderRecord>(REL, (raw) => {
    const doc = { ...prune(parseDoc(raw), Date.now()), updatedAt: new Date().toISOString() };
    const patchKey = unpaidGroupKey(patch);
    const idx = doc.records.findIndex((r) => {
      if (r.sessionId === patch.sessionId) return true;
      if ((r.aliasSessionIds ?? []).includes(patch.sessionId)) return true;
      if ((patch.aliasSessionIds ?? []).includes(r.sessionId)) return true;
      const rk = unpaidGroupKey(r);
      return !rk.startsWith("id:") && rk === patchKey;
    });
    if (idx >= 0) {
      const prev = doc.records[idx]!;
      const next: UnpaidReminderRecord = { ...prev, ...patch, sessionId: prev.sessionId || patch.sessionId };
      const aliases = new Set([...(prev.aliasSessionIds ?? []), ...(patch.aliasSessionIds ?? [])]);
      if (patch.sessionId && patch.sessionId !== next.sessionId) aliases.add(patch.sessionId);
      next.aliasSessionIds = [...aliases];
      doc.records[idx] = next;
      return { result: next, next: doc };
    }
    doc.records.push(patch);
    return { result: patch, next: doc };
  });
}

export async function hideUnpaidReminderGroup(args: {
  sessionId: string;
  aliasSessionIds: string[];
  email: string;
  vin: string;
}): Promise<UnpaidReminderRecord> {
  const now = new Date().toISOString();
  return upsertUnpaidReminderRecord({
    sessionId: args.sessionId,
    aliasSessionIds: args.aliasSessionIds,
    email: args.email,
    vin: args.vin,
    createdAt: now,
    hidden: true,
  });
}
