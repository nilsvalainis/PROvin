import type { Metadata } from "next";
import { headers } from "next/headers";
import { LegalReveal, companyLegalLine } from "@/components/LegalReveal";
import { BusinessLinkForm } from "@/components/business-link/BusinessLinkForm";
import { BusinessPartnerLinkPage } from "@/components/business-link/BusinessPartnerLinkPage";
import { getB2bPartnerById } from "@/lib/b2b-partner-store";
import { hasBusinessPartnerCookie } from "@/lib/business-partner-cookie";
import { recordBusinessPogaEvent } from "@/lib/business-poga-stats-store";
import { ClientLinkNeutralPage } from "@/components/client-link/ClientLinkNeutralPage";
import {
  BUSINESS_LINK_AMOUNT_CENTS,
  businessLinkPublicView,
  isBusinessLinkUsable,
  isSafeBusinessLinkToken,
  parseBusinessLinkCar,
} from "@/lib/business-link";
import { readBusinessLinkByToken } from "@/lib/business-link-store";
import { getClientIpFromHeaders } from "@/lib/client-ip";
import { hashClientLinkToken } from "@/lib/client-link-crypto";
import { getCompanyLegal } from "@/lib/company";
import { getBusinessLinkTranslations } from "@/lib/business-link-locale";
import { checkRateLimit } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export const metadata: Metadata = {
  title: "PROVIN BUSINESS",
  robots: { index: false, follow: false, nocache: true, googleBot: { index: false, follow: false, noimageindex: true } },
};

function LegalFooter({ regLabel }: { regLabel: string }) {
  return (
    <div className="mx-auto max-w-[420px] px-4 pb-10">
      <LegalReveal line={companyLegalLine(getCompanyLegal(), regLabel)} tone="light" align="center" />
    </div>
  );
}

function Unavailable({ regLabel }: { regLabel: string }) {
  return (
    <>
      <ClientLinkNeutralPage />
      <LegalFooter regLabel={regLabel} />
    </>
  );
}

export default async function BusinessLinkPage({ params }: { params: Promise<{ token: string }> }) {
  const { token: raw } = await params;
  const token = raw?.trim() ?? "";
  const { t } = await getBusinessLinkTranslations();
  const regLabel = t("form.companyReg");

  const h = await headers();
  const ip = getClientIpFromHeaders(h);
  if (!(await checkRateLimit(`business-link-get:${ip}`, 40, 10 * 60 * 1000)).ok) return <Unavailable regLabel={regLabel} />;
  if (!isSafeBusinessLinkToken(token)) return <Unavailable regLabel={regLabel} />;
  const hashRl = await checkRateLimit(`business-link-hash:${hashClientLinkToken(token).slice(0, 16)}`, 40, 10 * 60 * 1000);
  if (!hashRl.ok) return <Unavailable regLabel={regLabel} />;

  const record = await readBusinessLinkByToken(token);
  if (!record || !isBusinessLinkUsable(record)) return <Unavailable regLabel={regLabel} />;

  /** Saite no partnera pogas: PROVIN Business lapa ar partnera logo (GALA-lapa.md). */
  if (record.partnerId) {
    /** Pārsūtīta partnera saite (bez pogas sīkdatnes) neatveras. */
    if (!hasBusinessPartnerCookie(h.get("cookie"), record.tokenHash)) {
      await recordBusinessPogaEvent({ type: "blocked", partnerId: record.partnerId, reason: "forwarded", vin: record.prefillVin });
      return <Unavailable regLabel={regLabel} />;
    }
    const partner = await getB2bPartnerById(record.partnerId);
    if (!partner || partner.status !== "active" || !partner.businessEmbed.enabled) return <Unavailable regLabel={regLabel} />;
    const legal = getCompanyLegal();
    return (
      <BusinessPartnerLinkPage
        token={token}
        view={{
          amountCents: BUSINESS_LINK_AMOUNT_CENTS,
          vin: record.prefillVin,
          car: record.car ?? parseBusinessLinkCar({}),
          partnerName: partner.businessEmbed.displayName || partner.companyName,
          partnerLogoOnDarkUrl: partner.businessEmbed.logoOnDarkUrl,
          legalLine: companyLegalLine(legal, regLabel),
        }}
      />
    );
  }

  return (
    <>
      <BusinessLinkForm token={token} view={businessLinkPublicView(record)} />
      <LegalFooter regLabel={regLabel} />
    </>
  );
}
