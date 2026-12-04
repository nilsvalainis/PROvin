#!/usr/bin/env node
/**
 * Lokāls HTTP SEO audits (next start). Bez maksas API.
 * Lietošana: PREVIEW_URL=http://127.0.0.1:3000 node scripts/seo-audit-http.mjs
 */
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.join(__dirname, "..");
const base = (process.env.PREVIEW_URL ?? "http://127.0.0.1:3000").replace(/\/$/, "");

function parseSeo(html) {
  const head = /<head[^>]*>([\s\S]*?)<\/head>/i.exec(html)?.[1] ?? "";
  const title = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(head)?.[1]?.replace(/\s+/g, " ").trim() ?? null;
  const canon =
    /<link[^>]+rel=["']canonical["'][^>]*href=["']([^"']*)["'][^>]*>/i.exec(head)?.[1] ??
    /<link[^>]+href=["']([^"']*)["'][^>]*rel=["']canonical["'][^>]*>/i.exec(head)?.[1] ??
    null;
  const robots =
    /<meta[^>]+name=["']robots["'][^>]*content=["']([^"']*)["'][^>]*>/i.exec(head)?.[1]?.toLowerCase() ?? null;
  const h1s = [...html.matchAll(/<h1[^>]*>([\s\S]*?)<\/h1>/gi)].map((m) =>
    m[1].replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim(),
  );
  return { title, canonical: canon, robots, h1Count: h1s.length, h1s };
}

async function fetchText(url, opts = {}) {
  const res = await fetch(url, { redirect: "manual", ...opts });
  const location = res.headers.get("location");
  return { status: res.status, location, text: res.status < 300 || res.status >= 400 ? await res.text() : "" };
}

async function followFinal(url, max = 5) {
  let cur = url;
  const chain = [];
  for (let i = 0; i < max; i++) {
    const r = await fetchText(cur);
    chain.push({ url: cur, status: r.status, location: r.location });
    if (r.status >= 300 && r.status < 400 && r.location) {
      cur = new URL(r.location, cur).href;
      continue;
    }
    return { finalUrl: cur, chain, html: r.text, status: r.status };
  }
  return { finalUrl: cur, chain, html: "", status: 0 };
}

function loadSitemapUrls() {
  const envUrls = process.env.SEO_AUDIT_URLS;
  if (envUrls) return envUrls.split(",").map((u) => u.trim()).filter(Boolean);
  return null;
}

async function main() {
  const findings = {
    brokenInternal: [],
    redirectChains: [],
    h1: [],
    canonical: [],
    robotsUnexpected: [],
    jsonLdInvalid: [],
    prototypeHtml: [],
  };

  const robotsRes = await fetchText(`${base}/robots.txt`);
  const sitemapRes = await fetchText(`${base}/sitemap.xml`);
  if (robotsRes.status !== 200) findings.brokenInternal.push({ url: "/robots.txt", status: robotsRes.status });
  if (sitemapRes.status !== 200) findings.brokenInternal.push({ url: "/sitemap.xml", status: sitemapRes.status });

  let urls = loadSitemapUrls();
  if (!urls && sitemapRes.status === 200) {
    const baseOrigin = new URL(base).origin;
    urls = [...sitemapRes.text.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => {
      try {
        const parsed = new URL(m[1].trim());
        return `${baseOrigin}${parsed.pathname}${parsed.search}`;
      } catch {
        return m[1].trim();
      }
    });
  }
  if (!urls?.length) {
    console.error("Nav URL saraksta (ne sitemap, ne SEO_AUDIT_URLS).");
    process.exit(1);
  }

  const origin = new URL(base).origin;
  for (const pageUrl of urls) {
    const { finalUrl, chain, html, status } = await followFinal(pageUrl);
    if (chain.length > 1) findings.redirectChains.push({ from: pageUrl, chain });
    if (status !== 200) {
      findings.brokenInternal.push({ url: pageUrl, status });
      continue;
    }
    const seo = parseSeo(html);
    if (seo.h1Count === 0) findings.h1.push({ url: finalUrl, issue: "missing" });
    if (seo.h1Count > 1) findings.h1.push({ url: finalUrl, issue: "duplicate", h1s: seo.h1s });
    if (!seo.canonical) findings.canonical.push({ url: finalUrl, issue: "missing-canonical" });
    else if (!seo.canonical.startsWith("http")) findings.canonical.push({ url: finalUrl, issue: "relative-canonical", canonical: seo.canonical });
    if (seo.robots?.includes("noindex") && pageUrl.includes("/lv/")) {
      findings.robotsUnexpected.push({ url: finalUrl, robots: seo.robots });
    }
    for (const block of html.matchAll(/<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
      try {
        JSON.parse(block[1].trim());
      } catch {
        findings.jsonLdInvalid.push({ url: finalUrl });
      }
    }
  }

  const protoNames = [
    "dealer-audit-20-preview.html",
    "b2b-hero-login-redesigns.html",
    "admin-nav-bar-5.html",
  ];
  for (const name of protoNames) {
    const protoUrl = `${origin}/${name}`;
    const r = await fetchText(protoUrl);
    const seo = parseSeo(r.text);
    const xRobots = (await fetch(protoUrl, { method: "HEAD", redirect: "manual" })).headers.get("x-robots-tag");
    findings.prototypeHtml.push({
      path: `/${name}`,
      status: r.status,
      robotsMeta: seo.robots,
      xRobotsTag: xRobots,
    });
  }

  const outPath = path.join(repoRoot, "docs", "seo-audit-http-results.json");
  writeFileSync(outPath, JSON.stringify({ base, scanned: urls.length, findings }, null, 2));
  console.log(`Rezultāti: ${outPath}`);
  console.log(JSON.stringify(findings, null, 2));
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});