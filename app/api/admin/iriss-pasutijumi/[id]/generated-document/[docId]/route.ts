import { NextResponse } from "next/server";
import { contentDispositionHeader } from "@/lib/content-disposition";
import { requireIrissSectionApi } from "@/lib/staff-auth";
import { isSafeIrissPasutijumsId, readIrissGeneratedDocumentBytes, readIrissPasutijums } from "@/lib/iriss-pasutijumi-store";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function GET(_req: Request, ctx: { params: Promise<{ id: string; docId: string }> }) {
  const gate = await requireIrissSectionApi("pasutijumi");
  if (!gate.ok) return gate.response;
  const { id, docId } = await ctx.params;
  if (!isSafeIrissPasutijumsId(id) || !docId?.trim()) {
    return NextResponse.json({ error: "invalid_id" }, { status: 400 });
  }
  const rec = await readIrissPasutijums(id);
  if (!rec) return NextResponse.json({ error: "not_found" }, { status: 404 });
  const file = await readIrissGeneratedDocumentBytes(rec, docId.trim());
  if (!file) return NextResponse.json({ error: "not_found" }, { status: 404 });
  return new NextResponse(Uint8Array.from(file.bytes), {
    status: 200,
    headers: {
      "Content-Type": file.mimeType || "application/pdf",
      "Content-Disposition": contentDispositionHeader(file.name, "attachment", "dokuments.pdf"),
      "Cache-Control": "no-store, no-cache, must-revalidate, max-age=0, private",
      "X-Robots-Tag": "noindex, nofollow",
    },
  });
}
