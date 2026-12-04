import { NextResponse } from "next/server";
import { requireIrissSectionApi } from "@/lib/staff-auth";
import { listingOfferSlug } from "@/lib/iriss-listings-offer";
import { zipListingPhotoUrls } from "@/lib/iriss-listings-photos-zip";
import { recordIrissListingsStaffAudit } from "@/lib/admin-iriss-listings-staff-audit";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(req: Request) {
  const gate = await requireIrissSectionApi("sludinajumi");
  if (!gate.ok) return gate.response;
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "invalid_json" }, { status: 400 });
  }
  if (!body || typeof body !== "object") return NextResponse.json({ error: "invalid_body" }, { status: 400 });
  const b = body as { urls?: unknown; title?: unknown; year?: unknown };
  const urls = Array.isArray(b.urls) ? b.urls.filter((u): u is string => typeof u === "string") : [];
  try {
    const zip = await zipListingPhotoUrls(urls);
    const name = `${listingOfferSlug(typeof b.title === "string" ? b.title : "auto", typeof b.year === "string" ? b.year : "") || "auto"}.zip`;
    await recordIrissListingsStaffAudit({
      req,
      logTag: "admin/iriss-listings/photos-zip",
      op: "photos_zip",
      meta: { urlCount: urls.length },
    });
    return new NextResponse(new Uint8Array(zip), {
      status: 200,
      headers: {
        "content-type": "application/zip",
        "content-disposition": `attachment; filename="${name}"`,
        "cache-control": "no-store",
      },
    });
  } catch (e) {
    const msg = e instanceof Error ? e.message : "zip_failed";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
