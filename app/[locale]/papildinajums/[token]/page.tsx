import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ClientPageContactActions, ClientPageShell, ClientPageTitle } from "@/components/client-pages/ClientPageShell";
import styles from "@/components/client-pages/client-pages.module.css";
import { OrderUpsellPayButton } from "@/components/OrderUpsellPayButton";
import { getCheckoutSessionDetail } from "@/lib/admin-orders";
import { formatEurFromCents, isOfferExpired, isUpsellToken } from "@/lib/order-upsell";
import { readUpsellByToken } from "@/lib/order-upsell-store";
import { normalizeUpsellLang, upsellPageCopy } from "@/lib/order-upsell-i18n";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  return { robots: { index: false, follow: false }, title: upsellPageCopy(locale).title };
}

function maskEmail(email: string): string {
  const [user, domain] = email.split("@");
  if (!user || !domain) return "";
  return `${user.slice(0, 1)}***@${domain}`;
}

export default async function OrderUpsellPage({
  params,
  searchParams,
}: {
  params: Promise<{ token: string; locale: string }>;
  searchParams: Promise<{ paid?: string }>;
}) {
  const { token, locale } = await params;
  const lang = normalizeUpsellLang(locale);
  const c = upsellPageCopy(lang);
  const sp = await searchParams;
  if (!isUpsellToken(token)) notFound();

  const found = await readUpsellByToken(token);
  if (found.state === "missing") notFound();

  if (found.state === "replaced") {
    return (
      <ClientPageShell lang={lang} embedded>
        <ClientPageTitle text={c.replacedTitle} />
        <p className={styles.lead}>{c.replacedBody}</p>
        <ClientPageContactActions lang={lang} />
      </ClientPageShell>
    );
  }

  const parent = await getCheckoutSessionDetail(found.parentSessionId);
  const vin = parent?.vin?.trim() || "";
  const email = maskEmail((parent?.customerEmail ?? parent?.customerDetailsEmail ?? "").trim());
  /** Apmaksu apstiprina tikai serveris; `?paid=1` nozīmē vien to, ka klients atgriezies no maksājuma lapas. */
  const paid = found.offer.status === "paid" || found.offer.status === "manual";
  const returnedFromCheckout = !paid && sp.paid === "1";
  const expired = found.offer.status === "open" && isOfferExpired(found.offer.expiresAt);

  if (paid || returnedFromCheckout) {
    return (
      <ClientPageShell lang={lang} embedded>
        <ClientPageTitle text={paid ? c.paidTitle : c.processingTitle} />
        {vin ? <p className={styles.car}>VIN {vin}</p> : null}
        <p className={styles.lead}>{paid ? c.paidBody : c.processingBody}</p>
      </ClientPageShell>
    );
  }

  if (expired) {
    return (
      <ClientPageShell lang={lang} embedded>
        <ClientPageTitle text={c.expiredTitle} />
        <p className={styles.lead}>
          {c.expiredBody[0]}
          <a href={`https://www.provin.lv/${lang}`}>provin.lv</a>
          {c.expiredBody[1]}
        </p>
        <ClientPageContactActions lang={lang} />
      </ClientPageShell>
    );
  }

  return (
    <ClientPageShell lang={lang} embedded>
      <ClientPageTitle text={c.title2} />
      {vin ? <p className={styles.car}>VIN {vin}</p> : null}
      <p className={styles.lead}>
        {c.lead}
        {email ? c.confirmTo(email) : ""}
      </p>
      <div className={styles.card}>
        <dl className={styles.sums}>
          <div>
            <dt>{c.alreadyPaid}</dt>
            <dd>{formatEurFromCents(found.offer.priorCents)}</dd>
          </div>
          <div>
            <dt>{c.total}</dt>
            <dd>{formatEurFromCents(found.offer.targetCents)}</dd>
          </div>
          <div>
            <dt>{c.now}</dt>
            <dd>{formatEurFromCents(found.offer.chargeCents)}</dd>
          </div>
        </dl>
        <OrderUpsellPayButton
          token={token}
          lang={lang}
          label={c.pay(formatEurFromCents(found.offer.chargeCents))}
          requireDealerConsent={found.offer.kind === "mini_to_dealer"}
        />
      </div>
    </ClientPageShell>
  );
}
