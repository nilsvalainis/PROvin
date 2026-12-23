import { NextResponse } from "next/server";
import { getAdminSession } from "@/lib/admin-auth";
import { getCheckoutSessionDetail } from "@/lib/admin-orders";
import { adminHtmlDocumentHeaders } from "@/lib/csp";
import { buildInvoiceHtml, toInvoiceOrderPayload } from "@/lib/generate-invoice-html";
import { getOrCreateInvoiceNumber } from "@/lib/invoice-number";
import { INVOICE_UNAVAILABLE_MESSAGE } from "@/lib/invoice-storage";
import { applyInvoiceBuyerOverride } from "@/lib/invoice-buyer";
import { readOrderDraft } from "@/lib/admin-order-draft-store";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

type RouteContext = { params: Promise<{ sessionId: string }> };

export async function GET(_req: Request, ctx: RouteContext) {
  const ok = await getAdminSession();
  if (!ok) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const { sessionId } = await ctx.params;
  const order = await getCheckoutSessionDetail(sessionId);
  if (!order) {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }

  if (order.paymentStatus !== "paid" || order.amountTotal == null) {
    return NextResponse.json(
      {
        error: "invoice_only_paid",
        message: "Rēķinu var atvērt tikai apmaksātiem pasūtījumiem ar noteiktu summu.",
      },
      { status: 409 },
    );
  }

  let invoiceNumber: string;
  try {
    invoiceNumber = await getOrCreateInvoiceNumber(order.id, order.created);
  } catch (error) {
    console.error("[api/admin/invoice] number failed:", error);
    return NextResponse.json({ error: "invoice_unavailable", message: INVOICE_UNAVAILABLE_MESSAGE }, { status: 503 });
  }

  const draft = await readOrderDraft(sessionId);
  const html = buildInvoiceHtml(applyInvoiceBuyerOverride(toInvoiceOrderPayload(order, invoiceNumber), draft));

  return new NextResponse(html, {
    status: 200,
    headers: adminHtmlDocumentHeaders({
      "X-Robots-Tag": "noindex, nofollow",
    }),
  });
}
