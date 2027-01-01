import type { ReactNode } from "react";
import { EuropeDotMap } from "@/components/EuropeDotMap";
import { LegalReveal } from "@/components/LegalReveal";
import { clientLinkCopy, clientLinkLegalHrefs, normalizeClientLinkLang } from "@/lib/client-link-i18n";
import { CLIENT_CONTACT_EMAIL, CLIENT_CONTACT_PHONE, CLIENT_CONTACT_PHONE_HREF } from "@/lib/client-page-copy";
import styles from "./client-pages.module.css";

/** Virsraksts kā sākumlapā: pēdējais vārds zilā akcentā. */
export function ClientPageTitle({ text }: { text: string }) {
  const t = text.trim();
  const i = t.lastIndexOf(" ");
  return (
    <h1 className={styles.title}>
      {i > 0 ? (
        <>
          {t.slice(0, i)} <i>{t.slice(i + 1)}</i>
        </>
      ) : (
        t
      )}
    </h1>
  );
}

/**
 * Klienta saišu lapu kopīgais apvalks provin.lv dizainā (Nils 01.01.2027): logo, tālrunis, Eiropas karte, kontakti un noteikumi.
 * `embedded` - lapa dzīvo vietnes izkārtojumā ar savu galveni (piemaksas lapa).
 */
export function ClientPageShell({
  lang,
  wide = false,
  embedded = false,
  legalLine = "",
  children,
}: {
  lang?: string | null;
  wide?: boolean;
  embedded?: boolean;
  legalLine?: string;
  children: ReactNode;
}) {
  const l = normalizeClientLinkLang(lang);
  const c = clientLinkCopy(l);
  const legal = clientLinkLegalHrefs(l);
  const Main = embedded ? "div" : "main";
  return (
    <div lang={l} className={`${styles.root}${embedded ? ` ${styles.embedded}` : ""}`}>
      {embedded ? null : (
        <header className={styles.top}>
          <a className={styles.logo} href={`/${l}`} aria-label="PROVIN">
            PRO<i>VIN</i>
          </a>
          <a className={styles.phone} href={CLIENT_CONTACT_PHONE_HREF}>
            {CLIENT_CONTACT_PHONE}
          </a>
        </header>
      )}
      <Main className={`${styles.wrap}${wide ? ` ${styles.wide}` : ""}`}>
        <EuropeDotMap className={styles.map} packets={false} />
        {children}
      </Main>
      <footer className={styles.foot}>
        <a href={`mailto:${CLIENT_CONTACT_EMAIL}`}>{CLIENT_CONTACT_EMAIL}</a>
        {embedded ? <a href={CLIENT_CONTACT_PHONE_HREF}>{CLIENT_CONTACT_PHONE}</a> : null}
        <a href={legal.terms}>{c.footerTerms}</a>
        <a href={legal.privacy}>{c.footerPrivacy}</a>
        <LegalReveal line={legalLine} />
      </footer>
    </div>
  );
}

/** Nederīga / beigusies saite: viens virsraksts, rakstīt vai zvanīt. */
export function ClientPageContactActions({ lang }: { lang?: string | null }) {
  const c = clientLinkCopy(lang);
  return (
    <div className={styles.card}>
      <a className={styles.cta} style={{ marginTop: 0 }} href={`mailto:${CLIENT_CONTACT_EMAIL}`}>
        {c.writeUs}
      </a>
      <a className={styles.alt} href={CLIENT_CONTACT_PHONE_HREF}>
        {c.callUs} {CLIENT_CONTACT_PHONE}
      </a>
    </div>
  );
}
