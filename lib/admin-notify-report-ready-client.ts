"use client";

import type { EmailSignalRow } from "@/lib/email/dealer-email-signals";
import { uploadNotifyPortfolioBlobs } from "@/lib/admin-notify-upload-portfolio-client";
import type { ClientReportLang } from "@/lib/client-report-i18n";
import type { AuditSendPdfKind } from "@/lib/audits-send-message";

export async function isNotifyBlobUploadEnabled(): Promise<boolean> {
  const res = await fetch("/api/admin/notify-blob-upload", { credentials: "include" });
  if (!res.ok) return false;
  const j = (await res.json().catch(() => ({}))) as { enabled?: unknown };
  return j.enabled === true;
}

export function parseNotifyReportReadyResponse(res: Response, rawText: string): Record<string, unknown> {
  try {
    return rawText ? (JSON.parse(rawText) as Record<string, unknown>) : {};
  } catch {
    return {
      message:
        res.status === 413
          ? "Pieprasījums pārāk liels hostingam (413). Ja ir BLOB_READ_WRITE_TOKEN, lieli faili iet caur Blob; citādi samazini PDF vai sadali portfeli."
          : rawText.trim().slice(0, 400) || `HTTP ${res.status}`,
    };
  }
}

export async function postNotifyReportReadyMultipart(formData: FormData): Promise<{
  res: Response;
  rawText: string;
  data: Record<string, unknown>;
}> {
  const res = await fetch("/api/admin/notify-report-ready", {
    method: "POST",
    body: formData,
    credentials: "include",
  });
  const rawText = await res.text();
  return { res, rawText, data: parseNotifyReportReadyResponse(res, rawText) };
}

export type NotifyPortfolioUploadItem = {
  buffer: ArrayBuffer;
  name: string;
  mime: string;
  lastModified?: number;
};

export type NotifyReportReadyViaBlobInput = {
  sessionId: string;
  customerEmail?: string;
  uploads: NotifyPortfolioUploadItem[];
  extraAuditPdf?: File | null;
  includeGoogleReview?: boolean;
  lang?: ClientReportLang;
  /** "Sūtīt atskaiti": serverī izveidotais PDF un "Izpildīts" pēc sūtīšanas. */
  serverPdfPathname?: string;
  markComplete?: boolean;
  saveDropbox?: boolean;
  /** Admins apstiprina adresi, kas atšķiras no pasūtījumā saglabātās (pēc 409 recipient_mismatch). */
  confirmRecipientOverride?: boolean;
  /** Dīlera «Sūtīt klientam»: admina rediģēts temats + teksts. */
  customSubject?: string;
  customText?: string;
  /** Dīlera «Sūtīt klientam»: serveris ieraksta sūtījumu klienta saziņas žurnālā. */
  dealerSend?: { situation: string; offer: boolean; review: boolean; signals?: readonly EmailSignalRow[] };
  /** AUDITS «Sūtīt atskaiti» (jaunā forma): situācija, B2B diskrēts, konsultācijas bloks, PDF veids; serveris ieraksta žurnālā. */
  auditSend?: { situation: "ready" | "fixed"; b2b: boolean; consult: boolean; kind?: AuditSendPdfKind };
};

/** Augšupielādē failus uz Blob un atgriež `notify-report-ready` JSON ķermeni (to izmanto arī fona darbs). */
export async function buildNotifyReportReadyBody(input: NotifyReportReadyViaBlobInput): Promise<Record<string, unknown>> {
  const files: { blob: Blob; filename: string; mime: string }[] = [];
  for (const u of input.uploads) {
    files.push({
      blob: new Blob([u.buffer], { type: u.mime }),
      filename: u.name,
      mime: u.mime,
    });
  }
  const extra = input.extraAuditPdf;
  if (extra && extra.size > 0) {
    files.push({
      blob: extra,
      filename: extra.name || "PROVIN_AUDITS.pdf",
      mime: extra.type?.trim() || "application/pdf",
    });
  }
  const blobAttachments =
    files.length > 0
      ? await uploadNotifyPortfolioBlobs({ sessionId: input.sessionId, files })
      : [];
  return {
    sessionId: input.sessionId,
    ...(input.customerEmail?.trim() ? { customerEmail: input.customerEmail.trim() } : {}),
    ...(input.includeGoogleReview ? { includeGoogleReview: true } : {}),
    ...(input.lang && input.lang !== "lv" ? { lang: input.lang } : {}),
    blobAttachments,
    ...(input.serverPdfPathname ? { serverPdfPathname: input.serverPdfPathname } : {}),
    ...(input.markComplete ? { markComplete: true } : {}),
    // Bez servera PDF serveris `saveDropbox` neizmanto; fona darbā PDF pievieno vēlāk.
    ...(input.saveDropbox === false ? { saveDropbox: false } : {}),
    ...(input.confirmRecipientOverride ? { confirmRecipientOverride: true } : {}),
    ...(input.customSubject?.trim() && input.customText?.trim()
      ? { customSubject: input.customSubject.trim(), customText: input.customText.trim() }
      : {}),
    ...(input.dealerSend ? { dealerSend: input.dealerSend } : {}),
    ...(input.auditSend ? { auditSend: input.auditSend } : {}),
  };
}

/** Augšupielādē portfeli (un opcionālo papildu audita PDF) uz Blob, tad nosūta mazu JSON uz notify-report-ready. */
export async function postNotifyReportReadyViaBlob(
  input: NotifyReportReadyViaBlobInput,
): Promise<{ res: Response; rawText: string; data: Record<string, unknown> }> {
  const body = await buildNotifyReportReadyBody(input);
  const res = await fetch("/api/admin/notify-report-ready", {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const rawText = await res.text();
  return { res, rawText, data: parseNotifyReportReadyResponse(res, rawText) };
}
