/**
 * Patvaļīgs fails pasūtījuma Dropbox mapē (02.12: piem. CARFAX ASV PDF vai cits dokuments, ko sistēma
 * pati nesaglabā). Dokuments - mapes saknē; bilde - apakšmapē «Foto - <avots> <datums>» (Nils 27.11).
 *
 * POST multipart: sessionId, file (līdz ~3 MB tieši) vai fileUrls (lielāks PDF caur Vercel Blob, kā avotu PDF),
 * photoSource (neobligāts, bilžu mapes nosaukumam).
 */
import { NextResponse } from "next/server";

import { getAdminSession } from "@/lib/admin-auth";
import { isSafeOrderDraftSessionId } from "@/lib/admin-order-draft-store";
import { parseSourcePdfBlobRefs } from "@/lib/admin-source-pdf-blob-constants";
import { deleteSourcePdfBlobs, fetchSourcePdfsFromBlob } from "@/lib/admin-source-pdf-blob-fetch";
import { recordOrderWorkspaceStaffAudit } from "@/lib/admin-order-workspace-staff-audit";
import { saveOrderUploadToDropbox } from "@/lib/order-documents-dropbox";
import { PDF_MAX_FILE_BYTES } from "@/lib/pdf-api-limits";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 120;

/** Tiešās augšupielādes griesti (Vercel funkcijas ķermenis ~4,5 MB). */
const DIRECT_MAX_BYTES = 4 * 1024 * 1024;

function bad(error: string, status: number, detail?: string) {
  return NextResponse.json({ error, ...(detail ? { detail } : {}) }, { status });
}

export async function POST(req: Request) {
  if (!(await getAdminSession())) return bad("unauthorized", 401);
  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return bad("payload_too_large", 413, "Fails par lielu");
  }
  const sessionId = String(form.get("sessionId") ?? "").trim();
  if (!isSafeOrderDraftSessionId(sessionId)) return bad("invalid_session", 400);
  const photoSource = String(form.get("photoSource") ?? "").trim().slice(0, 60);

  let name = "";
  let mime = "";
  let bytes: Uint8Array;
  const blobRefs = parseSourcePdfBlobRefs(String(form.get("fileUrls") ?? ""), 1);
  if (blobRefs.length > 0) {
    try {
      const [fetched] = await fetchSourcePdfsFromBlob(sessionId, blobRefs);
      if (!fetched) return bad("missing_file", 400);
      if (fetched.buffer.byteLength > PDF_MAX_FILE_BYTES) return bad("file_too_large", 413);
      name = fetched.fileName;
      mime = "application/pdf";
      bytes = new Uint8Array(fetched.buffer);
    } catch (e) {
      return bad("blob_fetch_failed", 502, e instanceof Error ? e.message.slice(0, 200) : "unknown");
    } finally {
      await deleteSourcePdfBlobs(sessionId, blobRefs.map((r) => r.url));
    }
  } else {
    const file = form.get("file");
    if (!(file instanceof File) || file.size === 0) return bad("missing_file", 400);
    if (file.size > DIRECT_MAX_BYTES) return bad("file_too_large", 413, "Maks. 4 MB (lielākam PDF - caur krātuvi)");
    name = file.name || "fails";
    mime = file.type || "";
    bytes = new Uint8Array(await file.arrayBuffer());
  }

  const saved = await saveOrderUploadToDropbox(sessionId, { name, mime, bytes }, { photoSource });
  if (!saved) return bad("dropbox_failed", 502, "Dropbox nav pieejams vai pasūtījuma mapi neizdevās atvērt");
  await recordOrderWorkspaceStaffAudit({
    req,
    logTag: "admin/order-dropbox-upload",
    sessionId,
    op: "dropbox_upload",
    meta: { duplicate: saved.duplicate, photo: saved.photo },
  });
  return NextResponse.json({ ok: true, path: saved.path, duplicate: saved.duplicate, photo: saved.photo });
}
