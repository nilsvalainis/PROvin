"use client";

import { useRef } from "react";
import { IrissOfferImageSorter } from "@/components/admin/IrissOfferImageSorter";
import { Gh, Grp, LegacyBody, Row } from "@/components/admin/ios/ui";
import { IRISS_ORDER_PHOTO_ALBUM_LV, type IrissOrderPhotoAlbum, type IrissOrderPhotoAlbumId } from "@/lib/iriss-order-photos";
import { IRISS_MAX_OFFER_ATTACHMENTS } from "@/lib/iriss-pasutijumi-types";

/** Foto albums: pievienot, kopēt uz piedāvājumu; kārtotājs (vāks, dzēšana, vilkšana) parādās, kad ir foto. */
export function IrissOrderPhotoAlbumSection({
  albumId,
  album,
  onChange,
  onFiles,
  busy = false,
  onCopyToOffer,
}: {
  albumId: IrissOrderPhotoAlbumId;
  album: IrissOrderPhotoAlbum | undefined;
  onChange: (next: IrissOrderPhotoAlbum) => void;
  onFiles?: (files: FileList | null) => void;
  busy?: boolean;
  onCopyToOffer?: () => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const attachments = album?.attachments ?? [];
  return (
    <section>
      <Gh end={attachments.length || undefined}>{IRISS_ORDER_PHOTO_ALBUM_LV[albumId]}</Gh>
      <Grp>
        {onFiles ? <Row act tt={busy ? "Pievieno..." : "Pievienot failus"} disabled={busy || attachments.length >= IRISS_MAX_OFFER_ATTACHMENTS} onClick={() => input.current?.click()} data={`foto-${albumId}`} /> : null}
        {onCopyToOffer && attachments.length ? <Row tt="Kopēt uz piedāvājumu" onClick={onCopyToOffer} /> : null}
      </Grp>
      {onFiles ? (
        <input
          ref={input}
          type="file"
          multiple
          accept="image/*"
          hidden
          aria-label={IRISS_ORDER_PHOTO_ALBUM_LV[albumId]}
          onChange={(e) => {
            onFiles(e.target.files);
            e.currentTarget.value = "";
          }}
        />
      ) : null}
      {attachments.length ? (
        <LegacyBody>
          <IrissOfferImageSorter
            attachments={attachments}
            coverId={album?.coverAttachmentId ?? ""}
            disabled={busy}
            onChange={(next) => onChange({ attachments: next.attachments, ...(next.coverId ? { coverAttachmentId: next.coverId } : {}) })}
          />
        </LegacyBody>
      ) : null}
    </section>
  );
}
