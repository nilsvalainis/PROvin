import { NextResponse } from "next/server";
import { getAdminSession } from "@/lib/admin-auth";
import {
  isSafeB2bPartnerId,
  parseB2bPartnerPrices,
  toPublicPartner,
  type B2bPartnerStatus,
} from "@/lib/b2b-partner-account";
import { deleteB2bPartner, getB2bPartnerById, updateB2bPartner } from "@/lib/b2b-partner-store";
import { deleteB2bCreditWallet } from "@/lib/b2b-partner-credit-store";
import { recordAdminDestructiveDeletion } from "@/lib/admin-destructive-audit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_req: Request, ctx: Ctx) {
  const ok = await getAdminSession();
  if (!ok) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const { id } = await ctx.params;
  if (!isSafeB2bPartnerId(id)) return NextResponse.json({ error: "not_found" }, { status: 404 });
  const partner = await getB2bPartnerById(id);
  if (!partner) return NextResponse.json({ error: "not_found" }, { status: 404 });
  return NextResponse.json({ partner: toPublicPartner(partner) });
}

export async function PATCH(req: Request, ctx: Ctx) {
  const ok = await getAdminSession();
  if (!ok) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const { id } = await ctx.params;
  if (!isSafeB2bPartnerId(id)) return NextResponse.json({ error: "not_found" }, { status: 404 });

  let raw: Record<string, unknown>;
  try {
    raw = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "invalid_body" }, { status: 400 });
  }

  const str = (key: string) => (typeof raw[key] === "string" ? raw[key] : undefined);
  const statusRaw = str("status");
  const status: B2bPartnerStatus | undefined =
    statusRaw === "active" || statusRaw === "disabled" ? statusRaw : undefined;

  const dealerEnabled = typeof raw.dealerEnabled === "boolean" ? raw.dealerEnabled : undefined;
  let prices: ReturnType<typeof parseB2bPartnerPrices> | undefined;
  if (raw.prices != null) {
    prices = parseB2bPartnerPrices(raw.prices);
  }

  const result = await updateB2bPartner(id, {
    companyName: str("companyName"),
    companyReg: str("companyReg"),
    companyAddress: str("companyAddress"),
    contactName: str("contactName"),
    email: str("email"),
    phone: str("phone"),
    password: str("password"),
    status,
    dealerEnabled,
    prices,
  });
  if (!result.ok) {
    const statusCode = result.error === "not_found" ? 404 : result.error === "email_taken" ? 409 : 400;
    return NextResponse.json({ error: result.error }, { status: statusCode });
  }
  return NextResponse.json({ partner: result.partner });
}

export async function DELETE(_req: Request, ctx: Ctx) {
  const ok = await getAdminSession();
  if (!ok) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const { id } = await ctx.params;
  if (!isSafeB2bPartnerId(id)) return NextResponse.json({ error: "not_found" }, { status: 404 });
  const result = await deleteB2bPartner(id);
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: 404 });
  await deleteB2bCreditWallet(id);
  void recordAdminDestructiveDeletion({
    kind: "b2b-partner",
    recordId: id,
    deleteMode: "hard",
    meta: { walletRemoved: true },
  });
  return NextResponse.json({ ok: true });
}
