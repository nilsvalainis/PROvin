"use client";

import { useEffect } from "react";
import { htmlLangForLocale } from "@/lib/seo-public-metadata";

/** Sinhronizē `document.documentElement.lang` lapās ārpus `app/[locale]` (maksājumu saites u.c.). */
export function DocumentHtmlLang({ lang }: { lang: string }) {
  const htmlLang = htmlLangForLocale(lang);

  useEffect(() => {
    document.documentElement.lang = htmlLang;
  }, [htmlLang]);

  return null;
}