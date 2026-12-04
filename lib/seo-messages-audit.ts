import { readFileSync, existsSync } from "node:fs";
import path from "node:path";
import { PUBLIC_LOCALES } from "@/i18n/locales";
import { metaLengthIssues, type MetaLengthIssue } from "@/lib/seo-html-audit";

type MetaBundle = {
  key: string;
  file: string;
  titlePath: string[];
  descriptionPath: string[];
};

/** Indeksējamās lapas un atbilstošie tulkojumu lauki (bez satura maiņas - tikai audits). */
export const PUBLIC_META_BUNDLES: MetaBundle[] = [
  { key: "home", file: "meta.json", titlePath: ["Meta", "title"], descriptionPath: ["Meta", "description"] },
  { key: "faq", file: "meta.json", titlePath: ["Meta", "faqTitle"], descriptionPath: ["Meta", "faqDescription"] },
  { key: "services", file: "meta.json", titlePath: ["Meta", "servicesTitle"], descriptionPath: ["Meta", "servicesDescription"] },
  { key: "about", file: "meta.json", titlePath: ["Meta", "aboutTitle"], descriptionPath: ["Meta", "aboutDescription"] },
  { key: "blogs", file: "meta.json", titlePath: ["Meta", "blogsTitle"], descriptionPath: ["Meta", "blogsDescription"] },
  { key: "partner", file: "meta.json", titlePath: ["Meta", "partnerTitle"], descriptionPath: ["Meta", "partnerDescription"] },
  {
    key: "vin-check",
    file: "vinCheck.json",
    titlePath: ["VinCheck", "metaTitle"],
    descriptionPath: ["VinCheck", "metaDescription"],
  },
  {
    key: "vin-decoder",
    file: "vinCheck.json",
    titlePath: ["VinDecoder", "metaTitle"],
    descriptionPath: ["VinDecoder", "metaDescription"],
  },
  {
    key: "privacy",
    file: "legal.json",
    titlePath: ["Legal", "privacyMetaTitle"],
    descriptionPath: ["Legal", "privacyMetaDescription"],
  },
  {
    key: "terms",
    file: "legal.json",
    titlePath: ["Legal", "termsMetaTitle"],
    descriptionPath: ["Legal", "termsMetaDescription"],
  },
  {
    key: "partner-terms",
    file: "legal.json",
    titlePath: ["Legal", "partnerTermsMetaTitle"],
    descriptionPath: ["Legal", "partnerTermsMetaDescription"],
  },
];

function readJson(locale: string, file: string): unknown {
  const p = path.join(process.cwd(), "messages", locale, file);
  if (!existsSync(p)) return null;
  return JSON.parse(readFileSync(p, "utf8")) as unknown;
}

function pick(obj: unknown, parts: string[]): string {
  let cur: unknown = obj;
  for (const p of parts) {
    if (cur == null || typeof cur !== "object") return "";
    cur = (cur as Record<string, unknown>)[p];
  }
  return typeof cur === "string" ? cur : "";
}

export function collectPublicMetaEntries(): { locale: string; key: string; title: string; description: string }[] {
  const entries: { locale: string; key: string; title: string; description: string }[] = [];
  for (const locale of PUBLIC_LOCALES) {
    for (const bundle of PUBLIC_META_BUNDLES) {
      const data = readJson(locale, bundle.file);
      entries.push({
        locale,
        key: bundle.key,
        title: pick(data, bundle.titlePath),
        description: pick(data, bundle.descriptionPath),
      });
    }
  }
  return entries;
}

export function auditPublicMetaLengths(): MetaLengthIssue[] {
  return metaLengthIssues(collectPublicMetaEntries());
}

/** Vienāds title dažādās lapās/lokalēs (pēc normalizācijas) - brīdinājums par iespējamu kannibalizāciju. */
export function duplicateTitleGroups(): { title: string; keys: string[] }[] {
  const map = new Map<string, Set<string>>();
  for (const e of collectPublicMetaEntries()) {
    const norm = e.title.trim().toLowerCase();
    if (!norm) continue;
    const row = map.get(norm) ?? new Set();
    row.add(`${e.locale}/${e.key}`);
    map.set(norm, row);
  }
  return [...map.entries()]
    .filter(([, keys]) => keys.size > 1)
    .map(([title, keys]) => ({ title, keys: [...keys] }));
}