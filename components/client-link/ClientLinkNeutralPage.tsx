import { ClientPageContactActions, ClientPageShell, ClientPageTitle } from "@/components/client-pages/ClientPageShell";
import styles from "@/components/client-pages/client-pages.module.css";
import { clientLinkCopy } from "@/lib/client-link-i18n";

/** Nederīga / beigusies saite. Valoda - saites valoda, ja ieraksts zināms; citādi LV. */
export function ClientLinkNeutralPage({ lang, legalLine }: { lang?: string | null; legalLine?: string } = {}) {
  const c = clientLinkCopy(lang);
  return (
    <ClientPageShell lang={lang} legalLine={legalLine}>
      <ClientPageTitle text={c.invalidTitle} />
      <p className={styles.lead}>{c.invalidBody}</p>
      <ClientPageContactActions lang={lang} />
    </ClientPageShell>
  );
}
