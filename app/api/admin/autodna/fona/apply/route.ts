import { NextResponse } from "next/server";

import { getAdminSession } from "@/lib/admin-auth";
import { getAnthropicApiKeyFromEnv } from "@/lib/admin-ai";
import { assertAiAllowedForSession } from "@/lib/admin-ai-demo-guard";
import { applyCopilotActions } from "@/lib/admin-copilot-apply";
import type { CopilotSourceKey } from "@/lib/admin-copilot-types";
import { isSafeOrderDraftSessionId } from "@/lib/admin-order-draft-store";
import type { WorkspaceSourceBlocks } from "@/lib/admin-source-blocks";
import { resolveApplySourceBlocks } from "@/lib/apply-source-blocks-server";
import { markAutodnaAutoApplied } from "@/lib/autodna-auto";
import { readAutodnaAutoStatus, readAutodnaPdf } from "@/lib/autodna-auto-store";
import { runVendorPdfAgent } from "@/lib/copilot-vendor-pdf-agent";
import { getDropboxClient } from "@/lib/dropbox-client";
import { downloadOrderDropboxFile } from "@/lib/order-dropbox";
import { isInsideDropboxFolder } from "@/lib/iriss-autoparks-dropbox-path";
import { provOrdersDropboxRoot } from "@/lib/ltab-dropbox";
import { extractPdfTextDetailed } from "@/lib/pdf-text-extract-server";
import { upsertVendorPdfAiContext } from "@/lib/vendor-ai-context-fill";
import { extractAutodnaPreviousSearches } from "@/lib/autodna-previous-searches-pdf";
import { tryImportVendorArchivePhotosFromPdf } from "@/lib/vendor-archive-photos-import";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

/**
 * Admin: fonā saņemtā AutoDNA atskaite -> AutoDNA bloks. Tas pats ceļš kā manuālā PDF augšupielāde
 * (`/api/admin/copilot/vendor-pdf`): esošais AutoDNA parseris + Copilot darbības (sapludina, destruktīvās izlaiž -
 * ar roku labotus laukus nepārraksta) + PDF teksts AI konteksta marķētajā blokā. Atgriež tikai izmainītos blokus.
 */
export async function POST(req: Request) {
  if (!(await getAdminSession())) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  let body: Record<string, unknown> = {};
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "invalid_json" }, { status: 400 });
  }
  const sessionId = typeof body.sessionId === "string" ? body.sessionId.trim() : "";
  if (!isSafeOrderDraftSessionId(sessionId)) return NextResponse.json({ error: "invalid_session" }, { status: 400 });
  const status = await readAutodnaAutoStatus(sessionId);
  if (!status || status.state !== "ready" || !status.pdf) return NextResponse.json({ error: "no_result" }, { status: 409 });

  let bytes = status.pdf.blobPath ? await readAutodnaPdf(sessionId) : null;
  if (!bytes && status.pdf.dropboxPath && isInsideDropboxFolder(status.pdf.dropboxPath, provOrdersDropboxRoot())) {
    const client = getDropboxClient();
    if (client) {
      try {
        bytes = (await downloadOrderDropboxFile(client, sessionId, status.pdf.dropboxPath))?.bytes ?? null;
      } catch {
        bytes = null;
      }
    }
  }
  if (!bytes) return NextResponse.json({ error: "pdf_missing" }, { status: 404 });

  let sourceBlocks: WorkspaceSourceBlocks;
  try {
    // Bloks, kura pieprasījumā nav, nāk no saglabātā melnraksta - netiek iztukšots (sk. `resolveApplySourceBlocks`).
    sourceBlocks = await resolveApplySourceBlocks(sessionId, body.sourceBlocks);
  } catch {
    return NextResponse.json({ error: "missing_source_blocks" }, { status: 400 });
  }

  let useAi = Boolean(getAnthropicApiKeyFromEnv());
  if (useAi) {
    const guard = await assertAiAllowedForSession(sessionId);
    if (!guard.ok) useAi = false;
  }
  const buffer = bytes.slice().buffer;
  const fileName = status.pdf.name;
  try {
    const agent = await runVendorPdfAgent({ target: "autodna", fileName, buffer, sourceBlocks, useAi });
    const result = applyCopilotActions(sourceBlocks, agent.actions, { onlyAuto: false });
    const changedKeys: CopilotSourceKey[] = [...result.changedKeys];
    const extracted = await extractPdfTextDetailed(buffer, { fileName });
    const current = result.sourceBlocks.autodna;
    const filled = upsertVendorPdfAiContext(current, extracted.text ?? "", {
      sourceLabel: "AutoDNA",
      previousAutoTexts: [current.mileagePasteRaw],
    });
    if (filled !== current) {
      result.sourceBlocks = { ...result.sourceBlocks, autodna: filled };
      if (!changedKeys.includes("autodna")) changedKeys.push("autodna");
    }
    // «Iepriekšējie meklējumi» (IP maskēts, karte no PDF) -> klienta PDF kartīte.
    const searches = await extractAutodnaPreviousSearches(bytes, extracted.text ?? "");
    if (searches.length) {
      result.sourceBlocks = { ...result.sourceBlocks, autodna: { ...result.sourceBlocks.autodna, previousSearches: searches } };
      if (!changedKeys.includes("autodna")) changedKeys.push("autodna");
    }
    // Arhīva foto «Sludinājuma vēsturē» - tikai pirmajā automātiskajā ievietošanā; vēlāk ar pogu «Ielādēt arhīva foto».
    const archive = status.appliedAt
      ? null
      : await tryImportVendorArchivePhotosFromPdf({ sessionId, source: "autodna", pdfBytes: bytes, vin: status.vin, sourceBlocks: result.sourceBlocks, relayTimeoutMs: 90_000 });
    const next = await markAutodnaAutoApplied(sessionId);
    return NextResponse.json({
      ok: true,
      summary: agent.summary,
      notes: useAi ? agent.notes : [...agent.notes, "AI izlaists - izmantots tikai PDF teksta slānis."],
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
      status: next,
    });
  } catch (e) {
    console.error("[admin/autodna/fona/apply] failed", e instanceof Error ? e.message.slice(0, 200) : "unknown");
    return NextResponse.json({ error: "extraction_failed" }, { status: 502 });
  }
}
