/**
 * Sūtāmā atskaites PDF svaigums: PDF veido pārlūka cilne no sava stāvokļa, tāpēc vecā cilnē tas var būt vecāks
 * par serverī saglabāto pasūtījumu (cits pārlūks, API / aģents, fona darbs). Pārbauda pirms PDF izveides un vēlreiz
 * pirms jau sagatavota PDF sūtīšanas. Tīra loģika + viens GET; izmanto `OrderDetailWorkspace`.
 */
import type { OrderDraftOrderEdits } from "@/lib/admin-order-draft-types";

export const STALE_REPORT_MESSAGE =
  "Pasūtījumā ir jaunāki dati nekā šajā cilnē vai sagatavotajā PDF - nekas netika nosūtīts. Spied «Atsvaidzini» un sagatavo PDF vēlreiz.";

export class StaleReportError extends Error {
  constructor() {
    super(STALE_REPORT_MESSAGE);
    this.name = "StaleReportError";
  }
}

export type ServerReportState = { revision: number; checksum: string | null; orderEdits: OrderDraftOrderEdits };

/** `orderEdits` lauki, kas nonāk PDF. Pārējie (valoda, iekšējā piezīme, kontakti) PDF nenovecina. */
const PDF_ORDER_EDIT_FIELDS = ["vin", "listingUrl", "customerName", "notes", "internalComment", "mileageComment"] as const;

export type ReportBasis = { revision: number; checksum: string | null; edits: string };

export async function fetchServerReportState(sessionId: string): Promise<ServerReportState> {
  const fail = () => new Error("Neizdevās pārbaudīt, vai pasūtījums ir jaunākais. PDF netika nosūtīts - mēģini vēlreiz.");
  let data: { workspaceRevision?: unknown; workspaceChecksum?: unknown; orderEdits?: unknown };
  try {
    const res = await fetch(`/api/admin/order-draft?sessionId=${encodeURIComponent(sessionId)}&workspace=1`, {
      credentials: "include",
      cache: "no-store",
    });
    if (!res.ok) throw fail();
    data = (await res.json()) as typeof data;
  } catch {
    throw fail();
  }
  return {
    revision: typeof data.workspaceRevision === "number" ? data.workspaceRevision : 0,
    checksum: typeof data.workspaceChecksum === "string" ? data.workspaceChecksum : null,
    orderEdits: data.orderEdits && typeof data.orderEdits === "object" ? (data.orderEdits as OrderDraftOrderEdits) : {},
  };
}

/** Pirms PDF izveides (cilnes izmaiņas jau nosūtītas serverim). */
export function assertTabFreshForReport(
  server: ServerReportState,
  tab: {
    revision: number;
    /** Nosūtot izmaiņas, tikko ielādēti sveši dati - lapa vēl nav pārzīmēta ar tiem. */
    mergedDuringFlush: boolean;
    orderEditsNewer: (serverEdits: OrderDraftOrderEdits) => boolean;
  },
): void {
  if (tab.mergedDuringFlush || server.revision > tab.revision || tab.orderEditsNewer(server.orderEdits)) {
    throw new StaleReportError();
  }
}

export function reportBasisFromServer(s: ServerReportState): ReportBasis {
  return {
    revision: s.revision,
    checksum: s.checksum,
    edits: JSON.stringify(PDF_ORDER_EDIT_FIELDS.map((f) => s.orderEdits[f] ?? "")),
  };
}

/** Vai sagatavotais PDF joprojām atbilst serverī saglabātajam. */
export function isPreparedReportFresh(basis: ReportBasis, server: ServerReportState): boolean {
  const now = reportBasisFromServer(server);
  const sameWorkspace = basis.checksum && now.checksum ? basis.checksum === now.checksum : basis.revision === now.revision;
  return sameWorkspace && basis.edits === now.edits;
}

/** Pirms sūtīšanas: novecojis PDF netiek sūtīts. */
export function assertPreparedReportFresh(basis: ReportBasis, server: ServerReportState): void {
  if (!isPreparedReportFresh(basis, server)) throw new StaleReportError();
}
