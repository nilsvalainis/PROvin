/**
 * HTML virskatu parsēšana lokālajam SEO auditam (bez DOM; tikai regexp).
 * Izmanto scripts/seo-audit-http.mjs un vitest.
 */

export type ParsedPageSeo = {
  title: string | null;
  metaDescription: string | null;
  canonical: string | null;
  hreflangs: { lang: string; href: string }[];
  robots: string | null;
  ogImage: string | null;
  jsonLdBlocks: string[];
  h1Texts: string[];
  internalHrefs: string[];
};

function decodeBasicEntities(s: string): string {
  return s
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");
}

export function parsePageSeoFromHtml(html: string): ParsedPageSeo {
  const headMatch = /<head[^>]*>([\s\S]*?)<\/head>/i.exec(html);
  const head = headMatch?.[1] ?? html;

  const titleMatch = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(head);
  const title = titleMatch ? decodeBasicEntities(titleMatch[1].replace(/\s+/g, " ").trim()) : null;

  const metaDesc =
    /<meta[^>]+name=["']description["'][^>]*content=["']([^"']*)["'][^>]*>/i.exec(head) ??
    /<meta[^>]+content=["']([^"']*)["'][^>]*name=["']description["'][^>]*>/i.exec(head);
  const metaDescription = metaDesc ? decodeBasicEntities(metaDesc[1].trim()) : null;

  const canon =
    /<link[^>]+rel=["']canonical["'][^>]*href=["']([^"']*)["'][^>]*>/i.exec(head) ??
    /<link[^>]+href=["']([^"']*)["'][^>]*rel=["']canonical["'][^>]*>/i.exec(head);
  const canonical = canon ? decodeBasicEntities(canon[1].trim()) : null;

  const hreflangs: { lang: string; href: string }[] = [];
  const hreflangRe =
    /<link[^>]+rel=["']alternate["'][^>]*hreflang=["']([^"']+)["'][^>]*href=["']([^"']*)["'][^>]*>/gi;
  let hm: RegExpExecArray | null;
  while ((hm = hreflangRe.exec(head)) !== null) {
    hreflangs.push({ lang: hm[1], href: decodeBasicEntities(hm[2].trim()) });
  }

  const robotsMeta =
    /<meta[^>]+name=["']robots["'][^>]*content=["']([^"']*)["'][^>]*>/i.exec(head) ??
    /<meta[^>]+content=["']([^"']*)["'][^>]*name=["']robots["'][^>]*>/i.exec(head);
  const robots = robotsMeta ? robotsMeta[1].trim().toLowerCase() : null;

  const ogImg =
    /<meta[^>]+property=["']og:image["'][^>]*content=["']([^"']*)["'][^>]*>/i.exec(head) ??
    /<meta[^>]+content=["']([^"']*)["'][^>]*property=["']og:image["'][^>]*>/i.exec(head);
  const ogImage = ogImg ? decodeBasicEntities(ogImg[1].trim()) : null;

  const jsonLdBlocks: string[] = [];
  const jsonLdRe = /<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  let jm: RegExpExecArray | null;
  while ((jm = jsonLdRe.exec(html)) !== null) {
    const block = jm[1].trim();
    if (block) jsonLdBlocks.push(block);
  }

  const h1Texts: string[] = [];
  const h1Re = /<h1[^>]*>([\s\S]*?)<\/h1>/gi;
  let h1m: RegExpExecArray | null;
  while ((h1m = h1Re.exec(html)) !== null) {
    const text = decodeBasicEntities(h1m[1].replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim());
    if (text) h1Texts.push(text);
  }

  const internalHrefs: string[] = [];
  const hrefRe = /<a[^>]+href=["']([^"'#][^"']*)["'][^>]*>/gi;
  let am: RegExpExecArray | null;
  while ((am = hrefRe.exec(html)) !== null) {
    const href = am[1].trim();
    if (href.startsWith("/") && !href.startsWith("//")) internalHrefs.push(href.split("#")[0] ?? href);
  }

  return {
    title,
    metaDescription,
    canonical,
    hreflangs,
    robots,
    ogImage,
    jsonLdBlocks,
    h1Texts,
    internalHrefs,
  };
}

export function isValidJsonLdBlock(raw: string): boolean {
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (parsed == null || typeof parsed !== "object") return false;
    const obj = parsed as Record<string, unknown>;
    if (Array.isArray(parsed)) return parsed.every((item) => item != null && typeof item === "object");
    return "@context" in obj || "@type" in obj || "@graph" in obj;
  } catch {
    return false;
  }
}

export type MetaLengthIssue = { key: string; locale: string; field: "title" | "description"; length: number; kind: "short" | "long" };

/** Google orientieri: title ~30-60, description ~70-160 (brīdinājums, ne kļūda). */
export function metaLengthIssues(
  entries: { locale: string; key: string; title: string; description: string }[],
): MetaLengthIssue[] {
  const issues: MetaLengthIssue[] = [];
  for (const e of entries) {
    if (e.title.length < 20 || e.title.length > 65) {
      issues.push({
        key: e.key,
        locale: e.locale,
        field: "title",
        length: e.title.length,
        kind: e.title.length < 20 ? "short" : "long",
      });
    }
    if (e.description.length < 50 || e.description.length > 165) {
      issues.push({
        key: e.key,
        locale: e.locale,
        field: "description",
        length: e.description.length,
        kind: e.description.length < 50 ? "short" : "long",
      });
    }
  }
  return issues;
}

export function classifyHttpStatus(status: number, location: string | null): "ok" | "redirect" | "not_found" | "error" {
  if (status === 404) return "not_found";
  if (status >= 300 && status < 400 && location) return "redirect";
  if (status >= 200 && status < 300) return "ok";
  return "error";
}