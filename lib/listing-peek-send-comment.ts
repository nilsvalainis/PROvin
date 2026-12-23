import "server-only";

import { isSmtpConfigured, sendListingPeekCustomerCommentEmail } from "@/lib/email/send-transactional";
import { readListingPeekPhotoJpeg } from "@/lib/listing-peek-photo-bytes";
import { parseListingPeekSendCommentInput } from "@/lib/listing-peek-send-comment-input";
import { isValidOrderEmail } from "@/lib/order-field-validation";
import { getListingPeekById, markListingPeekCommentSent } from "@/lib/listing-peek-store";

export type ListingPeekSendCommentReason = "invalid" | "smtp" | "missing" | "error";

export type ListingPeekSendCommentResult =
  | { ok: true }
  | { ok: false; reason: ListingPeekSendCommentReason };

/** SMTP + Blob atzīme. Bez Stripe / konversijas statistikas. */
export async function sendListingPeekCustomerComment(input: {
  id: string;
  comment: string;
  offer?: unknown;
}): Promise<ListingPeekSendCommentResult> {
  const parsed = parseListingPeekSendCommentInput(input);
  if (!parsed.ok) return parsed;
  if (!isSmtpConfigured()) return { ok: false, reason: "smtp" };

  const entry = await getListingPeekById(parsed.id);
  if (!entry?.email || !isValidOrderEmail(entry.email)) {
    return { ok: false, reason: "missing" };
  }

  try {
    const photos: { id: string; jpeg: Buffer }[] = [];
    for (const photo of entry.photos ?? []) {
      const jpeg = await readListingPeekPhotoJpeg(entry.id, photo.id);
      if (jpeg && jpeg.length > 0) photos.push({ id: photo.id, jpeg });
    }
    await sendListingPeekCustomerCommentEmail({
      to: entry.email,
      comment: parsed.comment,
      listingUrl: entry.listingUrl,
      photos,
      ...(parsed.offer ? { offer: parsed.offer } : {}),
    });
    // E-pasts jau ir pie klienta: atzīmes kļūda nedrīkst izskatīties pēc «nav nosūtīts» (Nils sūtītu otrreiz).
    await markListingPeekCommentSent(parsed.id, parsed.comment).catch((e) =>
      console.error("[listing-peek] sent, but mark failed:", parsed.id, e),
    );
    return { ok: true };
  } catch (e) {
    console.error("[listing-peek] send comment failed:", e);
    return { ok: false, reason: "error" };
  }
}
