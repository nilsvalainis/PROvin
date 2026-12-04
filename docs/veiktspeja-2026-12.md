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
- IRISS lielās lapas pēc #1553 (skat. tabulu zemāk) vairs nav 400-640 kB First Load maršrutā.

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

### PR #1553 (IRISS admin lazy, balstīts uz #1552)

Balstīts uz #1552 zaru (`cursor/perf-2-81d7`); apvienot pēc #1548 un #1552. Smagais JS (saraksti, pasūtījuma istaba, piedāvājumi, radars, loģistika, autoparka kabinets, dīlera dati u.c.) ielādējas ar `next/dynamic` (`ssr: false`) un IRISS skeletu; uzvedība pēc ielādes nemainās. Loģistikā `IrissLogistikaMap` ir atsevišķā čunkā (Google Maps kvota/izsaukumu loģika tā pati).

| Maršruts | Pirms (#1552 bāze) | Pēc | Piezīme |
|----------|-------------------:|----:|---------|
| `/lv` (sākums) | 268 kB | 270 kB | Hero netika aiztikts |
| `/admin/dashboard` | 125 kB | 125 kB | Jau no iepriekšējiem PR |
| `/admin/iriss/pasutijumi` | 557 kB | **110 kB** | `IrissPasutijumiListPageClient` |
| `/admin/iriss/pasutijumi/[id]` | 642 kB | **110 kB** | `IrissPasutijumsEditorPageClient` |
| `/admin/iriss/pasutijumi/new` | 642 kB | **107 kB** | Tas pats redaktors |
| `/admin/iriss/sludinajumi` | 532 kB | **107 kB** | `IrissSludinajumiListPageClient` |
| `/admin/iriss/scan` | 529 kB | **110 kB** | `IrissScanListPageClient` |
| `/admin/iriss/piedavajumi` | 404 kB | **107 kB** | `IrissPiedavajumiListPageClient` |
| `/admin/iriss/piedavajumi/[id]` | 438 kB | **107 kB** | `IrissPiedavajumsDetailPageClient` |
| `/admin/iriss/piedavajumi/jauns` | 404 kB | **107 kB** | `IrissPiedavajumsNewPageClient` |
| `/admin/iriss/piedavajumi/[id]/skats` | 408 kB | **110 kB** | `IrissPdClientViewPageClient` |
| `/admin/iriss/logistika` | 191 kB | **107 kB** | `IrissLogistikaPageClient` + lazy karte |
| `/admin/iriss/pavadzimes` | 177 kB | **108 kB** | `IrissPavadzimesListPageClient` |
| `/admin/iriss/autoparks-v2/[id]` | 522 kB | **107 kB** | `AutoparksV2CabinetPageClient` (serviss/grāmatvedība cilnēs) |
| `/admin/iriss/dilera-dati` | 548 kB | **146 kB** | `AdminDealerCheckPageClient` (kopīgs ar `/admin/dilera-dati`) |
| `/admin/iriss/atskaite` | 445 kB | **107 kB** | `IrissMonthlyReportPageClient` |
| `/admin/izsolu-arhivs` | 483 kB | **106 kB** | `AdminAuctionArchivePageClient` |
| `/admin/dilera-dati` | (kā IRISS) | **106 kB** | Tas pats lazy dīlera UI |
| Kopīgais shared chunk | 104 kB | 105 kB | |

## Kas izlabots (#1553)

1. **`Iriss*PageClient` / `AutoparksV2CabinetPageClient`** - IRISS saraksti, pasūtījumu istaba, piedāvājumi, radars, loģistika, pavadzīmes, autoparka kabinets, atskaite.
2. **`AdminDealerCheckPageClient`** - dīlera dati PRO un IRISS izvēlnei.
3. **`AdminAuctionArchivePageClient`** - izsoļu arhīvs (admin >250 kB).
4. **`IrissLogistikaMap`** - `dynamic` iekš `IrissLogistikaClient` (tikai ielādes veids).
5. **`IrissAdminLazyLoading`** - kopīgs skeleton lazy čaulām.

### PR virs #1557 (PRO admin maršruti, balstīts uz `cursor/perf-3-a680`)

Apvienošanas secība: **#1548 → #1552 → #1557 → šis PR**. Smagais JS (`ProMobileMenuHome`, ātrie vērtējuma detaļas) ielādējas ar `next/dynamic` (`ssr: false`) un esošo skeletonu (`IrissAdminLazyLoading` / `AdminOrderDetailLoading`); uzvedība pēc ielādes nemainās. Publiskais `/[locale]` hero netika aiztikts.

| Maršruts | Pirms (#1557 bāze) | Pēc | Piezīme |
|----------|-------------------:|----:|---------|
| `/lv` (sākums) | 270 kB | 270 kB | Hero bez izmaiņām |
| `/admin/pro` | **412 kB** | **107 kB** | `ProMobileMenuHomePageClient` |
| `/admin/atras-vertesanas/[id]` | **488 kB** | **107 kB** | `AdminQuickEvalDetailPageClient` + servera dati lapā |
| `/admin/dashboard` | 125 kB | 125 kB | Jau no iepriekšējiem PR |
| `/admin/iriss/*` | ≤ 172 kB | ≤ 172 kB | Jau #1553 |
| Pārējie `/admin/*` (ne IRISS) | ≤ 162 kB | ≤ 162 kB | Zem 200 kB sliekšņa |
| Kopīgais shared chunk | 105 kB | 105 kB | |

## Kas izlabots (PRO admin, virs #1557)

1. **`ProMobileMenuHomePageClient`** - PRO mobilā sākuma izvēlne lazy.
2. **`AdminQuickEvalDetailPageClient`** / **`AdminQuickEvalDetailView`** - ātrie vērtējuma detaļas: serveris sagatavo datus, UI atsevišķā čunkā.

## Ieteikumi, kas prasa dizaina / produkta lēmumu (nav veikti)

| Temats | Kāpēc | Risks / lēmums |
|--------|--------|----------------|
| Lenis visā publiskajā layout | ~tūkstošiem baitu + scroll uzvedība | Vai atslēgt telefonā vai aizstāt ar native scroll |
| Sākumlapas hero sadalīšana | 268 kB joprojām augsts | Vai atlikt `EuropeDotMap` / motion zem fold ar skeleton |
| Token / demo maršruti >250 kB | piem. `/b/[token]`, `/b2b-demo/*`, `/dev/admin-mobile-shell/*` | Atsevišķi lazy, nav PRO `/admin` |
| Publiskā sākumlapa | `/[locale]` ~270 kB | Hero sadalīšana - produkta lēmums |
| `next/image` auditējums | Daži `<img>` ārpus logo | Katrs gadījums atsevišķi |

## Kā atkārtot mērījumu

```bash
NODE_OPTIONS='--max-old-space-size=8192' npx next build 2>&1 | tee build.log
grep -E '/lv|pasutit|admin/(dashboard|konsultacijas|vin-scan|blogs|teksti|iriss)' build.log
```

Bundle analyzer (nav repo): pagaidu `ANALYZE=true` ar `@next/bundle-analyzer` prasa atsevišķu PR un dependency politikas saskaņošanu.