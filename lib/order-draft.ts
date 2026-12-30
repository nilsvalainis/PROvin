/**
 * Pasūtījuma melnraksts sākumlapas hero formai (sessionStorage šajā cilnē):
 * pakete, VIN / numurzīme, sludinājuma saite un «Steidzami». E-pastu NEglabā.
 * Pēc atceltas apmaksas (`?atcelts=1`) un pārlūka «Atpakaļ» klients neievada visu no jauna;
 * pēc veiksmīgas apmaksas (`/paldies`) melnrakstu notīra.
 * Apakšējā josla (`WhatsAppFab`) lasa to pašu izvēli, lai sekotu klienta paketei.
 */
export type OrderDraftPlan = "audits" | "mini" | "dealer" | "koreaUsa";

export type OrderDraft = {
  plan: OrderDraftPlan;
  /** Klients pats izvēlējās paketi (nevis noklusējums). */
  chosen: boolean;
  vin: string;
  listingUrl: string;
  urgent: boolean;
};

export const ORDER_DRAFT_STORAGE_KEY = "provin-order-draft-v1";
export const ORDER_DRAFT_EVENT = "provin:order-draft";

const PLANS: readonly OrderDraftPlan[] = ["audits", "mini", "dealer", "koreaUsa"];

type StorageLike = Pick<Storage, "getItem" | "setItem" | "removeItem">;

function defaultStorage(): StorageLike | null {
  try {
    return typeof window === "undefined" ? null : window.sessionStorage;
  } catch {
    return null;
  }
}

/** Drošs parsētājs: svešs vai bojāts saturs = `null`. */
export function parseOrderDraft(raw: string | null | undefined): OrderDraft | null {
  if (!raw) return null;
  try {
    const o = JSON.parse(raw) as Partial<OrderDraft> | null;
    if (!o || typeof o !== "object") return null;
    if (!PLANS.includes(o.plan as OrderDraftPlan)) return null;
    return {
      plan: o.plan as OrderDraftPlan,
      chosen: o.chosen === true,
      vin: typeof o.vin === "string" ? o.vin.slice(0, 64) : "",
      listingUrl: typeof o.listingUrl === "string" ? o.listingUrl.slice(0, 600) : "",
      urgent: o.urgent === true,
    };
  } catch {
    return null;
  }
}

export function readOrderDraft(storage: StorageLike | null = defaultStorage()): OrderDraft | null {
  if (!storage) return null;
  try {
    return parseOrderDraft(storage.getItem(ORDER_DRAFT_STORAGE_KEY));
  } catch {
    return null;
  }
}

/** Vai melnrakstā ir kas saglabājams (tukšs un noklusēts = nekas). */
export function isOrderDraftWorthKeeping(d: OrderDraft): boolean {
  return d.chosen || d.vin.trim() !== "" || d.listingUrl.trim() !== "";
}

/** Saglabā (vai dzēš, ja nav ko glabāt) un paziņo apakšējai joslai. */
export function writeOrderDraft(d: OrderDraft, storage: StorageLike | null = defaultStorage()): void {
  if (storage) {
    try {
      if (isOrderDraftWorthKeeping(d)) storage.setItem(
          ORDER_DRAFT_STORAGE_KEY,
          JSON.stringify({ plan: d.plan, chosen: d.chosen, vin: d.vin, listingUrl: d.listingUrl, urgent: d.urgent }),
        );
      else storage.removeItem(ORDER_DRAFT_STORAGE_KEY);
    } catch {
      /* privātais režīms / pilna krātuve - forma darbojas arī bez saglabāšanas */
    }
  }
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent<OrderDraft>(ORDER_DRAFT_EVENT, { detail: d }));
  }
}

export function clearOrderDraft(storage: StorageLike | null = defaultStorage()): void {
  if (!storage) return;
  try {
    storage.removeItem(ORDER_DRAFT_STORAGE_KEY);
  } catch {
    /* nekas */
  }
}

/**
 * Vai apakšējā josla rāda dīlera datus: klienta izvēle; bez skaidras izvēles - hero noklusējums
 * (dīlera dati tikai Black Friday zīmola akcijā, citādi audits).
 */
export function orderBarShowsDealer(draft: Pick<OrderDraft, "plan" | "chosen"> | null, heroDefaultDealer: boolean): boolean {
  return draft && draft.chosen ? draft.plan === "dealer" : heroDefaultDealer;
}
