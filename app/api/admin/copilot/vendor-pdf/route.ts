/**
 * Avota bloka PDF augšupielāde (AutoDNA / CarVertical / LTAB / CC VIN u.c.) - Copilot aģents.
 *
 * Atgriež strukturētās tabulu rindas un dīlera specifikācijas laukus. AutoDNA / CarVertical
 * gadījumā PDF teksts tiek ielikts arī AI konteksta laukā kā marķēts automātiskais bloks
 * (`upsertVendorPdfAiContext`): jaunāks tā paša avota PDF nomaina tikai šo bloku, operatora un
 * Copilot teksts paliek neskarts. RAW laukus šis ceļš neaizpilda.
 */
import { NextResponse } from "next/server";

import { getAdminSession } from "@/lib/admin-auth";
import type { WorkspaceSourceBlocks } from "@/lib/admin-source-blocks";
import { parseSourcePdfBlobRefs } from "@/lib/admin-source-pdf-blob-constants";
import { deleteSourcePdfBlobs, fetchSourcePdfsFromBlob } from "@/lib/admin-source-pdf-blob-fetch";
import { resolveApplySourceBlocks } from "@/lib/apply-source-blocks-server";
import { PDF_MAX_FILE_BYTES } from "@/lib/pdf-api-limits";
import { parseVendorPdfTarget, runVendorPdfParse } from "@/lib/vendor-pdf-parse-core";

/** Gemini lasījums (līdz 60 s) + Sonnet rezerve, ja `VENDOR_PDF_PRIMARY=gemini`. */
export const maxDuration = 300;
export const runtime = "nodejs";

const LOG_PREFIX = "[admin/copilot/vendor-pdf]";

function str(v: unknown): string {
  return typeof v === "string" ? v : "";
}

export async function POST(req: Request) {
  const ok = await getAdminSession();
  if (!ok) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  let form: FormData;
  try {
    form = await req.formData();
  } catch (e) {
    const detail = e instanceof Error ? e.message : "unknown";
    return NextResponse.json({ error: "payload_too_large", detail }, { status: 413 });
  }

  const sessionId = str(form.get("sessionId")).trim();
  if (!sessionId) return NextResponse.json({ error: "missing_session" }, { status: 400 });

  const targetRaw = str(form.get("target")).trim();
  if (!parseVendorPdfTarget(targetRaw)) {
    return NextResponse.json({ error: "invalid_target" }, { status: 400 });
  }

  // Lieli PDF nāk caur Vercel Blob (`fileUrls`), jo funkcijas pieprasījuma ķermenis ir ~4,5 MB.
  const blobRefs = parseSourcePdfBlobRefs(str(form.get("fileUrls")), 1);
  const file = form.get("file");
  if (blobRefs.length === 0) {
    if (!(file instanceof File) || file.size === 0) {
      return NextResponse.json({ error: "missing_file" }, { status: 400 });
    }
    const name = (file.name || "report.pdf").toLowerCase();
    const mime = (file.type || "").toLowerCase();
    if ((mime && !mime.includes("pdf")) || !name.endsWith(".pdf")) {
      return NextResponse.json({ error: "invalid_file_type", detail: "Tikai PDF" }, { status: 400 });
    }
    if (file.size > PDF_MAX_FILE_BYTES) {
      return NextResponse.json(
        { error: "file_too_large", detail: `Maks. ${Math.round(PDF_MAX_FILE_BYTES / (1024 * 1024))} MB` },
        { status: 413 },
      );
    }
  }

  let sourceBlocks: WorkspaceSourceBlocks;
  try {
    const raw = JSON.parse(str(form.get("sourceBlocks")) || "{}") as Partial<WorkspaceSourceBlocks>;
    // Bloks, kura pieprasījumā nav, nāk no saglabātā melnraksta - netiek iztukšots.
    sourceBlocks = await resolveApplySourceBlocks(sessionId, raw);
  } catch {
    return NextResponse.json({ error: "missing_source_blocks" }, { status: 400 });
  }

  let fileName: string;
  let buffer: ArrayBuffer;
  try {
    if (blobRefs.length > 0) {
      const [fetched] = await fetchSourcePdfsFromBlob(sessionId, blobRefs);
      if (!fetched) return NextResponse.json({ error: "missing_file" }, { status: 400 });
      fileName = fetched.fileName;
      buffer = fetched.buffer;
    } else {
      const f = file as File;
      fileName = f.name || "report.pdf";
      buffer = await f.arrayBuffer();
    }
  } catch (e) {
    const detail = e instanceof Error ? e.message : "unknown";
    console.error(`${LOG_PREFIX} blob_fetch_failed`, detail);
    await deleteSourcePdfBlobs(sessionId, blobRefs.map((r) => r.url));
    return NextResponse.json({ error: "blob_fetch_failed", detail }, { status: 502 });
  }

  try {
    const r = await runVendorPdfParse({ sessionId, targetRaw, fileName, buffer, sourceBlocks });
    return NextResponse.json(r.body, { status: r.status });
  } finally {
    await deleteSourcePdfBlobs(sessionId, blobRefs.map((r) => r.url));
  }
}
