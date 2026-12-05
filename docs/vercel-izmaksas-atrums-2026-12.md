# Vercel izmaksu un ātruma audits (2026-12-03)

Veikts no koda (bez Vercel Dashboard izmaiņām, bez merge/deploy). Būve: Next.js 15.5.28, `VERCEL=1 npm run build` (lokāli, kā Vercel production). Middleware: **97.6 kB**. Kopīgais First Load JS: **104 kB**.

Prioritāte: **P0** (augsts ietekmes/atdeves attiecība), **P1**, **P2**. Ietekme: **izmaksas** (Edge Middleware, Serverless GB-s, Image Optimization) vai **ātrums** (LCP, TTI admin, cron ilgums).

---

## P0 - augstākā prioritāte

| # | Atklājums | Ietekme | Risks | Vieta |
|---|-----------|---------|-------|-------|
| 1 | **`dealer-data-sweep` cron ik 5 min** (`*/5 * * * *`) + `maxDuration` 300 s, `memory` 3008 noklusējums nav, bet ilgs darbs | ~288 serverless izsaukumi/dienā tikai šim ceļam; GB-s un iespējams Concurrent Builds spiediens | Samazināt biežumu var kavēt dīlera datu atjaunošanu | `vercel.json:88-90`, `vercel.json:151-154`, `app/api/cron/dealer-data-sweep/route.ts:26` |
| 2 | **`csdd-paid-auto` cron ik 5 min** darba laikā (`*/5 4-21`) | ~216 izsaukumi/dienā | CSDD auto plūsma var palēnināties | `vercel.json:147-150` |
| 3 | **Middleware (~97.6 kB) importē `@vercel/blob` ķēdi** (`admin-google-state-edge` → `blob-read`) - build brīdina par Node moduļiem Edge Runtime | Middleware cold start, iespējama nestabilitāte; katrs middleware hit maksā Edge | Google admin gate jāsaglabā; vajag atdalīt Blob no Edge ceļa | `lib/admin-api-gate.ts:11`, `lib/admin-google-state-edge.ts` (import trace build log), `middleware.ts:36-36` |
| 4 | **`/api/admin/badges` katras 45 s** (desktop) no katras atvērtās admin lapas; handlers: `listAdminOrders`, partneri, IRISS match | Pastāvīgi Node funkciju un Blob lasījumi operātoru sesijās | Žetonu aizture >30 s | `lib/admin-mobile-shell.ts:54-55`, `components/admin/AdminSidebar.tsx:329-335`, `app/api/admin/badges/route.ts:17-20` |
| 5 | **PDF/Chromium maršruti ar 3008 MB un 120-300 s** (`report-pdf`, `dealer-check/server-pdf`, `bg-jobs`, `auction-archive-*`, `parse-pdf`, `ai-extract`) | Augstākās GB-s sekundes vienā admin darbībā | **Nav mainīt kodu šajā auditā** - tikai izmaksu apzināšanās | `vercel.json:13-44`, `next.config.ts:69-79` |

---

## P1

| # | Atklājums | Ietekme | Risks | Vieta |
|---|-----------|---------|-------|-------|
| 6 | **Middleware skrēja uz visiem `/api/*`** (cron, webhook, relay) pirms labojuma | Tūkstošiem lieku Edge izsaukumu mēnesī (cron vien ~8k+ bez webhook) | Jāpārbauda, ka `/api/partner/*` joprojām aiz middleware | `middleware.ts:360-368` (labots PR) |
| 7 | **Admin lapas `force-dynamic`** - nav CDN kešas HTML | Katrs admin page view = pilns Node render | Sagaidāmi privātiem datiem | `app/admin/**/layout.tsx`, piem. `app/admin/(dashboard)/dashboard/page.tsx` |
| 8 | **Lielākie klienta chunki (First Load JS)** | Lēna pirma ielāde, garāks parse | Sadalīt bundle | Būve 2026-12: `/admin/konsultacijas/[sessionId]` **1.61 MB**; `/admin/iriss/pasutijumi/[id]` **641 kB**; `/admin/iriss/sludinajumi` **532 kB**; `/admin/dashboard` **615 kB** |
| 9 | **`IrissPasutijumsEditor` statisks imports** (~641 kB route) | Liela sākuma JS IRISS detaļā | Īss loading flash | `app/admin/iriss/pasutijumi/[id]/page.tsx` (labots ar lazy PR) |
| 10 | **Vairāki admin auto paneļi pollēja ik 5 s** bez `visibilityState` | Lieki API hiti fona cilnēs | +3 s latentinā aktīvā režīmā | `components/admin/AdminLtabAutoPanel.tsx:62-67`, `AdminEcsddAutoPanel.tsx:79-84`, `AdminAutodnaAutoPanel.tsx:116-121` |
| 11 | **Cron bloks kopā: 24 ieraksti** `vercel.json` | Plānotais Edge+Node darba apjoms | Biznesa prasības | `vercel.json:134-234` |
| 12 | **`iriss-listings-daily-sync` ik 6 min** vairākās stundās | Daudz sync palaišanu dienā | Sludinājumu svaigums | `vercel.json:143-146` |

---

## P2

| # | Atklājums | Ietekme | Risks | Vieta |
|---|-----------|---------|-------|-------|
| 13 | **`optimizePackageImports` nav ieslēgts `lucide-react`** | ~50-150 kB lieks ikonu JS (apt.) | Ļoti zems | `next.config.ts:37-64`, sal. `docs/perf-audit.md:64` |
| 14 | **`next/image` ar `unoptimized` IRISS sludinājumos** | Nav Vercel Image Optimization izmaksu, bet lielāks bandwidth | Ieslēgt optimization = Image Transformation € | `components/admin/IrissLazyImage.tsx:43`, `docs/perf-audit.md:120-128` |
| 15 | **Publiskās lapas ar ISR** (labs paraugs) | Mazāk origin hit | - | `app/[locale]/blogs/page.tsx:16`, `app/sitemap.ts:5` |
| 16 | **Mārketinga `Cache-Control` tikai `/lv` u.c. saknei** | Mazāk CDN atjaunošanu citām SSG lapām | Cenu/tekstu svaigums 60 s CDN | `next.config.ts:176-203` (paplašināts PR) |
| 17 | **`export const runtime = "nodejs"` gandrīz visos API** | Nav Edge lētuma read-only endpointiem | Edge nav Blob/Playwright | 427+ faili, piem. `app/api/admin/badges/route.ts:9` |
| 18 | **`fetch(..., { cache: "no-store" })` admin UI** | Neizmanto HTTP kešu pat kad serveris atļauj | Datu novecošana | `components/admin/AdminSidebar.tsx:277` (labots badges) |
| 19 | **`htmlLimitedBots: /.*/`** | Vairāk servera HTML visiem botiem | SEO korektums | `next.config.ts:48-49` |
| 20 | **Vercel būvē ar `ignoreBuildErrors` / `ignoreDuringBuilds` kad `VERCEL=1`** | Ātrāka būve, bet tipu/lint risks production | `next.config.ts:42-43` |

---

## Cron biežums (kopsavilkums)

| Ceļš | Grafiks (apt. izsaukumi/dienā) |
|------|--------------------------------|
| `dealer-data-sweep` | 288 |
| `csdd-paid-auto` | ~216 (4-21 UTC) |
| `admin-audit-sla-warning` | 96 |
| `iriss-waybill-reminders` | 96 |
| `iriss-offer-deadlines` | 96 |
| `iriss-listings-daily-sync` | mainīgs (ik 6 min noteiktās stundās) |
| `vin-memory-lot-vins` | ~60 (0-4 UTC) |
| `vin-memory-auction-ingest` | 30 (0-4 UTC) |
| Pārējie | 1-6 / dienu |

---

## Fetch kešošana

- **Servera `fetch`**: dominē `cache: "no-store"` ārējiem API (`lib/oneauto-api.ts`, `lib/csdd-tech-data.ts`, u.c.) - pareizi maksas avotiem.
- **Route handlers**: `force-dynamic` gandrīz visur - sagaidāmi mutācijām un sesijām.
- **HTTP kešs**: badges `private, max-age=30` (`app/api/admin/badges/route.ts:20`); mārketinga sākumlapa `s-maxage=60, stale-while-revalidate=300` (`next.config.ts:179`).

---

## Middleware un statiskie aktīvi

- Matcher izslēdz ceļus ar `.` (fails), `_next`, `_vercel`, `robots.txt`, `sitemap.xml` - **`/_next/static` netiek skarts**.
- Pēc labojuma: visa `/api/**` ārpus `admin` un `partner` **neiet caur Middleware** (cron/webhook ietaupījums).
- Admin lapām joprojām: sesijas pārbaude katrā navigācijā (`middleware.ts:256-265`).

---

## Attēli

- `remotePatterns`: `IRISS_LISTING_IMAGE_HOST_SUFFIXES` (`next.config.ts:96-100`).
- Lielākā daļa IRISS saraksta: **`unoptimized`** (`components/admin/IrissLazyImage.tsx`).

---

## Bundle (lielākie client chunki, būve 2026-12-03)

| Maršruts | First Load JS |
|----------|---------------|
| `/admin/konsultacijas/[sessionId]` | 1.61 MB |
| `/admin/konsultacijas` | 635 kB |
| `/admin/iriss/pasutijumi/[id]` | 641 kB |
| `/admin/dashboard` | 615 kB |
| `/admin/vin-scan` | 614 kB |
| `/admin/iriss/pasutijumi` | 556 kB |
| `/admin/iriss/dilera-dati` | 539 kB |
| `/admin/iriss/sludinajumi` | 532 kB |
| `/[locale]` (publiska sākumlapa) | 268 kB |
| `b2b-demo/pasutijumi` | 472 kB |

Nav `@next/bundle-analyzer` repozitorijā; analīze no `next build` tabulas.

---

## Edge vs Node

- **Middleware**: Edge (next-intl, redirects, admin gate).
- **API**: eksplicīti `runtime = "nodejs"` kur vajag Blob, PDF, Playwright, Stripe u.c.
- **Nav** `runtime = "edge"` API lasījumiem (iespējams nākotnes P2).

---

## PDF (tikai pārskats, bez koda izmaiņām)

Chromium trace: `next.config.ts:69-79`, `vercel.json` funkciju atmiņa 3008 MB vairākiem PDF maršrutiem. `outputFileTracingIncludes` iekļauj `@sparticuz/chromium/bin/**` un fontus.

---

## Īstenotie drošie ātrās uzvaras PR (atsevišķi)

1. Middleware matcher: izslēgt lielāko daļu `/api/*`.
2. Mārketinga CDN kešs papildu SSG lapām.
3. Admin polling: 8 s + `visibilityState`; badges bez `cache: "no-store"`.
4. `IrissPasutijumsEditorLazy` dinamiskais imports.

---

## Nākamie soļi (nav PR šajā uzdevumā)

- Pārskatīt `dealer-data-sweep` / `csdd-paid-auto` biežumu ar Nilu.
- Atvienot Blob no Edge middleware ceļa.
- `optimizePackageImports: ["lucide-react"]`.
- Runtime cache vai īsāks badges aprēķins (`loadAdminBadgeCounts`).
- Dynamic import `IrissSludinajumiListClient`, `framer-motion` Reorder.

---

Audits sagatavots ar **Composer 2.5** (Cursor Cloud Agent).