/**
 * Avota bloka PDF augšupielāde (AutoDNA / CarVertical / LTAB / CC VIN u.c.) - Copilot aģents.
 *
 * Atgriež strukturētās tabulu rindas un dīlera specifikācijas laukus. AutoDNA / CarVertical
 * gadījumā PDF teksts tiek ielikts arī AI konteksta laukā kā marķēts automātiskais bloks
 * (`upsertVendorPdfAiContext`): jaunāks tā paša avota PDF nomaina tikai šo bloku, operatora un
 * Copilot teksts paliek neskarts. RAW laukus šis ceļš neaizpilda.
 */
import { createHash } from "node:crypto";

import { NextResponse } from "next/server";

import { getAdminSession } from "@/lib/admin-auth";
import { getAnthropicApiKeyFromEnv } from "@/lib/admin-ai";
import { assertAiAllowedForSession } from "@/lib/admin-ai-demo-guard";
import { ensureDealerServiceWorksLatvian } from "@/lib/admin-ai-oneauto-translate";
import { applyCopilotActions } from "@/lib/admin-copilot-apply";
import type { CopilotAction, CopilotSourceKey } from "@/lib/admin-copilot-types";
import { mergeSourceBlocksWithDefaults, type WorkspaceSourceBlocks } from "@/lib/admin-source-blocks";
import { parseSourcePdfBlobRefs } from "@/lib/admin-source-pdf-blob-constants";
import { deleteSourcePdfBlobs, fetchSourcePdfsFromBlob } from "@/lib/admin-source-pdf-blob-fetch";
import { runCcVinPdfAgent, runLtabPdfAgent, runVendorPdfAgent } from "@/lib/copilot-vendor-pdf-agent";
import { applyFinnikReportToBlock } from "@/lib/finnik-report-parse";
import { applyCarfaxReportToBlock } from "@/lib/carfax-report";
import { looksLikeCarfaxReport } from "@/lib/carfax-report-parse";
import { looksLikeCarfaxUsReport, mergeCarfaxUsServiceWorks } from "@/lib/carfax-us-report-parse";
import { saveCarfaxOriginalPdf } from "@/lib/carfax-pdf-store";
import { applyTraficomReportToBlock } from "@/lib/traficom-report-parse";
import { extractPdfTextDetailed } from "@/lib/pdf-text-extract-server";
import { PDF_AI_INLINE_MAX_BYTES, PDF_MAX_FILE_BYTES } from "@/lib/pdf-api-limits";
import { upsertVendorPdfAiContext } from "@/lib/vendor-ai-context-fill";
import { extractAutodnaPreviousSearches } from "@/lib/autodna-previous-searches-pdf";
import { tryImportVendorArchivePhotosFromPdf, type VendorArchiveImportResult } from "@/lib/vendor-archive-photos-import";
import type { VendorReportVendor } from "@/lib/vendor-report-extract";

/** Gemini lasījums (līdz 60 s) + Sonnet rezerve, ja `VENDOR_PDF_PRIMARY=gemini`. */
export const maxDuration = 300;
export const runtime = "nodejs";

const LOG_PREFIX = "[admin/copilot/vendor-pdf]";

function str(v: unknown): string {
  return typeof v === "string" ? v : "";
}

/**
 * Nils 03.12: dīlera darbi latviski automātiski arī PDF ielasē (kā OneAuto / CheckThisReg ielasē).
 * Kļūda vai AI liegums ielasi neatceļ - rindas paliek kā ir, admin blokā tulkojums tiek mēģināts vēlreiz.
 */
async function dealerWorksToLatvian(
  sessionId: string,
  block: WorkspaceSourceBlocks["auto_records"],
): Promise<WorkspaceSourceBlocks["auto_records"]> {
  try {
    const guard = await assertAiAllowedForSession(sessionId);
    if (!guard.ok) return block;
    const r = await ensureDealerServiceWorksLatvian({
      serviceWorks: block.serviceWorks ?? [],
      originalTimeline: block.oneautoIngest?.serviceTimelineOriginal ?? [],
    });
    return r.translatedCount > 0 ? { ...block, serviceWorks: r.serviceWorks } : block;
  } catch (e) {
    console.warn(`${LOG_PREFIX} dealer_works_lv`, e instanceof Error ? e.message : e);
    return block;
  }
}

function describeAction(a: CopilotAction): string {
  if (a.type === "upsert_mileage") {
    return `nobraukums ${a.date} · ${a.odometer} km · ${a.country || "—"}`;
  }
  if (a.type === "upsert_incident") {
    return `negadījums ${a.date} · ${a.lossAmount} · ${a.country || "—"}`;
  }
  if (a.type === "set_dealer_vehicle_info") {
    const parts = [
      Object.keys(a.vehicleInfo).length > 0 ? Object.keys(a.vehicleInfo).join(", ") : "",
      a.equipment && a.equipment.length > 0 ? `komplektācija (${a.equipment.length})` : "",
    ].filter(Boolean);
    return `dīlera dati: ${parts.join(" · ")}`;
  }
  if (a.type === "set_service_history") {
    const lines = a.text.trim().split(/\n+/).filter(Boolean).length;
    return `servisa vēsture (${lines} apkopes)`;
  }
  if (a.type === "upsert_service_work") {
    const place = a.location.trim() ? ` · ${a.location.slice(0, 40)}` : "";
    return `apkope ${a.date} · ${a.odometer || "—"} km${place} · ${a.works.slice(0, 60)}`;
  }
  if (a.type === "set_ltab_certificate") {
    const n = a.certificate.claims.length;
    return `LTAB izziņa · ${n} CSNg ${n === 1 ? "ieraksts" : "ieraksti"}`;
  }
  return a.type;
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
  const isLtab = targetRaw === "ltab";
  const isCcVin = targetRaw === "cc_vin";
  const isFinnik = targetRaw === "finnik";
  const isTraficomFi = targetRaw === "traficom_fi";
  // CARFAX: deterministisks parsētājs pa sadaļām (bez AI) + oriģinālais PDF pasūtījumā.
  const isCarfax = targetRaw === "carfax";
  // `auto_records` blokā gaidām oficiālā dīlera / rūpnīcas izdruku (BMW portāls, auto-records.com).
  const target: VendorReportVendor | null = isLtab || isCcVin || isFinnik || isTraficomFi || isCarfax
    ? null
    : targetRaw === "autodna" || targetRaw === "carvertical"
      ? targetRaw
      : targetRaw === "auto_records" || targetRaw === "dealer"
        ? "dealer"
        : null;
  if (!isLtab && !isCcVin && !isFinnik && !isTraficomFi && !isCarfax && !target) {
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
    sourceBlocks = mergeSourceBlocksWithDefaults(raw);
  } catch {
    return NextResponse.json({ error: "missing_source_blocks" }, { status: 400 });
  }

  // Oficiālā dīlera un vēstures atskaišu teksta slānis tiek nolasīts lokāli, tāpēc AI
  // nepieejamība nav iemesls atteikt augšupielādi — tā kļūst par kļūdu tikai tad, ja lokālais
  // parseris no šī PDF neizvelk nevienu ierakstu.
  let aiBlocked: { error: string; detail?: string } | null = null;
  if (!isLtab && !isCcVin && !isFinnik && !isTraficomFi && !isCarfax) {
    if (!getAnthropicApiKeyFromEnv()) {
      aiBlocked = { error: "missing_ai_key", detail: "Serverī nav ANTHROPIC_API_KEY" };
    } else {
      const guard = await assertAiAllowedForSession(sessionId);
      if (!guard.ok) aiBlocked = { error: guard.error, ...(guard.detail ? { detail: guard.detail } : {}) };
    }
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

  if (buffer.byteLength > PDF_AI_INLINE_MAX_BYTES) {
    await deleteSourcePdfBlobs(sessionId, blobRefs.map((r) => r.url));
    return NextResponse.json(
      {
        error: "file_too_large",
        detail: `Pārāk liels AI inline (maks. ~${Math.round(PDF_AI_INLINE_MAX_BYTES / (1024 * 1024))} MB)`,
      },
      { status: 413 },
    );
  }

  try {
    if (isCarfax) {
      const extracted = await extractPdfTextDetailed(buffer, { fileName });
      const applied = applyCarfaxReportToBlock(sourceBlocks.carfax, extracted.text ?? "");
      if (!applied) {
        return NextResponse.json(
          { error: "extraction_failed", detail: "PDF nav CARFAX atskaite vai teksta slānis ir tukšs." },
          { status: 422 },
        );
      }
      const isUs = applied.report.market === "us";
      const saved = await saveCarfaxOriginalPdf({
        sessionId,
        bytes: new Uint8Array(buffer),
        vin: applied.report.vin,
        csdd: sourceBlocks.csdd,
        market: isUs ? "us" : "eu",
      });
      // md5 - lai tas pats PDF no pasta (`/api/carfax/pdf-inbox`) netiek ielikts otrreiz.
      const md5 = createHash("md5").update(new Uint8Array(buffer)).digest("hex");
      const slot = isUs ? "usReport" : "report";
      const block = saved.meta
        ? { ...applied.block, [slot]: { ...applied.report, pdf: { ...saved.meta, md5, via: "upload" as const } } }
        : applied.block;
      // CARFAX ASV servisa ieraksti → dīlera dati (servisa un remontu vēsture), kā citām ASV apkopēm.
      const us = isUs && applied.usRecords ? mergeCarfaxUsServiceWorks(sourceBlocks.auto_records.serviceWorks ?? [], applied.usRecords) : null;
      const patched: Partial<WorkspaceSourceBlocks> = { carfax: block };
      const changedKeys: CopilotSourceKey[] = ["carfax"];
      const appliedLines = [applied.summary];
      if (us && us.added > 0) {
        patched.auto_records = await dealerWorksToLatvian(sessionId, { ...sourceBlocks.auto_records, serviceWorks: us.rows });
        changedKeys.push("auto_records");
        appliedLines.push(`Dīlera dati: ${us.added} ASV apkopes`);
      }
      return NextResponse.json({
        ok: true,
        vendor: "carfax",
        summary: [applied.summary, us && us.added > 0 ? `dīlera datos +${us.added} ASV apkopes` : ""].filter(Boolean).join("; "),
        notes: saved.notes,
        applied: appliedLines,
        skipped: [],
        patchedSourceBlocks: patched,
        changedKeys,
      });
    }

    if (isFinnik) {
      const extracted = await extractPdfTextDetailed(buffer, { fileName });
      const applied = applyFinnikReportToBlock(sourceBlocks.finnik, extracted.text ?? "");
      if (!applied) {
        return NextResponse.json(
          { error: "extraction_failed", detail: "PDF nav Finnik / RDW atskaite vai teksta slānis ir tukšs." },
          { status: 422 },
        );
      }
      return NextResponse.json({
        ok: true,
        vendor: "finnik",
        summary: applied.summary,
        notes: [],
        applied: [applied.summary],
        skipped: [],
        patchedSourceBlocks: { finnik: applied.block },
        changedKeys: ["finnik"] satisfies CopilotSourceKey[],
      });
    }

    if (isTraficomFi) {
      const extracted = await extractPdfTextDetailed(buffer, { fileName });
      const applied = applyTraficomReportToBlock(sourceBlocks.traficom_fi, extracted.text ?? "");
      if (!applied) {
        return NextResponse.json(
          { error: "extraction_failed", detail: "PDF nav Traficom / Somijas reģistra atskaite vai teksta slānis ir tukšs." },
          { status: 422 },
        );
      }
      return NextResponse.json({
        ok: true,
        vendor: "traficom_fi",
        summary: applied.summary,
        notes: [],
        applied: [applied.summary],
        skipped: [],
        patchedSourceBlocks: { traficom_fi: applied.block },
        changedKeys: ["traficom_fi"] satisfies CopilotSourceKey[],
      });
    }

    if (isCcVin) {
      const agent = await runCcVinPdfAgent({
        fileName,
        buffer,
        previous: sourceBlocks.cc_vin,
      });
      if (!agent.block) {
        return NextResponse.json({ error: "extraction_failed", detail: agent.summary }, { status: 422 });
      }
      const changedKeys: CopilotSourceKey[] = ["cc_vin"];
      console.info(`${LOG_PREFIX} ok`, {
        sessionId: sessionId.slice(0, 12),
        target: "cc_vin",
        rows: agent.rows,
      });
      return NextResponse.json({
        ok: true,
        vendor: "cc_vin",
        summary: agent.summary,
        notes: agent.notes,
        applied: [`${agent.rows} vēstures ieraksti`],
        skipped: [],
        patchedSourceBlocks: { cc_vin: agent.block },
        changedKeys,
      });
    }

    if (isLtab) {
      const agent = await runLtabPdfAgent({ fileName, buffer });
      if (agent.actions.length === 0) {
        return NextResponse.json(
          { error: "extraction_failed", detail: agent.summary },
          { status: 422 },
        );
      }
      const result = applyCopilotActions(sourceBlocks, agent.actions, { onlyAuto: false });
      const changedKeys: CopilotSourceKey[] = result.changedKeys;
      console.info(`${LOG_PREFIX} ok`, {
        sessionId: sessionId.slice(0, 12),
        target: "ltab",
        actions: agent.actions.length,
        applied: result.applied.length,
        changedKeys,
      });
      return NextResponse.json({
        ok: true,
        vendor: "ltab",
        summary: agent.summary,
        notes: agent.notes,
        applied: result.applied.map(describeAction),
        skipped: result.skipped.map((s) => ({ label: describeAction(s.action), reason: s.reason })),
        patchedSourceBlocks: Object.fromEntries(changedKeys.map((k) => [k, result.sourceBlocks[k]])),
        changedKeys,
      });
    }

    if (target === "autodna" || target === "carvertical") {
      // CARFAX ir patstāvīgs avots - tā PDF nekad nenonāk AutoDNA / CarVertical blokā.
      const probe = await extractPdfTextDetailed(buffer, { fileName });
      if (looksLikeCarfaxReport(probe.text ?? "") || looksLikeCarfaxUsReport(probe.text ?? "")) {
        return NextResponse.json(
          { error: "wrong_source", detail: "Šis ir CARFAX PDF - augšupielādē to CARFAX blokā." },
          { status: 422 },
        );
      }
    }

    const agent = await runVendorPdfAgent({
      target: target!,
      fileName,
      buffer,
      sourceBlocks,
      useAi: !aiBlocked,
    });

    if (agent.actions.length === 0 && aiBlocked) {
      const reason = aiBlocked.detail ?? aiBlocked.error;
      return NextResponse.json(
        {
          error: aiBlocked.error,
          detail: `PDF teksta slānis nedeva nevienu ierakstu, un AI nav pieejams (${reason})`,
        },
        { status: 503 },
      );
    }

    const result = applyCopilotActions(sourceBlocks, agent.actions, { onlyAuto: false });
    const changedKeys: CopilotSourceKey[] = result.changedKeys;
    if (!aiBlocked && changedKeys.includes("auto_records")) {
      result.sourceBlocks = {
        ...result.sourceBlocks,
        auto_records: await dealerWorksToLatvian(sessionId, result.sourceBlocks.auto_records),
      };
    }
    let archive: VendorArchiveImportResult | null = null;
    if (target === "autodna" || target === "carvertical") {
      // Arhīva foto -> «Sludinājuma vēsture» (dedup; jau esošās bildes izlaiž).
      archive = await tryImportVendorArchivePhotosFromPdf({
        sessionId,
        source: target,
        pdfBytes: new Uint8Array(buffer),
        sourceBlocks: result.sourceBlocks,
      });
      const extracted = await extractPdfTextDetailed(buffer, { fileName });
      const current = result.sourceBlocks[target];
      const filled = upsertVendorPdfAiContext(current, extracted.text ?? "", {
        sourceLabel: target === "carvertical" ? "CarVertical" : "AutoDNA",
        previousAutoTexts: [current.mileagePasteRaw],
      });
      if (filled !== current) {
        result.sourceBlocks = { ...result.sourceBlocks, [target]: filled };
        if (!changedKeys.includes(target)) changedKeys.push(target);
      }
      if (target === "autodna") {
        // «Iepriekšējie meklējumi» (IP maskēts, karte no PDF) -> klienta PDF kartīte.
        const searches = await extractAutodnaPreviousSearches(new Uint8Array(buffer), extracted.text ?? "");
        if (searches.length) {
          result.sourceBlocks = { ...result.sourceBlocks, autodna: { ...result.sourceBlocks.autodna, previousSearches: searches } };
          if (!changedKeys.includes("autodna")) changedKeys.push("autodna");
        }
      }
    }
    const notes = aiBlocked
      ? [
          ...agent.notes,
          `AI izlaists (${aiBlocked.detail ?? aiBlocked.error}) — izmantots tikai PDF teksta slānis.`,
        ]
      : agent.notes;

    console.info(`${LOG_PREFIX} ok`, {
      sessionId: sessionId.slice(0, 12),
      target,
      vendor: agent.vendor,
      actions: agent.actions.length,
      applied: result.applied.length,
      changedKeys,
    });

    return NextResponse.json({
      ok: true,
      vendor: agent.vendor,
      summary: agent.summary,
      notes,
      applied: result.applied.map(describeAction),
      skipped: result.skipped.map((s) => ({ label: describeAction(s.action), reason: s.reason })),
      patchedSourceBlocks: {
        ...Object.fromEntries(changedKeys.map((k) => [k, result.sourceBlocks[k]])),
        ...(archive?.changed ? { tirgus: archive.tirgus } : {}),
        ...(archive?.listingAnalysis ? { listing_analysis: archive.listingAnalysis } : {}),
      },
      changedKeys: [
        ...changedKeys,
        ...(archive?.changed ? ["tirgus" as const] : []),
        ...(archive?.listingAnalysis ? ["listing_analysis" as const] : []),
      ],
      ...(archive ? { archivePhotos: { added: archive.added, duplicates: archive.duplicates, notes: archive.notes } } : {}),
    });
  } catch (e) {
    const detail = e instanceof Error ? e.message : "unknown";
    console.error(`${LOG_PREFIX} failed`, detail);
    if (detail === "missing_ai_key") {
      return NextResponse.json({ error: "missing_ai_key" }, { status: 503 });
    }
    return NextResponse.json({ error: "extraction_failed", detail }, { status: 502 });
  } finally {
    await deleteSourcePdfBlobs(sessionId, blobRefs.map((r) => r.url));
  }
}
