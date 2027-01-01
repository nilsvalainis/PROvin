/**
 * Izsoļu arhīva izvēles lapa (makets 3. solis, provin.lv dizains, Nils 01.01.2027). Tīra SSR prezentācija,
 * bez JavaScript: izvēle ir parasta forma (POST), lai to fiksē tikai poga «Apstiprināt».
 * Bez klienta personas datiem.
 */
import { ClientPageContactActions, ClientPageShell, ClientPageTitle } from "@/components/client-pages/ClientPageShell";
import styles from "@/components/client-pages/client-pages.module.css";
import {
  AUCTION_ARCHIVE_API_PREFIX,
  AUCTION_ARCHIVE_COPY,
  auctionArchivePublicPath,
  formatEurCents,
  isAuctionArchiveChoiceOpen,
  type AuctionArchiveChoice,
  type AuctionArchiveOfferDoc,
} from "@/lib/auction-archive-offer";
import type { AppLocale } from "@/i18n/locales";

export type AuctionArchiveChoiceViewModel = {
  locale: AppLocale;
  token: string;
  title: string;
  vin: string;
  auctions: number;
  photos: number;
  refundLabel: string;
  /** form - izvēles forma; thanks - izvēle saņemta; closed - PDF nosūtīts / atmaksa veikta. */
  mode: "form" | "thanks" | "closed";
  choice: AuctionArchiveChoice | null;
  closedKind?: "archive" | "refund";
  notice?: "pick" | "err" | null;
};

/** Tīra funkcija: piedāvājums → lapas skats (testējama bez servera). */
export function auctionArchiveChoiceView(
  doc: AuctionArchiveOfferDoc,
  args: { locale: AppLocale; token: string; change: boolean; notice: string; preselect?: string },
): AuctionArchiveChoiceViewModel {
  // E-pasta poga atzīmē variantu iepriekš (`?v=archive|refund`); izvēli fiksē tikai «Apstiprināt».
  const pre = args.preselect === "archive" || args.preselect === "refund" ? args.preselect : null;
  const base = {
    locale: args.locale,
    token: args.token,
    title: doc.summary.title,
    vin: doc.summary.vin,
    auctions: doc.summary.auctions.length,
    photos: Math.max(doc.summary.photoCount, doc.photos.length),
    refundLabel: formatEurCents(doc.paidCents),
    choice: doc.choice ?? null,
    notice: args.notice === "pick" || args.notice === "err" ? args.notice : null,
  } as const;
  if (doc.status === "archive_sent") return { ...base, mode: "closed", closedKind: "archive" };
  if (doc.status === "refunded") return { ...base, mode: "closed", closedKind: "refund" };
  const chosen = doc.choice && isAuctionArchiveChoiceOpen(doc.status) && doc.status !== "pending";
  if (chosen && !args.change && args.notice !== "pick" && (!pre || pre === doc.choice)) {
    return { ...base, mode: "thanks" };
  }
  return { ...base, mode: "form", choice: pre ?? base.choice };
}

export function AuctionArchiveInvalidView({ locale = "lv" }: { locale?: AppLocale }) {
  const t = AUCTION_ARCHIVE_COPY[locale];
  return (
    <ClientPageShell lang={locale}>
      <ClientPageTitle text={t.invalidTitle} />
      <p className={styles.lead}>{t.invalidBody}</p>
      <ClientPageContactActions lang={locale} />
    </ClientPageShell>
  );
}

function CarLine({ title, vin }: { title: string; vin: string }) {
  const line = [title, vin ? `VIN ${vin}` : ""].filter(Boolean).join(" · ");
  return line ? <p className={styles.car}>{line}</p> : null;
}

export function AuctionArchiveChoicePageView({ view }: { view: AuctionArchiveChoiceViewModel }) {
  const t = AUCTION_ARCHIVE_COPY[view.locale];
  const refund = view.refundLabel || t.refundFallback;
  const changeHref = `${auctionArchivePublicPath(view.locale, view.token)}?mainit=1`;

  if (view.mode === "closed") {
    return (
      <ClientPageShell lang={view.locale}>
        <ClientPageTitle text={view.closedKind === "refund" ? t.thanksRefundTitle : t.thanksArchiveTitle} />
        <CarLine title={view.title} vin={view.vin} />
        <p data-choice-closed className={styles.lead}>
          {view.closedKind === "refund" ? t.closedRefund : t.closedArchive}
        </p>
      </ClientPageShell>
    );
  }

  if (view.mode === "thanks" && view.choice) {
    const archive = view.choice === "archive";
    return (
      <ClientPageShell lang={view.locale}>
        <div data-choice-thanks={view.choice}>
          <ClientPageTitle text={archive ? t.thanksArchiveTitle : t.thanksRefundTitle} />
          <CarLine title={view.title} vin={view.vin} />
          <p className={styles.lead}>{archive ? t.thanksArchiveBody : t.thanksRefundBody(refund)}</p>
        </div>
        <div className={styles.card}>
          <a href={changeHref} rel="nofollow noreferrer" className={styles.alt} style={{ marginTop: 0 }}>
            {t.change}
          </a>
          <p className={styles.fine}>{archive ? t.changeHintArchive : t.changeHintRefund}</p>
        </div>
      </ClientPageShell>
    );
  }

  return (
    <ClientPageShell lang={view.locale}>
      <ClientPageTitle text={t.heading} />
      <CarLine title={view.title} vin={view.vin} />
      <form method="post" action={`${AUCTION_ARCHIVE_API_PREFIX}/${view.token}`} className={styles.card} data-choice-form>
        <input type="hidden" name="locale" value={view.locale} />
        <label className={styles.option}>
          <input type="radio" name="choice" value="archive" defaultChecked={view.choice === "archive"} />
          <span>
            <b>{t.optArchive}</b>
            <small>{t.optArchiveHint(t.auctions(view.auctions), t.photos(view.photos))}</small>
          </span>
        </label>
        <label className={styles.option}>
          <input type="radio" name="choice" value="refund" defaultChecked={view.choice === "refund"} />
          <span>
            <b>{t.optRefund(refund)}</b>
            <small>{view.refundLabel ? `${view.refundLabel} ${t.optRefundHint}` : t.optRefundHint}</small>
          </span>
        </label>
        {view.notice ? (
          <p className={styles.error} role="alert">
            {view.notice === "pick" ? t.pickOne : t.invalidBody}
          </p>
        ) : null}
        <button type="submit" className={styles.cta}>
          {t.confirm}
        </button>
      </form>
    </ClientPageShell>
  );
}
