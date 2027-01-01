/**
 * Klienta atskaites lapa (provin.lv dizains, Nils 01.01.2027).
 * Tīra prezentācija (SSR), bez klienta personas datiem.
 */
import { ClientPageContactActions, ClientPageShell, ClientPageTitle } from "@/components/client-pages/ClientPageShell";
import styles from "@/components/client-pages/client-pages.module.css";
import { CLIENT_REPORT_LINK_COPY, CLIENT_REPORT_PRODUCT_LABEL } from "@/lib/client-report-link";
import type { ClientReportLinkView } from "@/lib/client-report-link-page";
import type { AppLocale } from "@/i18n/locales";

export function ClientReportLinkInvalidView({ locale = "lv" }: { locale?: AppLocale }) {
  const t = CLIENT_REPORT_LINK_COPY[locale];
  return (
    <ClientPageShell lang={locale}>
      <ClientPageTitle text={t.invalidTitle} />
      <p className={styles.lead}>{t.invalidBody}</p>
      <ClientPageContactActions lang={locale} />
    </ClientPageShell>
  );
}

export function ClientReportLinkPageView({ view }: { view: ClientReportLinkView }) {
  const t = CLIENT_REPORT_LINK_COPY[view.locale];
  const meta = [CLIENT_REPORT_PRODUCT_LABEL[view.product][view.locale], view.vin ? `VIN ${view.vin}` : "", view.date].filter(Boolean);
  return (
    <ClientPageShell lang={view.locale}>
      <div data-report-status>
        <ClientPageTitle text={t.ready} />
        <p className={styles.car}>{meta.join(" · ")}</p>
      </div>

      <div className={styles.card}>
        {view.facts.length ? (
          <div
            data-report-facts
            className={styles.facts}
            style={{ gridTemplateColumns: `repeat(${view.facts.length}, minmax(0, 1fr))` }}
          >
            {view.facts.map((f, i) => (
              <div key={i}>
                <b>{f.value}</b>
                <small>{f.label}</small>
              </div>
            ))}
          </div>
        ) : null}
        <a
          href={view.pdfHref}
          target="_blank"
          rel="noopener noreferrer"
          className={styles.cta}
          style={view.facts.length ? undefined : { marginTop: 0 }}
        >
          {t.open}
        </a>
        <a href={view.downloadHref} rel="noopener noreferrer" className={styles.alt}>
          {t.download}
        </a>
      </div>

      {view.offer ? (
        <section data-report-offer className={styles.card}>
          <h2 className={styles.cardTitle}>{t.offerTitle}</h2>
          <p className={styles.cardText}>{t.offerLead}</p>
          <dl className={styles.sums}>
            <div>
              <dt>{t.offerPaid}</dt>
              <dd>{view.offer.priorLabel}</dd>
            </div>
            <div>
              <dt>{t.offerTotal}</dt>
              <dd>{view.offer.totalLabel}</dd>
            </div>
            <div>
              <dt>{t.offerCharge}</dt>
              <dd>{view.offer.chargeLabel}</dd>
            </div>
          </dl>
          <a href={view.offer.href} rel="noopener noreferrer" className={styles.alt}>
            {t.offerCta(view.offer.chargeLabel)}
          </a>
          {view.offer.validUntil ? <p className={styles.fine}>{t.offerValidUntil(view.offer.validUntil)}</p> : null}
        </section>
      ) : null}
    </ClientPageShell>
  );
}
