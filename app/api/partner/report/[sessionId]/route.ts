import { NextResponse } from "next/server";
import { getCheckoutSessionDetail } from "@/lib/admin-orders";
import { readOrderDraft } from "@/lib/admin-order-draft-store";
import { partnerOwnsArchiveItem } from "@/lib/b2b-partner-archive-rows";
import { contentDispositionHeader } from "@/lib/content-disposition";
import { partnerB2bReportDownloadFilename } from "@/lib/partner-client-report";
import { readClientReportPdf } from "@/lib/partner-client-report-storage";
import { resolveActiveB2bPartner } from "@/lib/b2b-partner-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ sessionId: string }> };

export async function GET(_req: Request, ctx: Ctx) {
  const partner = await resolveActiveB2bPartner();
  if (!partner) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const email = partner.email;

  const { sessionId } = await ctx.params;
  const id = sessionId.trim();
  if (!id) {
    return NextResponse.json({ error: "missing_session_id" }, { status: 400 });
  }

  const order = await getCheckoutSessionDetail(id);
  if (!order || order.paymentStatus !== "paid") {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }

  const draft = await readOrderDraft(id);
  const owns = partnerOwnsArchiveItem({
    partnerId: partner.id,
    partnerEmail: email,
    orderPartnerId: order.partnerId,
    orderEmail: order.customerEmail,
    orderDetailsEmail: order.customerDetailsEmail,
    draftEmail: draft?.orderEdits?.customerEmail,
    notes: draft?.orderEdits?.notes,
  });
  if (!owns) {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }

  if (!draft?.clientReportReadyAt) {
    return NextResponse.json({ error: "report_not_ready" }, { status: 404 });
  }

  const bytes = await readClientReportPdf(id);
  if (!bytes) {
    return NextResponse.json({ error: "report_not_ready" }, { status: 404 });
  }

  const filename = partnerB2bReportDownloadFilename({
    clientReportFilename: draft.clientReportFilename,
    vin: order.vin ?? draft.orderEdits?.vin,
  });
  return new NextResponse(Buffer.from(bytes), {
    status: 200,
    headers: {
      "Content-Type": "application/pdf",
      "Content-Length": String(bytes.byteLength),
      "Cache-Control": "private, no-store",
      "Content-Disposition": contentDispositionHeader(filename, "inline", "PROVIN_atskaite.pdf"),
    },
  });
}
