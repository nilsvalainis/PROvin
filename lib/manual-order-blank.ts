/**
 * «+» izveido pasūtījumu, bet sarakstos tas parādās tikai pēc pirmās ievades (Nila lēmums 25.12).
 * Te ir tīrā pārbaude: vai melnrakstā ir kaut kas, ko cilvēks (vai ielase) ir ierakstījis.
 * Šaubu gadījumā atbilde ir «ir» - pasūtījums ar saturu nekad nedrīkst palikt paslēpts.
 */
import { mergeSourceBlocksWithDefaults } from "@/lib/admin-source-blocks";
import type { OrderDraftState } from "@/lib/admin-order-draft-types";

/** Skata iestatījumi, ko atvērta lapa saglabā pati, arī ja nekas nav ievadīts. */
const VIEW_ONLY_KEYS = new Set(["pdfVisibility", "pdfBannerInclude", "previewConfirmed", "id"]);

function differsFromDefault(value: unknown, def: unknown): boolean {
  if (value === null || value === undefined || value === "" || value === false) return false;
  if (typeof value === "string") return value.trim() !== "" && value !== def;
  if (Array.isArray(value)) return value.some((x, i) => differsFromDefault(x, Array.isArray(def) ? def[i] : undefined));
  if (typeof value === "object") {
    const d = def && typeof def === "object" ? (def as Record<string, unknown>) : {};
    return Object.entries(value).some(([k, v]) => !VIEW_ONLY_KEYS.has(k) && differsFromDefault(v, d[k]));
  }
  return value !== def;
}

export function orderDraftHasInput(draft: Partial<OrderDraftState> | null | undefined): boolean {
  if (!draft) return false;
  const { orderEdits, workspace, vinScan, autoIngest, vinPlateResolution, invoiceNumber, invoicePdfUrl, clientReportReadyAt, auditCompletedAt } = draft;
  if (vinScan || autoIngest || vinPlateResolution || invoiceNumber || invoicePdfUrl || clientReportReadyAt || auditCompletedAt) return true;
  if (differsFromDefault(orderEdits, {})) return true;
  return differsFromDefault(workspace, { sourceBlocks: mergeSourceBlocksWithDefaults({}) });
}
