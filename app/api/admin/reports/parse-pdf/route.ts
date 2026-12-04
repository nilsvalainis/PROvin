/**
 * Admin: vēstures PDF → strukturēti dati.
 * Noklusējums: Claude Sonnet lasa pilnu PDF; lokālais parsers — fallback.
 */
import { NextResponse } from "next/server";

import { getAdminSession } from "@/lib/admin-auth";
import type { AutoRecordsPdfParseResult } from "@/lib/auto-records-pdf-parse";
import type { HistoryVendorPdfParseResult } from "@/lib/history-vendor-pdf-import";
import { PDF_AI_INLINE_MAX_BYTES, PDF_MAX_FILE_BYTES } from "@/lib/pdf-api-limits";
import { ingestSourcePdfFile, type SourcePdfIngestTarget } from "@/lib/pdf-source-ingest";
import { logPdfExtractResult } from "@/lib/pdf-text-extract-server";
import {
  autoRecordsParseHasData,
  csddParseHasData,
  vendorParseHasData,
  type CsddPdfParseResult,
} from "@/lib/source-pdf-ai-extract";

export const maxDuration = 120;
export const runtime = "nodejs";

const LOG_PREFIX = "[admin/reports/parse-pdf]";

const ALLOWED_TARGETS: SourcePdfIngestTarget[] = [
  "autodna",
  "carvertical",
  "ltab",
  "auto_records",
  "csdd",
  "citi_avoti",
];

function parseHasData(target: SourcePdfIngestTarget, result: unknown): boolean {
  if (target === "csdd") return csddParseHasData(result as CsddPdfParseResult);
  if (target === "auto_records") return autoRecordsParseHasData(result as AutoRecordsPdfParseResult);
  return vendorParseHasData(result as HistoryVendorPdfParseResult);
}

export async function POST(req: Request) {
  const ok = await getAdminSession();
  if (!ok) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  let form: FormData;
  try {
    form = await req.formData();
  } catch (e) {
    const msg = e instanceof Error ? e.message : "unknown";
    console.error(`${LOG_PREFIX} formData_failed`, msg);
    return NextResponse.json(
      {
        error: "payload_too_large",
        detail: "Augšupielāde pārāk liela. Samazini PDF izmēru.",
      },
      { status: 413 },
    );
  }

  const file = form.get("file");
  if (!file || !(file instanceof File)) {
    return NextResponse.json({ error: "missing_file" }, { status: 400 });
  }

  if (file.size <= 0) {
    return NextResponse.json({ error: "empty_file" }, { status: 400 });
  }

  if (file.size > PDF_MAX_FILE_BYTES) {
    return NextResponse.json(
      { error: "file_too_large", detail: `Maks. ${Math.round(PDF_MAX_FILE_BYTES / (1024 * 1024))} MB` },
      { status: 413 },
    );
  }

  const mime = (file.type || "").toLowerCase();
  const name = (file.name || "").toLowerCase();
  if (mime && mime !== "application/pdf" && !mime.includes("pdf")) {
    return NextResponse.json({ error: "invalid_file_type", detail: "Tikai PDF datnes" }, { status: 400 });
  }
  if (name && !name.endsWith(".pdf")) {
    return NextResponse.json({ error: "invalid_file_type", detail: "Faila paplašinājumam jābūt .pdf" }, { status: 400 });
  }

  const targetRaw = String(form.get("target") ?? "auto_records").trim().toLowerCase();
  const target: SourcePdfIngestTarget = ALLOWED_TARGETS.includes(targetRaw as SourcePdfIngestTarget)
    ? (targetRaw as SourcePdfIngestTarget)
    : "auto_records";

  try {
    const buffer = await file.arrayBuffer();
    const { result, extract, plan, planReason } = await ingestSourcePdfFile({
      target,
      buffer,
      fileName: file.name,
    });
    logPdfExtractResult(LOG_PREFIX, extract);

    if (!parseHasData(target, result)) {
      return NextResponse.json(
        {
          error: "extraction_failed",
          detail: "Neizdevās izvilkt datus no PDF — pārbaudi avotu vai mēģini vēlreiz.",
          meta: { engine: plan, planReason, textBackend: extract.backend },
          stage: extract.stage,
        },
        { status: 502 },
      );
    }

    console.info(`${LOG_PREFIX} ok`, {
      fileName: file.name,
      target,
      plan,
      planReason,
      backend: extract.backend,
    });

    if (target === "csdd") {
      const csdd = result as CsddPdfParseResult;
      return NextResponse.json({
        ok: true,
        fileName: file.name,
        target: "csdd",
        rawUnprocessedData: csdd.rawUnprocessedData,
        fields: csdd.fields,
        warnings: csdd.warnings,
        meta: {
          ...csdd.meta,
          engine: plan,
          planReason,
          textBackend: extract.backend,
        },
      });
    }

    const vendorOrAuto = result as HistoryVendorPdfParseResult | AutoRecordsPdfParseResult;
    return NextResponse.json({
      ok: true,
      fileName: file.name,
      target,
      ...vendorOrAuto,
      meta: {
        ...vendorOrAuto.meta,
        engine: plan,
        planReason,
        textBackend: extract.backend,
      },
    });
  } catch (e) {
    const msg = e instanceof Error ? e.message : "unknown";
    console.error(`${LOG_PREFIX} failed`, { fileName: file.name, target, msg });
    if (msg === "missing_ai_key") {
      return NextResponse.json({ error: "missing_ai_key" }, { status: 503 });
    }
    if (msg === "pdf_too_large_for_ai") {
      return NextResponse.json(
        {
          error: "file_too_large",
          detail: `PDF pārāk liels AI inline analīzei (maks. ~${Math.round(PDF_AI_INLINE_MAX_BYTES / (1024 * 1024))} MB).`,
        },
        { status: 413 },
      );
    }
    if (msg === "ai_invalid_json") {
      return NextResponse.json(
        { error: "extraction_failed", detail: "AI atgrieza nevalīdu JSON." },
        { status: 502 },
      );
    }
    return NextResponse.json(
      { error: "parse_failed", detail: "Neizdevās apstrādāt PDF. Pārbaudi avotu vai mēģini vēlreiz." },
      { status: 500 },
    );
  }
}
