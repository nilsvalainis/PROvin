import type { Metadata, Viewport } from "next";
import { companyLegalLine } from "@/components/LegalReveal";
import { headers } from "next/headers";
import { ClientLinkForm } from "@/components/client-link/ClientLinkForm";
import { ClientLinkNeutralPage } from "@/components/client-link/ClientLinkNeutralPage";
import { ClientPageShell } from "@/components/client-pages/ClientPageShell";
import { hashClientLinkToken } from "@/lib/client-link-crypto";
import {
  clientLinkPublicView,
  isClientLinkUsable,
  isSafeClientLinkToken,
} from "@/lib/client-link";
import { readClientLinkByToken } from "@/lib/client-link-store";
import { checkRateLimit } from "@/lib/rate-limit";
import { getCompanyLegal } from "@/lib/company";
import { getClientIpFromHeaders } from "@/lib/client-ip";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export const metadata: Metadata = {
  title: "PROVIN AUDITS",
  robots: { index: false, follow: false, nocache: true, googleBot: { index: false, follow: false, noimageindex: true } },
};

export const viewport: Viewport = { themeColor: "#030304", width: "device-width", initialScale: 1, viewportFit: "cover" };

function Unavailable({ lang }: { lang?: string | null }) {
  return <ClientLinkNeutralPage lang={lang} legalLine={companyLegalLine(getCompanyLegal())} />;
}

export default async function ClientSecureLinkPage({ params }: { params: Promise<{ token: string }> }) {
  const { token: raw } = await params;
  const token = raw?.trim() ?? "";

  const headerList = await headers();
  const ip = getClientIpFromHeaders(headerList);
  const ipRl = await checkRateLimit(`client-link-get:${ip}`, 40, 10 * 60 * 1000);
  if (!ipRl.ok) {
    return <Unavailable />;
  }

  if (!isSafeClientLinkToken(token)) {
    return <Unavailable />;
  }

  const hashRl = await checkRateLimit(`client-link-hash:${hashClientLinkToken(token).slice(0, 16)}`, 40, 10 * 60 * 1000);
  if (!hashRl.ok) {
    return <Unavailable />;
  }

  const record = await readClientLinkByToken(token);
  if (!record || !isClientLinkUsable(record)) {
    return <Unavailable lang={record?.lang ?? null} />;
  }

  const view = clientLinkPublicView(record);
  return (
    <ClientPageShell lang={view.lang} wide legalLine={companyLegalLine(getCompanyLegal())}>
      <ClientLinkForm token={token} view={view} />
    </ClientPageShell>
  );
}
