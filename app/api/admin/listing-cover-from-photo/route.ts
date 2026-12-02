import { NextResponse } from "next/server";

import { getAdminSession } from "@/lib/admin-auth";
import { readAsvPhotoJpeg } from "@/lib/admin-asv-photo-store";
import { readAutoRecordsPhotoJpeg } from "@/lib/admin-auto-records-photo-store";
import { readCcVinPhotoJpeg } from "@/lib/admin-cc-vin-photo-store";
import { readIncidentPhotoJpeg } from "@/lib/admin-incident-photo-store";
import {
  makeListingAnalysisPhotoId,
  readListingAnalysisPhotoJpeg,
  writeListingAnalysisPhotoJpeg,
} from "@/lib/admin-listing-analysis-photo-store";
import { isSafeOrderDraftSessionId, readOrderDraft } from "@/lib/admin-order-draft-store";
import { readSourceBlockPhotoJpeg } from "@/lib/admin-source-block-photo-store";
import { mergeSourceBlocksWithDefaults } from "@/lib/admin-source-blocks";
import { listingCoverSourceStore } from "@/lib/listing-cover-photo";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

/**
 * «Titulbilde» poga: nokopē jebkuras pasūtījuma galerijas bildi sludinājuma krātuvē (jauns `la_ph_` id).
 * Avota bilde paliek savā vietā; `coverPhoto` saglabā klients (tas pats ceļš kā «PDF augšas bilde»).
 * Body: { sessionId, photoId } -> { id }.
 */
export async function POST(req: Request) {
  if (!(await getAdminSession())) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const sessionId = typeof body.sessionId === "string" ? body.sessionId.trim() : "";
  const photoId = typeof body.photoId === "string" ? body.photoId.trim() : "";
  if (!isSafeOrderDraftSessionId(sessionId)) return NextResponse.json({ error: "invalid_session" }, { status: 400 });
  const store = listingCoverSourceStore(photoId);
  if (!store) return NextResponse.json({ error: "invalid_photo" }, { status: 400 });

  let buf: Buffer | null = null;
  if (store === "cc_vin") {
    // Izsoļu arhīvs: ja blokā ieslēgta ūdenszīmju aizklāšana, titulbildei tāpat kā PDF.
    const draft = await readOrderDraft(sessionId).catch(() => null);
    const cover = mergeSourceBlocksWithDefaults(draft?.workspace?.sourceBlocks ?? {}).cc_vin?.hidePhotoWatermarks === true;
    buf = await readCcVinPhotoJpeg(sessionId, photoId, { coverWatermark: cover });
  } else if (store === "source_block") buf = await readSourceBlockPhotoJpeg(sessionId, photoId);
  else if (store === "auto_records") buf = await readAutoRecordsPhotoJpeg(sessionId, photoId);
  else if (store === "asv") buf = await readAsvPhotoJpeg(sessionId, photoId);
  else if (store === "incident") buf = await readIncidentPhotoJpeg(sessionId, photoId);
  else buf = await readListingAnalysisPhotoJpeg(sessionId, photoId);
  if (!buf) return NextResponse.json({ error: "photo_not_found" }, { status: 404 });

  const id = makeListingAnalysisPhotoId();
  try {
    await writeListingAnalysisPhotoJpeg(sessionId, id, buf);
  } catch (e) {
    console.error("[listing-cover-from-photo] write failed", e instanceof Error ? e.message.slice(0, 120) : "unknown");
    return NextResponse.json({ error: "store_failed" }, { status: 503 });
  }
  return NextResponse.json({ id });
}
