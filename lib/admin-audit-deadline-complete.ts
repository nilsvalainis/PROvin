/**
 * Admin pasūtījumu saraksts — 48 h termiņa manuāla „Izpildīts” atzīme.
 * Servera avots: `lib/admin-audit-complete-store.ts` (atsevišķs Blob indekss).
 * localStorage — tikai īslaicīgs UX kešs / migrācija no vecās versijas.
 */

import { isAdminOrderInactive } from "@/lib/admin-audit-deadline";
import { compareUrgentFirst } from "@/lib/urgent-order";

export const ADMIN_AUDIT_COMPLETE_STORAGE_KEY = "provin-admin-audit-complete-v1";

export function parseAuditCompleteIds(raw: string | null): Set<string> {
  if (!raw) return new Set();
  try {
    const arr = JSON.parse(raw) as unknown;
    if (!Array.isArray(arr)) return new Set();
    return new Set(arr.filter((x): x is string => typeof x === "string" && x.length > 0));
  } catch {
    return new Set();
  }
}

export function serializeAuditCompleteIds(ids: Iterable<string>): string {
  return JSON.stringify([...ids]);
}

export function readAuditCompleteIdsFromStorage(
  getItem: (key: string) => string | null,
): Set<string> {
  return parseAuditCompleteIds(getItem(ADMIN_AUDIT_COMPLETE_STORAGE_KEY));
}

export function writeAuditCompleteIdsToStorage(
  setItem: (key: string, value: string) => void,
  ids: Set<string>,
): void {
  setItem(ADMIN_AUDIT_COMPLETE_STORAGE_KEY, serializeAuditCompleteIds(ids));
}

export function toggleAuditCompleteInSet(ids: Set<string>, sessionId: string): Set<string> {
  const next = new Set(ids);
  if (next.has(sessionId)) next.delete(sessionId);
  else next.add(sessionId);
  return next;
}

export function setAuditCompleteInLocalCache(
  sessionId: string,
  complete: boolean,
  getItem: (key: string) => string | null,
  setItem: (key: string, value: string) => void,
): void {
  const ids = readAuditCompleteIdsFromStorage(getItem);
  if (complete) ids.add(sessionId);
  else ids.delete(sessionId);
  writeAuditCompleteIdsToStorage(setItem, ids);
}

/** Neizpildītie (nav „Izpildīts”) vispirms; katrā grupā jaunākie augšā. Piepirkums lieto activityUnix. */
export function sortAdminOrdersIncompleteFirst<
  T extends {
    created: number;
    activityUnix?: number;
    auditComplete?: boolean;
    isB2bPack?: boolean;
    fullyReversed?: boolean;
  reopened?: boolean;
    urgentDeadlineIso?: string;
  },
>(rows: T[]): T[] {
  return [...rows].sort((a, b) => {
    const aDone = isAdminOrderInactive(a) ? 1 : 0;
    const bDone = isAdminOrderInactive(b) ? 1 : 0;
    if (aDone !== bDone) return aDone - bDone;
    // «Steidzami» (Nils 05.12): aktīvie steidzamie augšā, tuvākais termiņš pirmais.
    if (!aDone) {
      const u = compareUrgentFirst(a, b);
      if (u !== 0) return u;
    }
    const aAt = a.activityUnix ?? a.created;
    const bAt = b.activityUnix ?? b.created;
    return bAt - aAt;
  });
}

/**
 * NOTEIKUMS (Nils, 2026-10-12, labots): atverot PRO pasūtījumu sarakstu, VISI aktīvie (neizpildītie)
 * pasūtījumi VIENMĒR ir augšā — grupā „Aktīvie” pāri visām dienām. Grupā kārtība pēc ienākšanas:
 * JAUNĀKIE augšā (activityUnix ?? created, dilstoši; piepirkums lieto apmaksas brīdi). Kavētie NETIEK
 * celti augšā — tie paliek grupā pēc datuma kā citi. Izpildītie (un B2B pakas) seko zemāk pa dienām.
 * Filtri (>10 €, rezultāta čipi) tiek piemēroti pirms šī.
 */
export function partitionAdminOrdersActiveFirst<
  T extends {
    created: number;
    activityUnix?: number;
    auditComplete?: boolean;
    isB2bPack?: boolean;
    fullyReversed?: boolean;
  reopened?: boolean;
    urgentDeadlineIso?: string;
  },
>(rows: T[]): { active: T[]; done: T[] } {
  const active: T[] = [];
  const done: T[] = [];
  for (const r of rows) (isAdminOrderInactive(r) ? done : active).push(r);
  const arrivedAt = (r: T) => r.activityUnix ?? r.created;
  // «Steidzami» (Nils 05.12): steidzamie aktīvo grupas augšā (tuvākais termiņš pirmais), pārējie - kā līdz šim.
  active.sort((a, b) => compareUrgentFirst(a, b) || arrivedAt(b) - arrivedAt(a));
  return { active, done };
}
