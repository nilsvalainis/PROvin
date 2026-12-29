/**
 * Brīdinājums NILAM (nevis klientam): ātrais vērtējums gaida atbildi un 24 h termiņš tuvojas.
 * Līdz 30.12 brīdinājums bija tikai pēc termiņa (rīta kopsavilkumā «Nokavēts»); tagad 6 h PIRMS termiņa.
 * Tīrā daļa (kandidāti) - testējama; sūtīšana `runListingPeekSlaWarnings`.
 */
import { LISTING_PEEK_REPLY_DEADLINE_MS, listingPeekCreatedMs } from "@/lib/listing-peek-deadline";
import { isOpenListingPeekWork } from "@/lib/listing-peek-queue";

/** Cik ilgi pirms termiņa brīdina: 6 h (Nila lēmums 30.12), viens push; cron ik 15 min. */
export const LISTING_PEEK_SLA_WARN_BEFORE_MS = 6 * 60 * 60 * 1000;

export type PeekSlaCandidate = { id: string; deadlineUnix: number; remainingMs: number };

export function listingPeekSlaCandidates(
  peeks: ReadonlyArray<{ id: string; status: string; createdAt: string; commentSentAt?: string }>,
  nowMs: number,
): PeekSlaCandidate[] {
  const out: PeekSlaCandidate[] = [];
  for (const p of peeks) {
    if (!isOpenListingPeekWork(p) || (p.commentSentAt ?? "").trim()) continue;
    const created = listingPeekCreatedMs(p.createdAt);
    if (created == null) continue;
    const deadlineMs = created + LISTING_PEEK_REPLY_DEADLINE_MS;
    const remainingMs = deadlineMs - nowMs;
    if (remainingMs > 0 && remainingMs <= LISTING_PEEK_SLA_WARN_BEFORE_MS) {
      out.push({ id: p.id, deadlineUnix: Math.floor(deadlineMs / 1000), remainingMs });
    }
  }
  return out;
}

/** Dedupe atslēga (krātuves id drīkst saturēt tikai burtus, ciparus, «_»). */
export function listingPeekSlaKey(peekId: string): string {
  return `qe_${peekId.replace(/[^a-zA-Z0-9]/g, "_")}`;
}
