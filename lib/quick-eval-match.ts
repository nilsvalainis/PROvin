/**
 * VIN kā globāla atslēga: ātro vērtējumu un pasūtījumu sasaiste (tīras funkcijas, testējamas).
 */
import { normalizeCustomerEmail, normalizeCustomerPhoneKey } from "@/lib/admin-customer-identity";
import { normalizeVin } from "@/lib/order-field-validation";

/** VIN vai numurzīme salīdzināšanai (lielie burti, bez atstarpēm un domuzīmēm). */
export function vehicleKey(raw: string | null | undefined): string {
  return normalizeVin(String(raw ?? "")).replace(/[\s-]+/g, "");
}

/** Visas atslēgas, ar kurām šis transportlīdzeklis var būt ievadīts (VIN, numurzīme). */
export function vehicleKeys(...raw: Array<string | null | undefined>): Set<string> {
  const out = new Set<string>();
  for (const r of raw) {
    const k = vehicleKey(r);
    if (k.length >= 4) out.add(k);
  }
  return out;
}

export function vehicleKeysOverlap(a: Set<string>, b: Set<string>): boolean {
  for (const k of a) if (b.has(k)) return true;
  return false;
}

export type QuickEvalMatchPeek = {
  id: string;
  email: string;
  phone: string;
  createdAt: string;
  vehicle: Set<string>;
  exportedTo: string[];
  /** Sludinājuma saite (kanoniska), pēc kuras var saistīt, ja kādai pusei nav VIN. */
  listingUrl?: string;
};

export type QuickEvalMatchOrder = {
  id: string;
  createdMs: number;
  emails: Array<string | null | undefined>;
  phones: Array<string | null | undefined>;
  vehicle: Set<string>;
  /** Pasūtījuma / klienta saites sludinājuma saites (kanoniskas). */
  listingUrls?: string[];
};

/** Abām pusēm VIN ir zināms, bet tie nesakrīt - tas ir cits auto, nekādas saistīšanas. */
export function vehiclesConflict(a: Set<string>, b: Set<string>): boolean {
  return a.size > 0 && b.size > 0 && !vehicleKeysOverlap(a, b);
}

/**
 * Automātiskais imports: tas pats e-pasts UN (tas pats VIN VAI tā pati sludinājuma saite, ja kādai pusei VIN nav).
 * Ja VIN abās pusēs ir un nesakrīt - nekad. Jaunākais vērtējums uzvar.
 */
export function pickAutoImportPeek(
  order: QuickEvalMatchOrder,
  peeks: QuickEvalMatchPeek[],
): QuickEvalMatchPeek | null {
  const emails = new Set(order.emails.map((e) => normalizeCustomerEmail(String(e ?? ""))).filter(Boolean));
  if (emails.size === 0) return null;
  const urls = new Set((order.listingUrls ?? []).map((u) => u.trim().toLowerCase()).filter(Boolean));
  const hits = peeks.filter((p) => {
    if (!emails.has(normalizeCustomerEmail(p.email)) || p.exportedTo.includes(order.id)) return false;
    if (vehiclesConflict(p.vehicle, order.vehicle)) return false;
    if (vehicleKeysOverlap(p.vehicle, order.vehicle)) return true;
    return Boolean(p.listingUrl) && urls.has(p.listingUrl!.trim().toLowerCase());
  });
  hits.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  return hits[0] ?? null;
}

export type ExportCandidate = {
  id: string;
  createdMs: number;
  matchedBy: Array<"vin" | "email" | "phone">;
};

/** Manuālajam eksportam: pasūtījumi, kas sakrīt pēc VIN, e-pasta vai tālruņa (vispirms labākās sakritības). */
export function rankExportCandidates(peek: QuickEvalMatchPeek, orders: QuickEvalMatchOrder[]): ExportCandidate[] {
  const email = normalizeCustomerEmail(peek.email);
  const phone = normalizeCustomerPhoneKey(peek.phone);
  const peekMs = Date.parse(peek.createdAt);
  const out: ExportCandidate[] = [];
  for (const o of orders) {
    if (Number.isFinite(peekMs) && o.createdMs < peekMs - 24 * 3600 * 1000) continue;
    const matchedBy: ExportCandidate["matchedBy"] = [];
    if (vehicleKeysOverlap(peek.vehicle, o.vehicle)) matchedBy.push("vin");
    if (email && o.emails.some((e) => normalizeCustomerEmail(String(e ?? "")) === email)) matchedBy.push("email");
    if (phone.length >= 8 && o.phones.some((p) => normalizeCustomerPhoneKey(String(p ?? "")) === phone)) {
      matchedBy.push("phone");
    }
    if (matchedBy.length > 0) out.push({ id: o.id, createdMs: o.createdMs, matchedBy });
  }
  out.sort((a, b) => b.matchedBy.length - a.matchedBy.length || b.createdMs - a.createdMs);
  return out;
}

export const QUICK_EVAL_RETENTION_DAYS = 30;

/** Vai nekonvertēta vērtējuma dati jādzēš (30 dienas, eksportētie paliek). */
export function quickEvalExpired(createdAt: string, exported: boolean, now = Date.now()): boolean {
  if (exported) return false;
  const ms = Date.parse(createdAt);
  if (!Number.isFinite(ms)) return false;
  return now - ms > QUICK_EVAL_RETENTION_DAYS * 24 * 3600 * 1000;
}
