/**
 * OneAuto RU/BY ierobežojums pasūtījumam (licences 9. p.). Lasa Stripe pasūtījumu, melnraksta
 * labojumus un B2B partnera ierakstu. Nolasīšanas kļūda neko nebloķē (citādi viens Stripe
 * taimauts apturētu visus pasūtījumus) - valsts tad paliek nezināma.
 */
import "server-only";

import { getCheckoutSessionDetail } from "@/lib/admin-orders";
import { readOrderDraft } from "@/lib/admin-order-draft-store";
import type { OrderDraftOrderEdits } from "@/lib/admin-order-draft-types";
import { getB2bPartnerById } from "@/lib/b2b-partner-store";
import { parsePartnerIdFromNotes } from "@/lib/b2b-partner-orders";
import { oneautoBlockedCountry, type OneautoBlockedCountry } from "@/lib/oneauto-region";

export async function oneautoBlockedCountryForSession(
  sessionId: string | null | undefined,
): Promise<OneautoBlockedCountry | null> {
  const sid = (sessionId ?? "").trim();
  if (!sid) return null;
  const [order, draft] = await Promise.all([
    getCheckoutSessionDetail(sid).catch(() => null),
    readOrderDraft(sid).catch(() => null),
  ]);
  const edits: OrderDraftOrderEdits = draft?.orderEdits ?? {};
  const notes = edits.notes || order?.notes || "";
  const partnerId = order?.partnerId || parsePartnerIdFromNotes(notes);
  const partner = partnerId ? await getB2bPartnerById(partnerId).catch(() => null) : null;
  return oneautoBlockedCountry({
    billingCountry: order?.billingCountry ?? null,
    companyAddress: order?.companyAddress ?? null,
    companyReg: order?.companyReg ?? null,
    phones: [edits.customerPhone, order?.phone, order?.customerDetailsPhone],
    partnerCompanyAddress: partner?.companyAddress ?? null,
    partnerCompanyReg: partner?.companyReg ?? null,
    partnerPhone: partner?.phone ?? null,
  });
}
