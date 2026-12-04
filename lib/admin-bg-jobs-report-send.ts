/**
 * Fona darba veids `report_send`: atskaites PDF (serverī, Chromium) + nosūtīšana klientam.
 * Tīrā daļa (validācija, satura atslēga) - bez servera atkarībām, testējama.
 */

import { createHash } from "crypto";
import { isReportPdfPathname, safeReportPdfFilename } from "@/lib/report-pdf-constants";

export const REPORT_SEND_JOB_TYPE = "report_send";

export type ReportSendJobInput = {
  /** Pārlūkā izveidotais atskaites HTML (privāts Blob), ja PDF vēl nav. */
  htmlPathname?: string;
  /** Gatavais servera PDF (ja admins to jau atvēra/pārbaudīja) vai pēc renderēšanas. */
  pdfPathname?: string;
  filename: string;
  /** `POST /api/admin/notify-report-ready` ķermenis bez `sessionId` un `serverPdfPathname`. */
  notify: Record<string, unknown>;
};

/** Lauki, kas nosaka «saturu» (dubultsūtīšanas aizsardzībai). */
export type ReportSendContentFields = {
  customerEmail?: unknown;
  customSubject?: unknown;
  customText?: unknown;
  lang?: unknown;
  dealerSend?: unknown;
  auditSend?: unknown;
  attachmentNames?: readonly string[];
};

function str(v: unknown): string {
  return typeof v === "string" ? v.trim() : "";
}

export function reportSendContentKey(f: ReportSendContentFields): string {
  const audit = f.auditSend && typeof f.auditSend === "object" ? (f.auditSend as Record<string, unknown>) : null;
  const payload = {
    to: str(f.customerEmail).toLowerCase(),
    s: str(f.customSubject),
    t: str(f.customText).replace(/\s+/g, " "),
    lang: str(f.lang) || "lv",
    flow: f.dealerSend ? "dealer" : audit ? "audit" : "other",
    kind: audit ? str(audit.kind) : "",
    files: [...(f.attachmentNames ?? [])].map((n) => n.trim()).sort(),
  };
  return createHash("sha256").update(JSON.stringify(payload)).digest("hex").slice(0, 32);
}

export function reportSendAttachmentNames(notify: Record<string, unknown>): string[] {
  const list = Array.isArray(notify.blobAttachments) ? notify.blobAttachments : [];
  return list
    .map((x) => (x && typeof x === "object" ? str((x as Record<string, unknown>).filename) : ""))
    .filter(Boolean);
}

export function parseReportSendJobInput(
  sessionId: string,
  raw: unknown,
): { ok: true; input: ReportSendJobInput } | { ok: false; error: string } {
  if (!raw || typeof raw !== "object") return { ok: false, error: "invalid_input" };
  const r = raw as Record<string, unknown>;
  const htmlPathname = str(r.htmlPathname);
  const pdfPathname = str(r.pdfPathname);
  if (!str(r.filename)) return { ok: false, error: "missing_filename" };
  const filename = safeReportPdfFilename(str(r.filename));
  if (pdfPathname) {
    if (!isReportPdfPathname(sessionId, pdfPathname, ".pdf")) return { ok: false, error: "invalid_pdf_path" };
  } else if (!htmlPathname || !isReportPdfPathname(sessionId, htmlPathname, ".html")) {
    return { ok: false, error: "invalid_html_path" };
  }
  if (!r.notify || typeof r.notify !== "object" || Array.isArray(r.notify)) return { ok: false, error: "invalid_notify" };
  // Šos laukus nosaka darbs, nevis klients.
  const { sessionId: _s, serverPdfPathname: _p, ...notify } = r.notify as Record<string, unknown>;
  void _s;
  void _p;
  return {
    ok: true,
    input: { ...(pdfPathname ? { pdfPathname } : { htmlPathname }), filename, notify },
  };
}
