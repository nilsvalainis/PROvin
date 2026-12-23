import { NextResponse } from "next/server";
import { requireIrissSectionApi } from "@/lib/staff-auth";
import { adminHtmlDocumentHeaders } from "@/lib/csp";
import { warmMessageTemplatesCache } from "@/lib/messages/message-runtime";
import { buildIrissOfferPrintHtml } from "@/lib/iriss-pasutijums-pdf-html";
import { buildIrissOfferPdfBytes } from "@/lib/iriss-pasutijums-pdf";
import { hydrateIrissPasutijumsImages, isSafeIrissPasutijumsId, readIrissPasutijums } from "@/lib/iriss-pasutijumi-store";

export const runtime = "nodejs";
export const maxDuration = 120;

export async function GET(req: Request, ctx: { params: Promise<{ id: string; offerId: string }> }) {
  const gate = await requireIrissSectionApi("pasutijumi");
  if (!gate.ok) return gate.response;
  const { id, offerId } = await ctx.params;
  if (!isSafeIrissPasutijumsId(id)) return NextResponse.json({ error: "invalid_id" }, { status: 400 });
  const stored = await readIrissPasutijums(id);
  if (!stored) return NextResponse.json({ error: "not_found" }, { status: 404 });
  const rec = await hydrateIrissPasutijumsImages(stored);
  const offer = rec.offers.find((o) => o.id === offerId);
  if (!offer) return NextResponse.json({ error: "offer_not_found" }, { status: 404 });
  const dateFmt = new Intl.DateTimeFormat("lv-LV", { timeZone: "Europe/Riga", dateStyle: "long" });
  const generated = dateFmt.format(new Date());
  const url = new URL(req.url);
  const pdfCache =
    "no-store, no-cache, must-revalidate, max-age=0, private" satisfies string;
  if (url.searchParams.get("format") === "html") {
    const templatesDoc = await warmMessageTemplatesCache();
    const html = buildIrissOfferPrintHtml(rec, offer, generated, templatesDoc);
    return new NextResponse(html, {
      status: 200,
      headers: adminHtmlDocumentHeaders({
        "Cache-Control": pdfCache,
        "X-Robots-Tag": "noindex, nofollow",
      }),
    });
  }
  const embedImages = url.searchParams.get("images") !== "0";
  const includeClientData = url.searchParams.get("client") !== "0";
  const built = await buildIrissOfferPdfBytes(rec, offer, { embedImages, includeClientData });
  const bytes = built.bytes;
  const inline =
    url.searchParams.get("inline") === "1" ||
    url.searchParams.get("disposition") === "inline" ||
    url.searchParams.get("view") === "1";
  const disposition = inline
    ? `inline; filename="piedavajums.pdf"`
    : `attachment; filename="piedavajums.pdf"`;
  return new NextResponse(Buffer.from(bytes), {
    status: 200,
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": disposition,
      "Cache-Control": pdfCache,
      "X-Iriss-Offer-Images-Omitted": String(built.imagesOmitted),
      Pragma: "no-cache",
      "X-Robots-Tag": "noindex, nofollow",
    },
  });
}

