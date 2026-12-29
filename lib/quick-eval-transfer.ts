/**
 * Ātrā vērtējuma dati -> apmaksāts pasūtījums (tīras funkcijas, testējamas).
 * Noteikums: jau aizpildītu lauku NEKAD nepārraksta; cits auto (VIN nesakrīt) - nesaista.
 */
import type { OrderDraftOrderEdits } from "@/lib/admin-order-draft-types";
import { mergeCsddBlocks } from "@/lib/quick-eval-merge";
import { vehicleKey, vehicleKeys, vehiclesConflict } from "@/lib/quick-eval-match";
import { ltabBlockHasOnlyNoClaimTemplate } from "@/lib/ltab-auto-logic";
import { createDefaultSourceBlocks, type CsddFormFields, type WorkspaceSourceBlocks } from "@/lib/admin-source-blocks";
import { parseEcsddRawToCsdd } from "@/lib/vin-scan/ecsdd-facts";
import { canonicalizeListingUrl, isPlausibleListingUrl, isValidVin, normalizePlateNumber } from "@/lib/order-field-validation";
import type { QuickEvalDoc } from "@/lib/quick-eval-store";
import type { ListingPeekEntry } from "@/lib/listing-peek-store";

/** Vai ātrais vērtējums un pasūtījums ir viens auto: abās pusēs VIN/numurs zināms un nesakrīt = nav. */
export function quickEvalVehicleConflict(
  order: ReadonlyArray<string | null | undefined>,
  peek: Pick<ListingPeekEntry, "vin"> & { doc?: Pick<QuickEvalDoc, "vin" | "sourceBlocks"> | null },
): boolean {
  const peekKeys = vehicleKeys(peek.vin, peek.doc?.vin, peek.doc?.sourceBlocks.csdd.registrationNumber, peek.doc?.sourceBlocks.csdd.vin);
  return vehiclesConflict(vehicleKeys(...order), peekKeys);
}

/**
 * Pasūtījuma `orderEdits` lauki no ātrā vērtējuma - tikai tie, kas pasūtījumā vēl tukši (arī Stripe ievadē).
 * Atgriež tikai maināmos laukus; tukšs objekts = nekas nav jāraksta.
 */
export function orderEditsFromQuickEval(args: {
  prev: OrderDraftOrderEdits;
  /** Ko klients jau ievadījis pasūtot (Stripe metadati). */
  paid: { vin?: string | null; listingUrl?: string | null; licensePlate?: string | null };
  peek: Pick<ListingPeekEntry, "listingUrl" | "vin">;
  doc: Pick<QuickEvalDoc, "vin" | "sourceBlocks" | "summary"> | null;
  nowIso?: string;
}): OrderDraftOrderEdits {
  const out: OrderDraftOrderEdits = {};
  const { prev, paid, peek, doc } = args;
  const listing = canonicalizeListingUrl(peek.listingUrl ?? "");
  if (listing && isPlausibleListingUrl(listing) && !prev.listingUrl?.trim() && !paid.listingUrl?.trim()) out.listingUrl = listing;
  const vin = [peek.vin, doc?.vin, doc?.sourceBlocks.csdd.vin].map((v) => String(v ?? "").trim().toUpperCase()).find((v) => isValidVin(v)) ?? "";
  if (vin && !prev.vin?.trim() && !paid.vin?.trim()) out.vin = vin;
  const plate = normalizePlateNumber(doc?.sourceBlocks.csdd.registrationNumber ?? "");
  if (plate && !prev.licensePlate?.trim() && !paid.licensePlate?.trim() && vehicleKey(plate).length >= 4) out.licensePlate = plate;
  // Nila ar roku pievienotie signāli -> iekšējā piezīme (tikai adminā, nekad PDF vai klientam). Esošo piezīmi neaiztiek.
  const note = quickEvalNoteText(doc);
  if (note && !prev.adminNote?.text?.trim()) {
    out.adminNote = { text: note, color: "yellow", resolved: false, updatedAt: args.nowIso ?? new Date().toISOString() };
  }
  return out;
}

/** Ātrā vērtējuma ar roku pievienotie (atzīmētie) signāli kā īss iekšējais teksts; tukšs, ja tādu nav. */
export function quickEvalNoteText(doc: Pick<QuickEvalDoc, "summary"> | null): string {
  const lines = (doc?.summary?.signals?.manual ?? [])
    .filter((m) => m.checked && (m.title.trim() || m.text.trim()))
    .map((m) => [m.title.trim(), m.text.trim()].filter(Boolean).join(": "));
  return lines.length ? `Ātrais vērtējums: ${lines.join("; ")}`.slice(0, 1500) : "";
}

/** e.csdd teksts: ja tikai RAW bez parsētiem laukiem, parsē (tas pats parseris kā pasūtījumā) un aizpilda tikai tukšos laukus. */
export function csddWithParsedRaw(csdd: CsddFormFields): CsddFormFields {
  const raw = String(csdd.rawUnprocessedData ?? "").trim();
  if (!raw || (csdd.mileageHistory ?? []).length > 0 || (csdd.technicalInspectionHistory ?? []).length > 0) return csdd;
  return mergeCsddBlocks(csdd, parseEcsddRawToCsdd(raw));
}

/** LTAB blokā tikai automātikas «nav atlīdzību» šablons nav rokas teksts - jauno izziņu drīkst likt tā vietā. */
export function ltabAutoTemplateAsEmpty(blocks: WorkspaceSourceBlocks): WorkspaceSourceBlocks {
  return ltabBlockHasOnlyNoClaimTemplate(blocks.ltab) ? { ...blocks, ltab: createDefaultSourceBlocks().ltab } : blocks;
}
