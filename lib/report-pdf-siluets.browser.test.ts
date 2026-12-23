/**
 * Auto siluets PDF drukā (23.12): vienā zīmējumā visur, arī pagrieztā lakas / bojājumu kartē, bez caurspīdības maskām un
 * <pattern>. Īstais servera ceļš ar īstu Chromium. Lokāli: `PDF_DRUKA_PARLUKS=1`; CI skrien vienmēr.
 */
import { writeFileSync } from "node:fs";
import { inflateSync } from "node:zlib";
import { describe, expect, it, vi } from "vitest";
import { AUCTION_HISTORY_CSS, buildAuctionHistoryHtml } from "@/lib/auction-history-pdf-html";
import { auctionArchiveDamageBlockHtml, AUCTION_LOT_CARDS_CSS } from "@/lib/auction-lot-cards-html";
import { renderReportHtmlToPdf } from "@/lib/report-pdf-server";
import { buildThecarapiPdfModel } from "@/lib/thecarapi-pdf-model";
import { withVehicleSilhouette } from "@/lib/van-top-svg";
import type { ThecarapiAdminRecord } from "@/lib/vin-scan/thecarapi-fields";

const RECORDS = [
  {
    site: "openlane", id: "1", date: "2026-10-02", venue: "Openlane", photoDate: "2026-10-02",
    fields: [{ key: "mileage", value: "150000" }], photoUrls: [], raw: null, rawHistory: null, rawImages: null, photos: [],
    rawDetail: { Damages: [{ zone: "front", part: "hood", type: "scratch" }, { zone: "left", part: "front left door", type: "dent" }, { zone: "roof", part: "roof", type: "dent" }] },
  },
] as unknown as ThecarapiAdminRecord[];

/** PDF objektu teksts kopā ar atspiestajām objektu plūsmām (maskas un raksti ir objektu vārdnīcās). */
function pdfObjects(pdf: Uint8Array): string {
  const buf = Buffer.from(pdf);
  let out = buf.toString("latin1");
  for (const m of out.matchAll(/\/FlateDecode[^>]*>>\s*stream\r?\n/g)) {
    try {
      out += inflateSync(buf.subarray(m.index + m[0].length), { finishFlush: 2 }).toString("latin1").slice(0, 200_000);
    } catch {
      // Nav zlib plūsma.
    }
  }
  return out;
}

const damages = () => buildThecarapiPdfModel(RECORDS[0]!).damages;
const doc = (css: string, body: string) => `<!doctype html><html data-provin-fonts="ready"><head><meta charset="utf-8"><style>${css}</style></head><body style="background:#fff">${body}</body></html>`;

describe.skipIf(!process.env.CI && !process.env.PDF_DRUKA_PARLUKS)("auto siluets PDF bez maskām", () => {
  it.each([
    ["pagrieztā bojājumu / lakas karte", () => doc(AUCTION_LOT_CARDS_CSS, auctionArchiveDamageBlockHtml(damages(), []))],
    ["furgona pagrieztā karte", () => doc(AUCTION_LOT_CARDS_CSS, withVehicleSilhouette(true, () => auctionArchiveDamageBlockHtml(damages(), [])))],
    ["izsoļu vēsture", () => doc(AUCTION_HISTORY_CSS, buildAuctionHistoryHtml({ records: RECORDS }))],
  ])("%s", async (name, html) => {
    vi.stubEnv("VERCEL", process.env.CI ? "1" : "");
    const { pdf } = await renderReportHtmlToPdf(html());
    vi.unstubAllEnvs();
    if (process.env.PDF_DRUKA_OUT) writeFileSync(`${process.env.PDF_DRUKA_OUT}/${name.replace(/\W+/g, "-")}.pdf`, pdf);
    const objects = pdfObjects(pdf);
    expect(objects).toMatch(/\/Subtype\s*\/Image/);
    expect(objects).not.toMatch(/\/SMask\s+\d+ 0 R|\/PatternType\s*1/);
    expect(objects).not.toMatch(/\/ca\s*0?\.\d|\/CA\s*0?\.\d/);
  }, 90_000);
});
