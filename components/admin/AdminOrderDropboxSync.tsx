"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import {
  SourcePdfBlobUploadError,
  sourcePdfNeedsBlobUpload,
  uploadSourcePdfToBlob,
} from "@/lib/admin-source-pdf-blob-client";

type PhotoStatus = { total: number; saved: number; failed: number; waiting: number; folderError?: string };

/** «Dropbox: N/M» pasūtījuma bildēm + «Saglabāt visu Dropbox» (bildes + dokumenti, bez dublikātiem). Nils 27.11. */
export function orderDropboxSyncLabel(s: PhotoStatus | null): string {
  if (!s) return "Dropbox: …";
  return `Dropbox: ${s.saved}/${s.total}`;
}

export function AdminOrderDropboxSync({ sessionId }: { sessionId: string }) {
  const [status, setStatus] = useState<PhotoStatus | null>(null);
  const [busy, setBusy] = useState(false);
  const [line, setLine] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  /** 02.12: patvaļīgs fails pasūtījuma mapē - dokuments saknē, bilde «Foto - <avots> <datums>». */
  async function uploadFile(file: File) {
    const isImage = /^image\//i.test(file.type) || /\.(jpe?g|png|webp|heic|heif|gif|tiff?)$/i.test(file.name);
    const isPdf = /\.pdf$/i.test(file.name) || file.type === "application/pdf";
    let photoSource = "";
    if (isImage) {
      const answer = window.prompt("Bilžu avots (mapei «Foto - <avots> <datums>»)", "Augšupielāde");
      if (answer === null) return;
      photoSource = answer.trim();
    }
    setBusy(true);
    setLine(null);
    try {
      const fd = new FormData();
      fd.set("sessionId", sessionId);
      if (photoSource) fd.set("photoSource", photoSource);
      if (isPdf && sourcePdfNeedsBlobUpload(file)) {
        const ref = await uploadSourcePdfToBlob(sessionId, file);
        fd.set("fileUrls", JSON.stringify([ref]));
      } else {
        fd.set("file", file);
      }
      const res = await fetch("/api/admin/order-dropbox-upload", { method: "POST", body: fd, credentials: "include" });
      const j = (await res.json().catch(() => null)) as { path?: string; duplicate?: boolean; detail?: string } | null;
      if (!res.ok || !j?.path) setLine(j?.detail || "Neizdevās ielikt Dropbox");
      else setLine(j.duplicate ? "+ jau bija Dropbox" : `+ ${j.path.split("/").slice(-2).join("/")}`);
    } catch (e) {
      setLine(e instanceof SourcePdfBlobUploadError ? e.message : "Neizdevās ielikt Dropbox");
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/admin/order-dropbox-sync?sessionId=${encodeURIComponent(sessionId)}`, { cache: "no-store" });
      const j = (await res.json().catch(() => null)) as { photos?: PhotoStatus } | null;
      if (res.ok && j?.photos) setStatus(j.photos);
    } catch {
      /* statuss nav kritisks */
    }
  }, [sessionId]);

  useEffect(() => {
    if (sessionId) void load();
  }, [sessionId, load]);

  async function saveAll() {
    setBusy(true);
    setLine(null);
    try {
      const res = await fetch("/api/admin/order-dropbox-sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sessionId }),
      });
      const j = (await res.json().catch(() => null)) as {
        photos?: PhotoStatus & { partial?: boolean; skipped?: string };
        documents?: { uploaded: number } | null;
      } | null;
      if (!res.ok || !j?.photos) {
        setLine("Neizdevās saglabāt Dropbox");
      } else {
        setStatus(j.photos);
        const docs = j.documents?.uploaded ?? 0;
        if (j.photos.skipped === "no_folder") setLine("Pasūtījuma Dropbox mape nav pieejama");
        else if (j.photos.partial) setLine("Daļa vēl tiek saglabāta");
        else if (docs) setLine(`+${docs} dok.`);
      }
    } catch {
      setLine("Neizdevās saglabāt Dropbox");
    } finally {
      setBusy(false);
    }
  }

  const bad = Boolean(status && (status.failed > 0 || status.folderError));
  return (
    <span className="inline-flex max-w-full flex-wrap items-center gap-1">
      <span
        className={`inline-flex h-7 items-center whitespace-nowrap rounded-md px-2 text-[10px] font-semibold ${bad ? "bg-rose-700 text-white" : "bg-slate-100 text-slate-700"}`}
        role="status"
        title={status?.folderError || (status?.failed ? `Neizdevās: ${status.failed}` : undefined)}
      >
        {orderDropboxSyncLabel(status)}
      </span>
      <button
        type="button"
        onClick={() => void saveAll()}
        disabled={busy}
        className="inline-flex h-7 items-center rounded-md border border-slate-300 bg-white px-2 text-[10px] font-semibold uppercase tracking-wide text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
      >
        {busy ? "Saglabā…" : "Saglabāt visu Dropbox"}
      </button>
      <input
        ref={fileRef}
        type="file"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void uploadFile(f);
        }}
      />
      <button
        type="button"
        onClick={() => fileRef.current?.click()}
        disabled={busy}
        className="inline-flex h-7 items-center rounded-md border border-slate-300 bg-white px-2 text-[10px] font-semibold uppercase tracking-wide text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
      >
        Pievienot failu Dropbox
      </button>
      {line ? <span className={`text-[10px] ${line.startsWith("+") ? "text-slate-600" : "text-rose-700"}`}>{line}</span> : null}
    </span>
  );
}
