import "server-only";

import { listAllDashboardDraftIndexEntries } from "@/lib/admin-dashboard-draft-index";
import { readOrderDraft } from "@/lib/admin-order-draft-store";
import { listPaidCheckoutSessions } from "@/lib/admin-orders";
import { isPrvInvoiceOrder, readInvoiceNumberRegistry } from "@/lib/invoice-number-registry";
import { findInvoiceNumberIssues } from "@/lib/invoice-number-registry-core";
import { mapWithConcurrency } from "@/lib/map-with-concurrency";
import { adminOrderHref, morningCarLabel, type MorningCheckLine, type MorningCheckPart } from "@/lib/morning-check-line";

const LABEL = "Rēķinu numuri";
/** Webhook numuru piešķir uzreiz; svaigu apmaksu vēl neuzskata par kļūdu. */
const SETTLE_SEC = 60 * 60;
const MAX_CONFIRM = 20;
const MAX_NUMBERS = 5;

const numbersPart = (text: string, numbers: string[]): MorningCheckPart[] =>
  numbers.length === 0
    ? []
    : [{
        text: `${text} (${numbers.length}): ${numbers.slice(0, MAX_NUMBERS).join(", ")}${
          numbers.length > MAX_NUMBERS ? ` un vēl ${numbers.length - MAX_NUMBERS}` : ""
        }`,
      }];

/** Tikai lasa. `null` = nekā jauna. Kļūda tiek mesta (rīta e-pastā «neizdevās pārbaudīt»). */
export async function loadInvoiceNumberLine(
  orders: ReadonlyMap<string, { makeModel?: string | null; vin?: string | null }>,
  nowMs = Date.now(),
): Promise<MorningCheckLine | null> {
  const [registry, index, paid] = await Promise.all([
    readInvoiceNumberRegistry(),
    listAllDashboardDraftIndexEntries(),
    listPaidCheckoutSessions(),
  ]);
  if (!registry.seededAt) return { label: LABEL, parts: [{ text: "reģistra pirmā aizpilde vēl nav palaista" }] };
  // Indeksa lasītājs kļūdu pārvērš par tukšu sarakstu; tas nav «viss kārtībā».
  if (index.length === 0 || paid.length === 0) throw new Error("invoice_check_empty_source");

  const settled = paid.filter((r) => isPrvInvoiceOrder(r) && nowMs / 1000 - r.created > SETTLE_SEC);
  const issues = findInvoiceNumberIssues({
    registry,
    indexed: index.flatMap((e) => (e.invoiceNumber ? [{ sessionId: e.sessionId, number: e.invoiceNumber }] : [])),
    paidIds: settled.map((r) => r.id),
  });
  // Indekss var atpalikt - pirms ziņošanas pārbauda pašu melnrakstu.
  const confirm = issues.paidWithoutNumber.slice(0, MAX_CONFIRM);
  const drafts = await mapWithConcurrency(confirm, 6, (id) => readOrderDraft(id));
  const missing = issues.paidWithoutNumber.filter((_, i) => !drafts[i]?.invoiceNumber);

  const vinById = new Map(settled.map((r) => [r.id, r.vin]));
  const parts: MorningCheckPart[] = [
    ...numbersPart("viens numurs vairākiem pasūtījumiem", issues.duplicates),
    ...numbersPart("izlaists numurs", issues.gaps),
    ...(missing.length > 0
      ? [{
          text: `apmaksāts, bet bez rēķina numura (${missing.length})`,
          links: missing.map((id) => ({
            label: morningCarLabel(orders.get(id) ?? { vin: vinById.get(id) }),
            href: adminOrderHref(id),
          })),
        }]
      : []),
  ];
  return parts.length > 0 ? { label: LABEL, parts } : null;
}

export const INVOICE_CHECK_FAILED_LINE: MorningCheckLine = {
  label: LABEL,
  parts: [{ text: "šodien neizdevās pārbaudīt" }],
};
