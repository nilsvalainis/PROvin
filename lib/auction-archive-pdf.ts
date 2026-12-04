import "server-only";

import { readAuctionArchiveOffer, readAuctionArchivePhoto, writeAuctionArchivePdf } from "@/lib/auction-archive-offer-store";
import { auctionArchiveSummaryFor, loadAuctionArchiveOrderContext } from "@/lib/auction-archive-offer-service";
import {
  auctionArchivePdfFilename,
  auctionArchiveTextsToTranslate,
  buildAuctionArchivePdfHtml,
} from "@/lib/auction-archive-pdf-html";
import { isUsefulThecarapiRecord, type AuctionArchivePhoto, type AuctionArchiveSummary } from "@/lib/auction-archive-offer";
import {
  collectAuctionArchivePhotoSources,
  persistAuctionArchivePhotos,
  shrinkAuctionArchivePdfPhoto,
} from "@/lib/auction-archive-offer-photos";
import { renderReportHtmlToPdf } from "@/lib/report-pdf-server";
import { getOrCreateAuctionTextTranslations } from "@/lib/auction-text-translation-store";
import type { ClientReportLang } from "@/lib/client-report-i18n";

// Tulkošana (02.12: saglabāta, kvalitatīvs modelis) - `lib/auction-text-translate-ai.ts` + `lib/auction-text-translation-store.ts`.
export { translateAuctionArchiveTexts } from "@/lib/auction-text-translate-ai";

export type AuctionArchivePdfResult = {
  pdf: Buffer;
  filename: string;
  photos: number;
  missingPhotos: number;
  /** PDF valoda (klienta valoda). */
  lang: ClientReportLang;
  /** Laiks ms: bildes (lasīšana + samazināšana) un Chromium renderis - Vercel budžeta uzraudzībai. */
  timings: { photosMs: number; renderMs: number; htmlBytes: number };
};

/** Bilžu apstrāde paralēli - sharp ir CPU smags, 4 vienlaikus pietiek (3008 MB funkcija). */
const PHOTO_PARALLEL = 4;

/**
 * Servera PDF (Chromium + Inter, kā dīlera atskaite): visas pasūtījuma mapē saglabātās bildes kā data: URI.
 * Piedāvājuma ceļš (#1140) - bildes un atzīmes no piedāvājuma. Atsevišķais pakalpojums (23.11, bez piedāvājuma) -
 * bildes nokopē pasūtījuma mapē tieši pirms ģenerēšanas (jau nokopētās nelasa vēlreiz).
 * Saglabā `auction_archive_offers/<sessionId>/izsolu-arhivs.pdf` (tas pats fails, kas aiziet klientam).
 */
export async function buildAuctionArchivePdf(
  sessionId: string,
  opts: { preparedFor?: string; showPrices?: boolean; deadline?: number; requireOffer?: boolean } = {},
): Promise<AuctionArchivePdfResult> {
  const t0 = Date.now();
  const [doc, ctx] = await Promise.all([readAuctionArchiveOffer(sessionId), loadAuctionArchiveOrderContext(sessionId)]);
  if (!doc && opts.requireOffer !== false) throw new Error("no_offer");
  if (!ctx) throw new Error("not_found");
  const records = (ctx.block?.thecarapiRecords ?? []).filter(isUsefulThecarapiRecord);
  let photos: AuctionArchivePhoto[];
  let missingCopies = 0;
  let summary: AuctionArchiveSummary;
  if (doc) {
    photos = doc.photos;
    summary = doc.summary;
  } else {
    if (!ctx.vin) throw new Error("no_vin");
    const sources = collectAuctionArchivePhotoSources({ vin: ctx.vin, sessionId, block: ctx.block });
    const persisted = await persistAuctionArchivePhotos({ sessionId, sources, deadline: opts.deadline });
    photos = persisted.photos;
    missingCopies = persisted.missing;
    const base = auctionArchiveSummaryFor(ctx);
    summary = { ...base, photoCount: Math.max(base.photoCount, photos.length) };
    if (summary.auctions.length === 0 && photos.length === 0) throw new Error("no_archive_data");
  }
  const dataUrls = new Map<string, string>();
  let next = 0;
  const work = async () => {
    while (next < photos.length) {
      const p = photos[next]!;
      next += 1;
      const raw = await readAuctionArchivePhoto(sessionId, p.id).catch(() => null);
      // Samazina pirms base64 (oriģināli 2-4 MB × 84 = simtiem MB HTML Chromium atmiņā).
      const buf = raw ? await shrinkAuctionArchivePdfPhoto(raw) : null;
      if (buf) dataUrls.set(p.id, `data:image/jpeg;base64,${buf.toString("base64")}`);
    }
  };
  await Promise.all(Array.from({ length: Math.min(PHOTO_PARALLEL, photos.length) }, work));
  const photosMs = Date.now() - t0;
  // Klienta valoda (#1241 `resolveOrderClientLang`): PDF etiķetes un avota tekstu tulkojums tajā pašā valodā kā e-pasts.
  const lang: ClientReportLang = ctx.lang ?? "lv";
  // 02.12: saglabātie tulkojumi; AI tikai jaunajiem tekstiem (saglabā uzreiz - nākamais PDF bez AI izsaukuma).
  const translations = await getOrCreateAuctionTextTranslations(sessionId, auctionArchiveTextsToTranslate(records, lang), lang);
  const html = buildAuctionArchivePdfHtml({
    summary,
    records,
    photos,
    dataUrls,
    translations,
    marks: doc?.marks ?? [],
    preparedFor: opts.preparedFor,
    showPrices: opts.showPrices ?? doc?.showPrices === true,
    lang,
  });
  const photoCount = dataUrls.size;
  dataUrls.clear();
  const r = await renderReportHtmlToPdf(html);
  const pdf = Buffer.from(r.pdf);
  await writeAuctionArchivePdf(sessionId, pdf);
  return {
    pdf,
    filename: auctionArchivePdfFilename(summary.vin, lang),
    lang,
    photos: photoCount,
    missingPhotos: photos.length - photoCount + missingCopies,
    timings: { photosMs, renderMs: r.ms, htmlBytes: html.length },
  };
}
