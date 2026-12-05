import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";
import { SITE_CSP_ENFORCED, SITE_CSP_REPORT_ONLY, SITE_PERMISSIONS_POLICY } from "./lib/csp";
import { IRISS_LISTING_IMAGE_HOST_SUFFIXES } from "./lib/iriss-listing-image";

const withNextIntl = createNextIntlPlugin("./i18n/request.ts");

const securityHeaders: { key: string; value: string }[] = [
  { key: "X-DNS-Prefetch-Control", value: "on" },
  { key: "X-Frame-Options", value: "SAMEORIGIN" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  {
    key: "Referrer-Policy",
    value: "strict-origin-when-cross-origin",
  },
  {
    key: "Permissions-Policy",
    value: SITE_PERMISSIONS_POLICY,
  },
  {
    key: "Content-Security-Policy",
    value: SITE_CSP_ENFORCED,
  },
  {
    key: "Content-Security-Policy-Report-Only",
    value: SITE_CSP_REPORT_ONLY,
  },
];

if (process.env.NODE_ENV === "production") {
  securityHeaders.push({
    key: "Strict-Transport-Security",
    value: "max-age=31536000; includeSubDomains; preload",
  });
}

const nextConfig: NextConfig = {
  /**
   * 03.12: Vercel būve vairākkārt krita ar OOM soli «Linting and checking validity of types».
   * Tipus un lint pārbauda GitHub CI (tsc --noEmit + next build) pirms katra merge, tāpēc Vercel to neatkārto.
   */
  typescript: { ignoreBuildErrors: process.env.VERCEL === "1" },
  eslint: { ignoreDuringBuilds: process.env.VERCEL === "1" },
  /**
   * Googlebot u.c. nesaņem straumētus metadatus `<body>`: canonical/title paliek `<head>`.
   * Ja šo lauku uzstāda, tas aizvieto Next noklusējumu, tāpēc saraksts ir pilns.
   */
  /** Googlebot smartphone UA: title/canonical bija `<body>`. Match-all keeps metadata in `<head>`. */
  htmlLimitedBots: /.*/,
  /** Neiekļaut Webpack: stealth spraudņiem ir dinamiski require (clone-deep u.c.). */
  serverExternalPackages: [
    "pdf-parse",
    "@sparticuz/chromium",
    "pdfjs-dist",
    "playwright",
    "playwright-core",
    "playwright-extra",
    "puppeteer-extra-plugin-stealth",
    "puppeteer-extra-plugin",
    "puppeteer-extra-plugin-user-preferences",
    "heic-convert",
    "heic-decode",
    "tesseract.js",
  ],
  /** pdfjs / tesseract worker faili tiek ielādēti pēc ceļa, tāpēc Next izsekošana tos neatrod automātiski. */
  outputFileTracingIncludes: {
    // Dzintarzeme Auto logo PDF failos lasa no diska (fs.readFile) - bez šī produkcijā PDF bija bez logo (#729).
    "/**": ["./public/brands/dzintarzeme-auto-logo.png"],
    "/api/admin/**": ["./node_modules/pdfjs-dist/legacy/build/pdf.worker.mjs"],
    // Servera PDF (Chromium Vercel vidē): bināros failus lasa pēc ceļa no bin/.
    "/api/admin/report-pdf": ["./node_modules/@sparticuz/chromium/bin/**", "./public/fonts/report-inter/**"],
    // Dīlera datu platforma: tas pats servera PDF (priekšskatījums, e-pasts, Autoparks + STOCK).
    "/api/admin/dealer-check/server-pdf": ["./node_modules/@sparticuz/chromium/bin/**", "./public/fonts/report-inter/**"],
    "/api/admin/dealer-check/deliver": ["./node_modules/@sparticuz/chromium/bin/**", "./public/fonts/report-inter/**"],
    // Izsoļu arhīvs dīlera datu vietā: «Izsoļu arhīvs» PDF (tas pats Chromium renderis).
    "/api/admin/auction-archive-offer": ["./node_modules/@sparticuz/chromium/bin/**", "./public/fonts/report-inter/**"],
    "/api/admin/auction-archive-report": ["./node_modules/@sparticuz/chromium/bin/**", "./public/fonts/report-inter/**"],
    // Admin fona darbi (PDF + sūtīšana fonā, 02.12): tas pats Chromium renderis.
    "/api/admin/bg-jobs": ["./node_modules/@sparticuz/chromium/bin/**", "./public/fonts/report-inter/**"],
    "/api/admin/iriss-listings/vin-ocr": [
      "./node_modules/tesseract.js/dist/**",
      "./node_modules/tesseract.js/src/worker-script/**",
      "./node_modules/tesseract.js-core/**",
      "./node_modules/@tesseract.js-data/eng/4.0.0_best_int/**",
    ],
    "/api/admin/vin-scan/camera-ocr": [
      "./node_modules/tesseract.js/dist/**",
      "./node_modules/tesseract.js/src/worker-script/**",
      "./node_modules/tesseract.js-core/**",
      "./node_modules/@tesseract.js-data/eng/4.0.0_best_int/**",
    ],
  },
  reactStrictMode: true,
  /** Nerādīt `X-Powered-By: Next.js` (audits 2026-10-27). */
  poweredByHeader: false,
  images: {
    remotePatterns: IRISS_LISTING_IMAGE_HOST_SUFFIXES.flatMap((suffix) => [
      { protocol: "https" as const, hostname: suffix },
      { protocol: "https" as const, hostname: `**.${suffix}` },
    ]),
  },
  /** Server Actions + App Router pieprasījumu ķermeņa limits (multipart uz API maršrutiem).
   * Next.js noklusējums ~10 MB (`middlewareClientMaxBodySize`) — ar to par agru 413 „Nosūtīt atskaiti”.
   * Salīdzini ar `NOTIFY_REPORT_MAX_ATTACHMENTS_BYTES` (lib/notify-report-email-limits.ts).
   */
  experimental: {
    serverActions: {
      bodySizeLimit: "50mb",
    },
    /** Multipart uz App Router API (ai-extract, parse-pdf, notify-report-ready). */
    middlewareClientMaxBodySize: "50mb",
  },
  async redirects() {
    return [
      { source: "/admin/pkd-rekins", destination: "/admin/commission-invoice", permanent: false },
      {
        source: "/",
        has: [{ type: "host", value: "demo.provin.lv" }],
        destination: "/b2b-demo",
        permanent: false,
      },
      {
        source: "/",
        has: [{ type: "host", value: "provin.lv" }],
        destination: "https://www.provin.lv/lv",
        permanent: true,
      },
      {
        source: "/",
        missing: [{ type: "host", value: "demo.provin.lv" }],
        destination: "/lv",
        permanent: true,
      },
      { source: "/faq", destination: "/lv/biezi-jautajumi", permanent: true },
      { source: "/about", destination: "/lv/par-mums", permanent: true },
      { source: "/samples", destination: "/lv/pakalpojumi", permanent: true },
      { source: "/paraugi", destination: "/lv/pakalpojumi", permanent: true },
      { source: "/pakalpojumi", destination: "/lv/pakalpojumi", permanent: true },
      { source: "/par-mums", destination: "/lv/par-mums", permanent: true },
      { source: "/blogs", destination: "/lv/blogs", permanent: true },
      { source: "/biezi-jautajumi", destination: "/lv/biezi-jautajumi", permanent: true },
      { source: "/vin-koda-parbaude", destination: "/lv/vin-koda-parbaude", permanent: true },
      { source: "/lietosanas-noteikumi", destination: "/lv/lietosanas-noteikumi", permanent: true },
      { source: "/privatuma-politika", destination: "/lv/privatuma-politika", permanent: true },
      { source: "/:locale(lv|en|de|ru)/faq", destination: "/:locale/biezi-jautajumi", permanent: true },
      { source: "/:locale(lv|en|de|ru)/about", destination: "/:locale/par-mums", permanent: true },
      { source: "/:locale(lv|en|de|ru)/samples", destination: "/:locale/pakalpojumi", permanent: true },
      { source: "/:locale(lv|en|de|ru)/paraugi", destination: "/:locale/pakalpojumi", permanent: true },
      { source: "/:locale(lv|en|de|ru)/opengraph-image", destination: "/og.png", permanent: true },
      { source: "/opengraph-image", destination: "/og.png", permanent: true },
      { source: "/:locale(lv|en|de|ru)/twitter-image", destination: "/og.png", permanent: true },
      { source: "/twitter-image", destination: "/og.png", permanent: true },
      {
        source: "/samples/provin-audits-bmw-525-e61.pdf",
        destination: "/samples/provin-audits-bmw-525-e61-v2.pdf",
        permanent: true,
      },
      { source: "/kontakti", destination: "/lv#kontakti", permanent: true },
      { source: "/:locale(lv|en|de|ru)/kontakti", destination: "/:locale#kontakti", permanent: true },
      { source: "/:locale(lv|en|de|ru)/atsauksmes", destination: "/:locale#atsauksmes", permanent: true },
      { source: "/blog", destination: "/lv/blogs", permanent: true },
      { source: "/:locale(lv|en|de|ru)/blog", destination: "/:locale/blogs", permanent: true },
      { source: "/:locale(lv|en|de|ru)/services", destination: "/:locale/pakalpojumi", permanent: true },
      { source: "/:locale(lv|en|de|ru)/terms", destination: "/:locale/lietosanas-noteikumi", permanent: true },
      { source: "/:locale(lv|en|de|ru)/privacy", destination: "/:locale/privatuma-politika", permanent: true },
    ];
  },
  /** Stripe Dashboard bieža kļūda: `/api/webhook/stripe` — kods ir `/api/webhooks/stripe`. */
  async rewrites() {
    return [{ source: "/api/webhook/stripe", destination: "/api/webhooks/stripe" }];
  },
  async headers() {
    /** Sākumlapa ir prerenderēta (SSG) — `no-store` liktu Vercel CDN to ģenerēt no jauna katram
     * apmeklētājam. Pārlūks vienmēr pārvalidē (`max-age=0`), CDN drīkst turēt minūti, lai cenu
     * izmaiņas parādās ātri; deploy jebkurā gadījumā invalidē CDN kešu. */
    const marketingCache: { key: string; value: string }[] = [
      {
        key: "Cache-Control",
        value: "public, max-age=0, s-maxage=60, stale-while-revalidate=300",
      },
    ];

    return [
      {
        source: "/:path*",
        headers: securityHeaders,
      },
      {
        source: "/lv",
        headers: [...securityHeaders, ...marketingCache],
      },
      {
        source: "/en",
        headers: [...securityHeaders, ...marketingCache],
      },
      {
        source: "/de",
        headers: [...securityHeaders, ...marketingCache],
      },
      {
        source: "/ru",
        headers: [...securityHeaders, ...marketingCache],
      },
      {
        source: "/:locale(lv|en|de|ru)/blogs",
        headers: [...securityHeaders, ...marketingCache],
      },
      {
        source: "/:locale(lv|en|de|ru)/blogs/:slug*",
        headers: [...securityHeaders, ...marketingCache],
      },
      {
        source: "/:locale(lv|en|de|ru)/pakalpojumi",
        headers: [...securityHeaders, ...marketingCache],
      },
      {
        source: "/:locale(lv|en|de|ru)/par-mums",
        headers: [...securityHeaders, ...marketingCache],
      },
      {
        source: "/:locale(lv|en|de|ru)/biezi-jautajumi",
        headers: [...securityHeaders, ...marketingCache],
      },
      {
        source: "/:locale(lv|en|de|ru)/lietosanas-noteikumi",
        headers: [...securityHeaders, ...marketingCache],
      },
      {
        source: "/:locale(lv|en|de|ru)/privatuma-politika",
        headers: [...securityHeaders, ...marketingCache],
      },
      {
        source: "/:locale(lv|en|de|ru)/vin-koda-parbaude",
        headers: [...securityHeaders, ...marketingCache],
      },
      {
        source: "/:locale(lv|en|de|ru)/vin-dekoders",
        headers: [...securityHeaders, ...marketingCache],
      },
      {
        source: "/icon",
        headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }],
      },
      {
        source: "/apple-icon",
        headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }],
      },
      {
        source: "/samples/:path*",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=86400, stale-while-revalidate=604800",
          },
          { key: "X-Robots-Tag", value: "noindex, follow" },
        ],
      },
      {
        source: "/:locale(lv|en|de|ru)/atskaite/:path*",
        headers: [
          { key: "X-Robots-Tag", value: "noindex, nofollow, noarchive" },
          { key: "Cache-Control", value: "private, no-store, max-age=0" },
          { key: "Referrer-Policy", value: "no-referrer" },
        ],
      },
      {
        source: "/:locale(lv|en|de|ru)/izvele/:path*",
        headers: [
          { key: "X-Robots-Tag", value: "noindex, nofollow, noarchive" },
          { key: "Cache-Control", value: "private, no-store, max-age=0" },
          { key: "Referrer-Policy", value: "no-referrer" },
        ],
      },
      {
        source: "/api/izvele/:path*",
        headers: [
          { key: "X-Robots-Tag", value: "noindex, nofollow, noarchive" },
          { key: "Cache-Control", value: "private, no-store, max-age=0" },
          { key: "Referrer-Policy", value: "no-referrer" },
        ],
      },
      {
        source: "/api/atskaite/:path*",
        headers: [
          { key: "X-Robots-Tag", value: "noindex, nofollow, noarchive" },
          { key: "Cache-Control", value: "private, no-store, max-age=0" },
          { key: "Referrer-Policy", value: "no-referrer" },
        ],
      },
      {
        source: "/s",
        headers: [
          { key: "X-Robots-Tag", value: "noindex, nofollow" },
          { key: "Cache-Control", value: "private, no-store" },
        ],
      },
      {
        source: "/s/:path*",
        headers: [
          { key: "X-Robots-Tag", value: "noindex, nofollow" },
          { key: "Cache-Control", value: "private, no-store" },
        ],
      },
      {
        source: "/b/:path*",
        headers: [
          { key: "X-Robots-Tag", value: "noindex, nofollow" },
          { key: "Cache-Control", value: "private, no-store" },
          { key: "Referrer-Policy", value: "no-referrer" },
        ],
      },
      {
        source: "/p",
        headers: [
          { key: "X-Robots-Tag", value: "noindex, nofollow" },
          { key: "Cache-Control", value: "private, no-store" },
          { key: "Referrer-Policy", value: "no-referrer" },
        ],
      },
      {
        source: "/p/:path*",
        headers: [
          { key: "X-Robots-Tag", value: "noindex, nofollow" },
          { key: "Cache-Control", value: "private, no-store" },
          { key: "Referrer-Policy", value: "no-referrer" },
        ],
      },
      {
        source: "/a",
        headers: [
          { key: "X-Robots-Tag", value: "noindex, nofollow" },
          { key: "Cache-Control", value: "private, no-store" },
          { key: "Referrer-Policy", value: "no-referrer" },
        ],
      },
      {
        source: "/a/:path*",
        headers: [
          { key: "X-Robots-Tag", value: "noindex, nofollow" },
          { key: "Cache-Control", value: "private, no-store" },
          { key: "Referrer-Policy", value: "no-referrer" },
        ],
      },
      {
        source: "/a/:token/foto",
        headers: [{ key: "Cache-Control", value: "private, max-age=3600" }],
      },
      {
        /** Bilžu baiti (ne lapas HTML) - ļauj pārlūka privātu kešu, lai swipe/prefetch nav katru
         * reizi jauns pieprasījums; maršruts pats uzstāda to pašu Cache-Control, šis tikai pārklāj
         * plašāko `/p/:path*` noteikumu (j49, Nils 2026-10-24). */
        source: "/p/:token/photo/:attachmentId",
        headers: [{ key: "Cache-Control", value: "private, max-age=86400, immutable" }],
      },
      {
        source: "/b2b-demo",
        headers: [
          { key: "X-Robots-Tag", value: "noindex, nofollow" },
          { key: "Cache-Control", value: "private, no-store" },
        ],
      },
      {
        source: "/b2b-demo/:path*",
        headers: [
          { key: "X-Robots-Tag", value: "noindex, nofollow" },
          { key: "Cache-Control", value: "private, no-store" },
        ],
      },
    ];
  },
};

export default withNextIntl(nextConfig);
