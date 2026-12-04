import type { OrderDraftOrderEdits, OrderDraftState } from "@/lib/admin-order-draft-types";
import { orderDraftHasOrderEdits } from "@/lib/admin-order-draft-types";
import { rebaseLocalOrderEdits } from "@/lib/admin-order-edits-merge";

export type OrderEditsLocalEnvelope = {
  savedAt?: string;
  orderEdits?: OrderDraftOrderEdits;
  /**
   * 02.12: pēdējais zināmais servera stāvoklis, no kura lokālie lauki sākās. Atverot pasūtījumu - lauks, kas
   * lokāli nav mainīts pret bāzi, ņem servera vērtību (fona AI darbs pa to laiku varēja ierakstīt serverī).
   */
  serverBase?: OrderDraftOrderEdits;
};

function parseSavedAtMs(raw: unknown): number {
  if (typeof raw !== "string") return 0;
  const t = Date.parse(raw);
  return Number.isFinite(t) ? t : 0;
}

function normalizeOrderEditsObject(v: unknown): OrderDraftOrderEdits {
  if (!v || typeof v !== "object") return {};
  const o = v as Record<string, unknown>;
  const out: OrderDraftOrderEdits = {};
  if (typeof o.vin === "string") out.vin = o.vin;
  if (typeof o.listingUrl === "string") out.listingUrl = o.listingUrl;
  if (typeof o.customerName === "string") out.customerName = o.customerName;
  if (typeof o.customerEmail === "string") out.customerEmail = o.customerEmail;
  if (typeof o.customerPhone === "string") out.customerPhone = o.customerPhone;
  if (typeof o.contactMethod === "string") out.contactMethod = o.contactMethod;
  if (typeof o.notes === "string") out.notes = o.notes;
  if (typeof o.internalComment === "string") out.internalComment = o.internalComment;
  if (typeof o.mileageComment === "string") out.mileageComment = o.mileageComment;
  if (typeof o.sourcesComparisonComment === "string") out.sourcesComparisonComment = o.sourcesComparisonComment;
  return out;
}

export function parseOrderEditsFromLocalStorage(raw: string | null): {
  orderEdits: OrderDraftOrderEdits;
  savedAtMs: number;
  serverBase?: OrderDraftOrderEdits;
} {
  if (!raw?.trim()) return { orderEdits: {}, savedAtMs: 0 };
  try {
    const p = JSON.parse(raw) as OrderEditsLocalEnvelope & Record<string, unknown>;
    if (!p || typeof p !== "object") return { orderEdits: {}, savedAtMs: 0 };
    if (p.orderEdits && typeof p.orderEdits === "object") {
      return {
        orderEdits: normalizeOrderEditsObject(p.orderEdits),
        savedAtMs: parseSavedAtMs(p.savedAt),
        ...(p.serverBase && typeof p.serverBase === "object" ? { serverBase: normalizeOrderEditsObject(p.serverBase) } : {}),
      };
    }
    return { orderEdits: normalizeOrderEditsObject(p), savedAtMs: 0 };
  } catch {
    return { orderEdits: {}, savedAtMs: 0 };
  }
}

export function serializeOrderEditsForLocalStorage(orderEdits: OrderDraftOrderEdits, serverBase?: OrderDraftOrderEdits | null): string {
  return JSON.stringify({
    savedAt: new Date().toISOString(),
    orderEdits,
    ...(serverBase ? { serverBase: normalizeOrderEditsObject(serverBase) } : {}),
  } satisfies OrderEditsLocalEnvelope);
}

/**
 * Pasūtījuma meta lauki — ja pārlūkā ir `localStorage` ieraksts, tas ir patiesība (serveris tikai papildina tukšus).
 * 02.12: ja ierakstā ir `serverBase` - pa laukiem: lokāli nemainītie lauki ņem servera vērtību (fona darbs
 * varēja ierakstīt serverī, kamēr pasūtījums bija aizvērts), lokāli mainītie paliek.
 */
export function pickOrderEditsForHydration(
  serverDraft: Pick<OrderDraftState, "orderEdits"> | OrderDraftState | null | undefined,
  localRaw: string | null,
): OrderDraftOrderEdits {
  const local = parseOrderEditsFromLocalStorage(localRaw);
  const serverEdits = serverDraft?.orderEdits ?? {};

  if (localRaw?.trim()) {
    if (local.serverBase) {
      return rebaseLocalOrderEdits({ ...serverEdits, ...local.orderEdits }, local.serverBase, serverEdits).next;
    }
    return { ...serverEdits, ...local.orderEdits };
  }
  if (orderDraftHasOrderEdits(serverEdits)) return serverEdits;
  return {};
}

/**
 * Salīdzināma atslēga (fiksēta lauku secība) - vai orderEdits atšķiras no pēdējā servera stāvokļa.
 * FABLE v3: atverot pasūtījumu tika sūtīts PATCH ar nemainītiem laukiem, un katra izmaiņa sūtīja papildu
 * keepalive PATCH (apejot debounce) - paralēli pieprasījumi varēja ierasties nepareizā secībā.
 */
export function orderEditsPersistKey(orderEdits: OrderDraftOrderEdits | null | undefined): string {
  return JSON.stringify(normalizeOrderEditsObject(orderEdits ?? {}));
}

/** Vai šie orderEdits jāsūta serverim (atšķiras no pēdējā zināmā servera stāvokļa). */
export function orderEditsNeedServerPatch(
  orderEdits: OrderDraftOrderEdits | null | undefined,
  lastServerKey: string | null,
): boolean {
  return orderEditsPersistKey(orderEdits) !== lastServerKey;
}
