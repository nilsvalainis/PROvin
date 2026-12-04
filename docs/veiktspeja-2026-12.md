# Veiktspējas analīze (2026-12)

Production būve: `NODE_OPTIONS='--max-old-space-size=8192' npx next build` (Next.js 15.5). Mērījums: maršruta **First Load JS** (kopā ar kopīgo ~104 kB čunku).

Publiskā **checkout** plūsma lielākoties ir sākumlapas hero (`ProvinPricingHero`, enkurs `#home-hero`). Maršruts `/lv/pasutit` publiskajiem apmeklētājiem pāradresē uz sākumu; atsevišķi mērīts operatora formai.

## First Load JS: pirms / pēc

### PR #1548 (konsultāciju detaļas, TipTap)

| Maršruts | Pirms | Pēc | Piezīme |
|----------|------:|----:|---------|
| `/lv` (sākums, hero + checkout) | 268 kB | 268 kB | Bez izmaiņām |
| `/lv/pasutit` (operatora forma) | 150 kB | 150 kB | Bez izmaiņām |
| `/lv/paldies` (pēc apmaksas) | 141 kB | 142 kB | Neliela build nobīde |
| `/admin/dashboard` | 616 kB | 616 kB | Bez izmaiņām (#1548) |
| `/admin/orders/[sessionId]` (audita pasūtījums) | 110 kB | 110 kB | Jau bija `next/dynamic` |
| `/admin/konsultacijas/[sessionId]` | **1,61 MB** | **106 kB** | Dinamisks konsultācijas workspace |
| `/admin/teksti` (TipTap šabloni) | 562 kB | 105 kB | Dinamisks `@tiptap` modulis |
| Kopīgais shared chunk | 104 kB | 104 kB | |

### PR virs #1548 (admin saraksti, VIN scan, blogs)

Balstīts uz #1548 zaru; mērījumi pēc abu PR loģikas kopā (bāze jau ietver konsultāciju detaļu un tekstu labojumus).

| Maršruts | Pirms (#1548 bāze) | Pēc | Piezīme |
|----------|-------------------:|----:|---------|
| `/lv` (sākums) | 268 kB | 268 kB | Publiskais hero netika aiztikts |
| `/admin/dashboard` | 616 kB | **125 kB** | `AdminDashboardOrdersSection` + tabula `ssr: false` |
| `/admin/konsultacijas` (saraksts) | 636 kB | **145 kB** | `AdminOrdersTablePageClient` |
| `/admin/vin-scan` | 622 kB | **153 kB** | `AdminVinScanPageRouteClient`; dīlera UI lazy |
| `/admin/blogs/[slug]` | 279 kB | **145 kB** | TipTap kā `/admin/teksti` |
| `/admin/konsultacijas/[sessionId]` | 106 kB | 106 kB | Jau no #1548 |
| `/admin/teksti` | 105 kB | 105 kB | Jau no #1548 |
| Kopīgais shared chunk | 104 kB | 104 kB | |

Smagais JS (tabula, VIN workspace, bloga redaktors, atsauksmju rinda) ielādējas pēc pirmā HTML (īss skeleton / statusa teksts), uzvedība un izskats pēc ielādes paliek tie paši.

## Lielākie klienta bundle avoti (secinājumi)

### Publiskā vietne (~268 kB sākumlapā)

- **`ProvinPricingHero`** un `test-pricing-5` (cenu kartes, inline Stripe ceļš, modāļi).
- **`lenis`** (`LenisProvider` visā `[locale]` layout) + `useLenis` `OrderForm` un header saites.
- **`framer-motion`** dažās sadaļās (`HomeRiskAuditGuide`, TP5 desktop ikonu rinda).
- **`EuropeDotMap`** hero dekors.
- **`next-intl`** un kopīgais marketing layout (Header, CookieConsent, promo).

### Admin

- **`OrderDetailWorkspace` / `ConsultationDetailWorkspace`** un desmitiem avotu bloku (galvenais audita pasūtījuma čunks ~2,5 MB atsevišķi, ielādējas pēc `dynamic`).
- **`AdminOrdersTable`** pēc lazy ielādes (dashboard / konsultācijas saraksti).
- **`AdminAtraParbaudePage`** / VIN scan (pēc route wrapper).
- **`@tiptap/*`** tekstu šablonos un bloga redaktorā (lazy).
- **`pdfjs-dist`** (dinamisks dažās IRISS autoparka / pavadzīmju vietās).
- **`framer-motion`** IRISS pasūtījumu saraksta drag-reorder.
- IRISS lielās lapas (`sludinajumi`, `pasutijumi`, autoparks) joprojām 400-640 kB First Load.

## Kas izlabots (#1548)

1. **`AdminConsultationDetailPageClient`** - `next/dynamic` + `ssr: false` konsultācijas detaļām.
2. **`AdminTekstiPageClient`** - TipTap šabloni atsevišķā čunkā.
3. **`AdminOrderDetailClientModel` un `AdminOrderAttributionLines`** iznesti no `AdminOrderDetailView.tsx`.

## Kas izlabots (admin saraksti, PR virs #1548)

1. **`AdminOrdersTablePageClient`** un **`AdminDashboardOrdersSectionClient`** - pasūtījumu un konsultāciju tabulas lazy (`ssr: false`).
2. **`AdminVinScanPageRouteClient`** - visa «Ātrā pārbaude» čaula lazy; **`AdminDealerCheckPage`** tikai kad vajadzīgs (segmenti / admin).
3. **`AdminBlogPostPageClient`** - bloga TipTap lazy.
4. **`AdminReviewRequestQueue`** - lazy tabulā (dashboard toolbar).
5. **`experimental.optimizePackageImports: ["lucide-react"]`** - tree-shaking ikonām (bez jaunas atkarības).

PDF ģenerēšanas kods nav mainīts. Jaunas npm atkarības nav. `package-lock.json` nav mainīts.

## Ieteikumi, kas prasa dizaina / produkta lēmumu (nav veikti)

| Temats | Kāpēc | Risks / lēmums |
|--------|--------|----------------|
| Lenis visā publiskajā layout | ~tūkstošiem baitu + scroll uzvedība | Vai atslēgt telefonā vai aizstāt ar native scroll |
| Sākumlapas hero sadalīšana | 268 kB joprojām augsts | Vai atlikt `EuropeDotMap` / motion zem fold ar skeleton |
| IRISS admin moduļi | 500-640 kB First Load | Lazy tabs, sarakstu sašķelšana |
| `next/image` auditējums | Daži `<img>` ārpus logo | Katrs gadījums atsevišķi |

## Kā atkārtot mērījumu

```bash
NODE_OPTIONS='--max-old-space-size=8192' npx next build 2>&1 | tee build.log
grep -E '/lv|pasutit|admin/(dashboard|konsultacijas|vin-scan|blogs|teksti)' build.log
```

Bundle analyzer (nav repo): pagaidu `ANALYZE=true` ar `@next/bundle-analyzer` prasa atsevišķu PR un dependency politikas saskaņošanu.