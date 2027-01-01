"use client";

import { useEffect, useRef, useState, type DragEvent } from "react";
import { Grp, Row } from "@/components/admin/ios/ui";
import { LISTING_PEEK_MAX_PHOTOS, type ListingPeekPhotoRef } from "@/lib/listing-peek-photos";
import q from "./quick-eval.module.css";
import v from "./quick-eval-v5.module.css";

const ERROR_LABEL: Record<string, string> = {
  file_too_large: "Foto ir par lielu.",
  invalid_jpeg: "Šo failu nevar nolasīt kā fotogrāfiju.",
  limit: `Maksimums ${LISTING_PEEK_MAX_PHOTOS} fotogrāfijas.`,
  missing: "Vērtējums nav atrasts.",
  invalid: "Foto neizdevās pievienot.",
  error: "Augšupielāde neizdevās. Mēģini vēlreiz.",
};

function photoSrc(peekId: string, photoId: string): string {
  return `/api/admin/listing-peek-photo?id=${encodeURIComponent(peekId)}&photoId=${encodeURIComponent(photoId)}`;
}

export function AdminListingPeekPhotos({
  peekId,
  photos: initialPhotos,
  onCount,
  compact,
  onOpen,
}: {
  peekId: string;
  photos: ListingPeekPhotoRef[];
  onCount?: (n: number) => void;
  /** Atbildes kartītē: sīktēli un viena poga vienā rindā; sīktēls atver pilno foto lapu. */
  compact?: boolean;
  onOpen?: () => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const dropDepth = useRef(0);
  const incoming = initialPhotos.map((p) => p.id).join(",");
  const [photos, setPhotos] = useState<ListingPeekPhotoRef[]>(initialPhotos);
  const [busy, setBusy] = useState(false);
  const [dropActive, setDropActive] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setPhotos(incoming ? incoming.split(",").map((id) => ({ id })) : []);
  }, [incoming]);
  const count = useRef(onCount);
  count.current = onCount;
  useEffect(() => {
    count.current?.(photos.length);
  }, [photos.length]);

  async function uploadFiles(list: FileList | File[] | null) {
    if (!list || list.length === 0 || busy) return;
    setBusy(true);
    setError(null);
    let next = photos;
    try {
      for (const file of Array.from(list)) {
        if (next.length >= LISTING_PEEK_MAX_PHOTOS) {
          setError(ERROR_LABEL.limit);
          break;
        }
        const body = new FormData();
        body.set("id", peekId);
        body.set("file", file);
        const res = await fetch("/api/admin/listing-peek-photo", {
          method: "POST",
          credentials: "include",
          body,
        });
        if (!res.ok) {
          let reason = "error";
          try {
            const data = (await res.json()) as { error?: string };
            if (data.error && ERROR_LABEL[data.error]) reason = data.error;
          } catch {
            /* ignore */
          }
          setError(ERROR_LABEL[reason] ?? ERROR_LABEL.error);
          break;
        }
        const data = (await res.json()) as { id?: string };
        if (!data.id) {
          setError(ERROR_LABEL.error);
          break;
        }
        next = [...next, { id: data.id }];
        setPhotos(next);
      }
    } catch {
      setError(ERROR_LABEL.error);
    } finally {
      setBusy(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  async function removePhoto(photoId: string) {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/listing-peek-photo", {
        method: "DELETE",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: peekId, photoId }),
      });
      if (!res.ok) {
        setError(ERROR_LABEL.error);
        return;
      }
      setPhotos((prev) => prev.filter((p) => p.id !== photoId));
    } catch {
      setError(ERROR_LABEL.error);
    } finally {
      setBusy(false);
    }
  }

  const full = photos.length >= LISTING_PEEK_MAX_PHOTOS;
  const locked = busy || full;

  const input = (
    <input
      ref={inputRef}
      type="file"
      accept="image/*,.heic,.heif"
      multiple
      disabled={locked}
      className="sr-only"
      tabIndex={-1}
      aria-label="Pievienot fotogrāfijas klientam"
      onChange={(e) => void uploadFiles(e.target.files)}
    />
  );
  const dropZone = {
    onDragEnter: (e: DragEvent) => {
      e.preventDefault();
      dropDepth.current += 1;
      if (!locked) setDropActive(true);
    },
    onDragOver: (e: DragEvent) => {
      e.preventDefault();
      e.dataTransfer.dropEffect = locked ? "none" : "copy";
    },
    onDragLeave: (e: DragEvent) => {
      e.preventDefault();
      dropDepth.current = Math.max(0, dropDepth.current - 1);
      if (dropDepth.current === 0) setDropActive(false);
    },
    onDrop: (e: DragEvent) => {
      e.preventDefault();
      dropDepth.current = 0;
      setDropActive(false);
      if (!locked) void uploadFiles(e.dataTransfer.files);
    },
  };

  if (compact)
    return (
      <div className={v.foto} data-qe="foto-klientam" data-drop={dropActive ? "" : undefined} {...dropZone}>
        {input}
        {photos.length ? (
          <span className={v.thumbs}>
            {photos.map((photo, i) => (
              <span key={photo.id}>
                <button type="button" aria-label={`Atvērt foto ${i + 1}`} onClick={onOpen}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={photoSrc(peekId, photo.id)} alt="" />
                </button>
                <button type="button" className={v.thumbX} aria-label={`Noņemt foto ${i + 1}`} disabled={busy} onClick={() => void removePhoto(photo.id)}>
                  ×
                </button>
              </span>
            ))}
          </span>
        ) : null}
        <button type="button" className={v.fotoAdd} disabled={locked} onClick={() => inputRef.current?.click()}>
          {busy ? "Saglabā…" : "Foto klientam"} <span>{`${photos.length}/${LISTING_PEEK_MAX_PHOTOS}`}</span>
        </button>
        {error ? (
          <p className={v.fotoErr} role="alert">
            {error}
          </p>
        ) : null}
      </div>
    );

  return (
    <Grp className={dropActive ? q.dropOn : undefined}>
      {input}
      <div {...dropZone}>
        {photos.length ? (
          <div className={q.photos}>
            {photos.map((photo, i) => (
              <div key={photo.id} className={q.photo}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={photoSrc(peekId, photo.id)} alt={`Foto ${i + 1}`} />
                <button type="button" aria-label={`Noņemt foto ${i + 1}`} disabled={busy} onClick={() => void removePhoto(photo.id)}>
                  Noņemt
                </button>
              </div>
            ))}
          </div>
        ) : null}
        <Row
          tt={busy ? "Saglabā…" : "Pievienot foto"}
          val={`${photos.length} no ${LISTING_PEEK_MAX_PHOTOS}`}
          disabled={locked}
          onClick={() => inputRef.current?.click()}
          data="pievienot-foto"
        />
      </div>
      {error ? (
        <p className={q.err} role="alert">
          {error}
        </p>
      ) : null}
    </Grp>
  );
}
