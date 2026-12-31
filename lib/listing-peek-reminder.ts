/**
 * Atgādinājums klientam, kas saņēma atbildi, bet vērtējumā nekas nav nopirkts (Nils 30.12: 4B).
 * Nekādas automātikas: poga «Atgādināt» parādās pēc 3 dienām, teksts rediģējams, sūta tikai ar Nila apstiprinājumu, vienu reizi.
 * Tīras funkcijas (arī lapai).
 */
import { quickEvalCommentIssues, type QuickEvalCommentIssueKind } from "@/lib/quick-eval-summary";

export const LISTING_PEEK_REMINDER_AFTER_MS = 3 * 24 * 60 * 60 * 1000;
export const LISTING_PEEK_REMINDER_MAX_LEN = 1200;

/** Laipns, īss, bez termiņiem, summām un avotu nosaukumiem; paraksts «PROVIN.LV» nāk no e-pasta šablona. */
export const LISTING_PEEK_REMINDER_DEFAULT_TEXT =
  "Atgādinām par iepriekš nosūtīto komentāru par sludinājumu. Ja ir jautājumi vai vēlaties pārbaudīt citu auto, atbildiet uz šo e-pastu - ar prieku palīdzēsim.";

export function listingPeekReminderDue(
  p: { status: string; commentSentAt?: string; reminderSentAt?: string },
  opts: { bought: boolean },
  nowMs = Date.now(),
): boolean {
  if (p.status !== "completed" || opts.bought || p.reminderSentAt) return false;
  const sent = Date.parse(p.commentSentAt ?? "");
  return Number.isFinite(sent) && nowMs - sent >= LISTING_PEEK_REMINDER_AFTER_MS;
}

/** Tehniski nesūtāms (tukšs vai par garu). Satura brīdinājumi sūtīšanu neaptur (Nils 31.12). */
export function listingPeekReminderUnsendable(text: string): boolean {
  const t = text.trim();
  return t.length < 8 || t.length > LISTING_PEEK_REMINDER_MAX_LEN;
}

export function listingPeekReminderIssues(text: string): Array<QuickEvalCommentIssueKind | "empty" | "long"> {
  const t = text.trim();
  if (t.length < 8) return ["empty"];
  if (t.length > LISTING_PEEK_REMINDER_MAX_LEN) return ["long"];
  return quickEvalCommentIssues(t);
}
