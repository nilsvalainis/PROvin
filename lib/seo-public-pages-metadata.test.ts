import type { AbstractIntlMessages } from "next-intl";
import type { Metadata } from "next";
import { describe, expect, it } from "vitest";
import { getBlogPost, isBlogLocaleIndexable, listBlogPosts, resolveBlogLocale } from "@/lib/blog/posts";
import { PUBLIC_LOCALES, type PublicLocale } from "@/i18n/locales";
import { routing } from "@/i18n/routing";
import { loadAppMessages } from "@/lib/i18n/load-app-messages";
import {
  buildPublicPageMetadata,
  publicPageAlternates,
  publicPageUrl,
} from "@/lib/seo-public-metadata";
import { INDEXABLE_PUBLIC_PATHS, isIndexablePublicPage } from "@/lib/seo-public-paths";

const UNICODE_DASH_RE = /[\u2012\u2013\u2014\u2015\u2212]/;

type MessageRef = { namespace: string; key: string };

/** Atspoguļo app locale maršrutu generateMetadata avotus indeksējamiem ceļiem. */
const STATIC_INDEXABLE_PAGE_META: { path: string; title: MessageRef; description: MessageRef }[] = [
  {
    path: "",
    title: { namespace: "Meta", key: "title" },
    description: { namespace: "Meta", key: "description" },
  },
  {
    path: "/vin-koda-parbaude",
    title: { namespace: "VinCheck", key: "metaTitle" },
    description: { namespace: "VinCheck", key: "metaDescription" },
  },
  {
    path: "/vin-dekoders",
    title: { namespace: "VinDecoder", key: "metaTitle" },
    description: { namespace: "VinDecoder", key: "metaDescription" },
  },
  {
    path: "/pakalpojumi",
    title: { namespace: "Meta", key: "servicesTitle" },
    description: { namespace: "Meta", key: "servicesDescription" },
  },
  {
    path: "/biezi-jautajumi",
    title: { namespace: "Meta", key: "faqTitle" },
    description: { namespace: "Meta", key: "faqDescription" },
  },
  {
    path: "/par-mums",
    title: { namespace: "Meta", key: "aboutTitle" },
    description: { namespace: "Meta", key: "aboutDescription" },
  },
  {
    path: "/blogs",
    title: { namespace: "Meta", key: "blogsTitle" },
    description: { namespace: "Meta", key: "blogsDescription" },
  },
  {
    path: "/partneriem",
    title: { namespace: "Meta", key: "partnerTitle" },
    description: { namespace: "Meta", key: "partnerDescription" },
  },
  {
    path: "/privatuma-politika",
    title: { namespace: "Legal", key: "privacyMetaTitle" },
    description: { namespace: "Legal", key: "privacyMetaDescription" },
  },
  {
    path: "/lietosanas-noteikumi",
    title: { namespace: "Legal", key: "termsMetaTitle" },
    description: { namespace: "Legal", key: "termsMetaDescription" },
  },
  {
    path: "/partneriem/noteikumi",
    title: { namespace: "Legal", key: "partnerTermsMetaTitle" },
    description: { namespace: "Legal", key: "partnerTermsMetaDescription" },
  },
];

function readMessageString(messages: AbstractIntlMessages, ref: MessageRef): string {
  const bucket = messages[ref.namespace] as Record<string, unknown> | undefined;
  const value = bucket?.[ref.key];
  return typeof value === "string" ? value.trim() : "";
}

function metadataAbsoluteTitle(meta: Metadata): string {
  const title = meta.title;
  if (typeof title === "string") return title.trim();
  if (title && typeof title === "object" && "absolute" in title && typeof title.absolute === "string") {
    return title.absolute.trim();
  }
  return "";
}

function metadataDescription(meta: Metadata): string {
  return typeof meta.description === "string" ? meta.description.trim() : "";
}

function assertNoUnicodeDash(text: string, label: string) {
  expect(text, label).not.toMatch(UNICODE_DASH_RE);
}

function assertAlternatesConsistent(locale: PublicLocale, path: string, meta: Metadata) {
  const expected = publicPageAlternates(locale, path);
  expect(meta.alternates?.canonical).toBe(expected.canonical);
  expect(meta.alternates?.canonical).toBe(publicPageUrl(locale, path));
  expect(meta.alternates?.languages).toEqual(expected.languages);
  for (const loc of PUBLIC_LOCALES) {
    if (!isIndexablePublicPage(loc, path)) continue;
    expect(meta.alternates?.languages?.[loc]).toBe(publicPageUrl(loc, path));
  }
  expect(meta.alternates?.languages?.["x-default"]).toBe(publicPageUrl(routing.defaultLocale, path));
}

describe("seo public page metadata (static indexable routes)", () => {
  it("covers every INDEXABLE_PUBLIC_PATHS entry used in sitemap", () => {
    const covered = new Set(STATIC_INDEXABLE_PAGE_META.map((row) => row.path));
    const missing = INDEXABLE_PUBLIC_PATHS.map((p) => p.path).filter((path) => !covered.has(path));
    expect(missing).toEqual([]);
  });

  for (const row of STATIC_INDEXABLE_PAGE_META) {
    for (const locale of PUBLIC_LOCALES) {
      if (!isIndexablePublicPage(locale, row.path)) continue;

      it(`${locale}${row.path || "/"} has non-empty title and description`, async () => {
        const messages = await loadAppMessages(locale);
        const title = readMessageString(messages, row.title);
        const description = readMessageString(messages, row.description);
        expect(title.length, `${locale}${row.path} title`).toBeGreaterThan(0);
        expect(description.length, `${locale}${row.path} description`).toBeGreaterThan(0);

        const meta = buildPublicPageMetadata({ locale, path: row.path, title, description });
        expect(metadataAbsoluteTitle(meta)).toBe(title);
        expect(metadataDescription(meta)).toBe(description);
        assertAlternatesConsistent(locale, row.path, meta);
      });

      it(`${locale}${row.path || "/"} title and description avoid unicode dashes`, async () => {
        const messages = await loadAppMessages(locale);
        const title = readMessageString(messages, row.title);
        const description = readMessageString(messages, row.description);
        assertNoUnicodeDash(title, `${locale}${row.path} title`);
        assertNoUnicodeDash(description, `${locale}${row.path} description`);
      });
    }
  }
});

describe("seo blog post metadata (indexable locales only)", () => {
  it("indexable blog slugs have title and description per crawlable locale", async () => {
    const posts = await listBlogPosts();
    expect(posts.length).toBeGreaterThan(0);

    for (const post of posts) {
      for (const locale of PUBLIC_LOCALES) {
        if (!isBlogLocaleIndexable(post, locale)) continue;
        const { content } = resolveBlogLocale(post, locale);
        const title = `${content.title} | PROVIN`;
        const description = (content.socialExcerpt ?? content.excerpt).trim();
        expect(title.length, `${locale}/blogs/${post.slug} title`).toBeGreaterThan(0);
        expect(description.length, `${locale}/blogs/${post.slug} description`).toBeGreaterThan(0);
        assertNoUnicodeDash(title, `${locale}/blogs/${post.slug} title`);
        assertNoUnicodeDash(description, `${locale}/blogs/${post.slug} description`);

        const canonicalLocale = locale;
        const canonical = publicPageUrl(canonicalLocale, `/blogs/${post.slug}`);
        const languages: Record<string, string> = {};
        for (const loc of PUBLIC_LOCALES) {
          if (isBlogLocaleIndexable(post, loc)) {
            languages[loc] = publicPageUrl(loc, `/blogs/${post.slug}`);
          }
        }
        languages["x-default"] = publicPageUrl(routing.defaultLocale, `/blogs/${post.slug}`);
        expect(languages[locale]).toBe(canonical);
        expect(languages["x-default"]).toBe(publicPageUrl("lv", `/blogs/${post.slug}`));
      }
    }
  });

  it("stored blog posts resolve for every slug referenced in the repo", async () => {
    const posts = await listBlogPosts();
    for (const post of posts) {
      const loaded = await getBlogPost(post.slug);
      expect(loaded?.slug).toBe(post.slug);
    }
  });
});