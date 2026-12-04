"use client";

import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { BlogPageShell } from "@/components/blog/BlogPageShell";
import { Footer } from "@/components/Footer";

const pill =
  "provin-press inline-flex min-h-[44px] items-center rounded-full border border-white/20 px-[18px] text-[14px] font-bold text-white no-underline transition hover:bg-white hover:text-[#0a0a0a]";

type Props = {
  error: Error & { digest?: string };
  reset: () => void;
};

export default function LocaleError({ error, reset }: Props) {
  const t = useTranslations("Misc");

  return (
    <BlogPageShell>
      <section className="mx-auto flex min-h-[60vh] max-w-2xl flex-col items-center justify-center px-6 py-24 text-center">
        <p
          aria-hidden
          className="bg-gradient-to-b from-white to-white/[0.08] bg-clip-text text-[clamp(4rem,12vw,8rem)] font-black leading-[0.85] tracking-[-0.07em] text-transparent"
        >
          !
        </p>
        <h1 className="mt-5 text-[32px] font-extrabold leading-[1.15] tracking-[-0.03em] text-white">{t("errorHeading")}</h1>
        <p className="mt-3 text-[16px] leading-relaxed text-zinc-400">{t("errorLead")}</p>
        {error.digest ? (
          <p className="mt-3 font-mono text-[11px] text-zinc-500">{t("errorDigestLabel")}: {error.digest}</p>
        ) : null}
        <div className="mt-7 flex flex-wrap justify-center gap-2.5">
          <button type="button" onClick={() => reset()} className={pill}>
            {t("errorRetry")}
          </button>
          <Link href="/" className={pill}>
            {t("notFoundLinkHome")}
          </Link>
          <Link href="/pakalpojumi" className={pill}>
            {t("notFoundLinkServices")}
          </Link>
        </div>
      </section>
      <div id="site-content" className="min-w-0 bg-transparent pb-0 text-white home-body-ink">
        <section className="demo-design-dir__section bg-transparent pb-0">
          <Footer />
        </section>
      </div>
    </BlogPageShell>
  );
}