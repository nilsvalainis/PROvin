import catalogJson from "@/lib/admin-staff-audit-catalog.data.json";
import type { StaffAuditCatalog, StaffAuditCatalogEntry } from "@/lib/admin-staff-audit-route-scan";
import { handlerCatalogKey } from "@/lib/admin-staff-audit-route-scan";

export type { StaffAuditCatalog, StaffAuditCatalogEntry };

/** Mašīnlasāms maršrutu katalogs (ģenerēts no `admin-staff-audit-route-scan`). */
export const ADMIN_STAFF_AUDIT_CATALOG = catalogJson as StaffAuditCatalog;

/** Fiksēts parādu skaits: ja pie audita parāda pieaug, CI jāatjauno katalogs vai jālabo trūkums. */
export const ADMIN_STAFF_AUDIT_KNOWN_DEBT_COUNT = ADMIN_STAFF_AUDIT_CATALOG.knownDebtCount;

export function catalogEntryFor(method: string, route: string): StaffAuditCatalogEntry | undefined {
  return ADMIN_STAFF_AUDIT_CATALOG.entries[handlerCatalogKey(method, route)];
}

export function listCatalogDebtKeys(): Array<{ key: string; entry: StaffAuditCatalogEntry }> {
  return Object.entries(ADMIN_STAFF_AUDIT_CATALOG.entries)
    .filter(([, e]) => e.sensitive && !e.audited && e.debt)
    .map(([key, entry]) => ({ key, entry }))
    .sort((a, b) => a.key.localeCompare(b.key));
}