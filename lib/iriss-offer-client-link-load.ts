import "server-only";

import { isIrissRecordDeleted } from "@/lib/iriss-pasutijumi-audit-fields";
import { readIrissOfferAttachmentBytes, readIrissPasutijums } from "@/lib/iriss-pasutijumi-store";
import {
  irissOfferImageMimeForFormat,
  readIrissOfferImageWidth,
  renderIrissOfferDisplayImage,
  renderIrissOfferThumbJpeg,
  type IrissOfferImageFormat,
} from "@/lib/iriss-offer-image-thumb";
import { ensureMetadataCleanJpegAtFullResolution, mapImageMetadataStripError } from "@/lib/image-meta-strip";
import { shouldServeOriginalOfferDisplay } from "@/lib/iriss-offer-public-photo";
import { irissOfferLinkNotCurrentFor } from "@/lib/iriss-public-availability";
import {
  buildIrissOfferPublicView,
  irissOfferPublicViewContainsSecret,
  isIrissOfferLinkUsable,
  isIrissOfferPublicImageMime,
  isSafeIrissOfferAttachmentId,
  type IrissOfferPublicView,
} from "@/lib/iriss-offer-client-link";
import {
  readIrissOfferClaimedDecision,
  readIrissOfferClientLinkByToken,
  recordIrissOfferLinkView,
} from "@/lib/iriss-offer-client-link-store";

export async function openUsableIrissOfferLink(token: string, nowMs = Date.now()) {
  const link = await readIrissOfferClientLinkByToken(token);
  if (!link || !isIrissOfferLinkUsable(link, nowMs)) return null;
  const order = await readIrissPasutijums(link.orderId);
  if (!order || isIrissRecordDeleted(order)) return null;
  const offer = order.offers.find((item) => item.id === link.offerId);
  if (!offer) return null;
  return { link, offer, order };
}

/**
 * Nils 20.11 (audits): vecā `/p/<token>` saite, kuras avota auto (`autoparks:`/`logistics:`) ir pārdots citam -
 * klientam neitrāls «Piedāvājums vairs nav aktuāls» (tāpat kā `/p/d/`). Klients, kas pats apstiprināja, redz kā agrāk.
 */
export async function irissOfferLinkNotCurrent(
  opened: { link: { tokenHash: string; decision: string }; offer: { sourceRef?: string } },
): Promise<boolean> {
  if (!/^(autoparks|logistics):/.test((opened.offer.sourceRef ?? "").trim())) return false;
  let approved = opened.link.decision === "approve";
  if (!approved && !opened.link.decision) approved = (await readIrissOfferClaimedDecision(opened.link.tokenHash).catch(() => null))?.decision === "approve";
  return irissOfferLinkNotCurrentFor({ sourceRef: opened.offer.sourceRef, approvedByClient: approved });
}

/** `/p/<token>` lapai: saite ir, bet vairs nav aktuāla (auto pārdots citam). Skatījumu neskaita. */
export async function irissOfferLinkTokenNotCurrent(token: string, nowMs = Date.now()): Promise<boolean> {
  const opened = await openUsableIrissOfferLink(token, nowMs);
  if (!opened) return false;
  return irissOfferLinkNotCurrent(opened);
}

export async function loadIrissOfferPublicView(token: string, nowMs = Date.now()): Promise<IrissOfferPublicView | null> {
  const opened = await openUsableIrissOfferLink(token, nowMs);
  if (!opened) return null;
  const viewed = await recordIrissOfferLinkView(opened.link.tokenHash, nowMs);
  if (!viewed || !isIrissOfferLinkUsable(viewed, nowMs)) return null;
  const claimed = viewed.decision ? null : await readIrissOfferClaimedDecision(viewed.tokenHash);
  const view = buildIrissOfferPublicView(
    opened.offer,
    {
      decision: viewed.decision || claimed?.decision || "",
      question: viewed.question,
      decidedAt: viewed.decision ? viewed.decidedAt : claimed?.decidedAt ?? "",
    },
    { nowMs },
  );
  const secrets = [opened.order.id, opened.link.token, opened.link.tokenHash, opened.link.offerId];
  if (secrets.some((secret) => irissOfferPublicViewContainsSecret(view, secret))) return null;
  return view;
}

export type IrissOfferPublicPhotoVariant =
  | { kind: "full" }
  | { kind: "thumb" }
  | { kind: "display"; width: number; format: IrissOfferImageFormat };

export async function readIrissOfferPublicPhoto(
  token: string,
  attachmentId: string,
  variant: IrissOfferPublicPhotoVariant = { kind: "full" },
  nowMs = Date.now(),
): Promise<{ mimeType: string; bytes: Buffer } | null> {
  if (!isSafeIrissOfferAttachmentId(attachmentId)) return null;
  const opened = await openUsableIrissOfferLink(token, nowMs);
  if (!opened) return null;
  if (await irissOfferLinkNotCurrent(opened)) return null;
  const att = opened.offer.attachments.find((item) => item.id === attachmentId);
  if (!att || !isIrissOfferPublicImageMime(att.mimeType)) return null;

  if (variant.kind === "thumb") {
    if (att.thumbDataUrl || att.thumbBlobPath) {
      const thumb = await readIrissOfferAttachmentBytes({
        dataUrl: att.thumbDataUrl || "",
        blobPath: att.thumbBlobPath || "",
        mimeType: "image/jpeg",
      });
      if (thumb && thumb.bytes.length > 0) return { mimeType: "image/jpeg", bytes: thumb.bytes };
    }
    const full = await readIrissOfferAttachmentBytes(att);
    if (!full || full.bytes.length === 0) return null;
    const rendered = await renderIrissOfferThumbJpeg(full.bytes);
    if (!rendered) return null;
    return { mimeType: "image/jpeg", bytes: rendered };
  }

  const file = await readIrissOfferAttachmentBytes(att);
  if (!file || file.bytes.length === 0 || !isIrissOfferPublicImageMime(file.mimeType)) return null;
  const mimeType = file.mimeType.split(";")[0]?.trim() || "application/octet-stream";

  const publicFullMime = (bytes: Buffer) => {
    const k = bytes[0] === 0xff && bytes[1] === 0xd8 ? "image/jpeg" : mimeType;
    return k === "image/jpeg" ? "image/jpeg" : mimeType;
  };

  try {
    if (variant.kind === "display") {
      const sourceWidth = await readIrissOfferImageWidth(file.bytes);
      if (shouldServeOriginalOfferDisplay(sourceWidth, variant.width)) {
        const cleaned = await ensureMetadataCleanJpegAtFullResolution(file.bytes);
        if (!cleaned) return null;
        return { mimeType: publicFullMime(cleaned), bytes: cleaned };
      }
      const rendered = await renderIrissOfferDisplayImage(file.bytes, variant.width, variant.format);
      if (rendered) return { mimeType: irissOfferImageMimeForFormat(variant.format), bytes: rendered };
    }

    const cleaned = await ensureMetadataCleanJpegAtFullResolution(file.bytes);
    if (!cleaned) return null;
    return { mimeType: publicFullMime(cleaned), bytes: cleaned };
  } catch (e) {
    if (mapImageMetadataStripError(e) === "image_too_many_pixels") return null;
    return null;
  }
}
