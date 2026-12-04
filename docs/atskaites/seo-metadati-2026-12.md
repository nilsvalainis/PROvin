# SEO metadatu audits (publiskā vietne)

**Datums:** 2026-12-04  
**Apjoms:** `app/` publiskās lapas, 4 valodas (`lv`, `en`, `de`, `ru`), `sitemap.ts`, `robots.ts`, JSON-LD  
**Metode:** koda pārbaude (bez vizuālas/GUI pārbaudes, bez prod izsaukumiem). Metadatu garumi aprēķināti no `messages/**` un `generateMetadata` avotiem.

## Kopsavilkums

- Indeksējamās lapas lieto `buildPublicPageMetadata()` (`lib/seo-public-metadata.ts`): ir **title**, **description**, **canonical**, **hreflang** (4 valodas + `x-default`), **openGraph** un **twitter** (kopīgs `/og.png`, vai bloga vāks).
- **Token**, admin, B2B demo un privātās plūsmas ir **noindex** lapas metadatos; `robots.txt` papildināts ar `/*/…` šabloniem, lai atbilstu `localePrefix: "always"`.
- **Sitemap** satur tikai `INDEXABLE_PUBLIC_PATHS` + indeksējamos bloga ierakstus; Vitest to bloķē pret `NEVER_INDEX_PUBLIC_PATHS`.
- **Labojumi PR:** `provin-select-pieteikums` publiskajā režīmā `robots: noindex`; `robots.ts` locale prefiksa disallow; paplašināts `lib/seo-robots-sitemap.test.ts`.
- **Esošie title/description nav mainīti**; zemāk tikai ieteikumi.

## Indeksējamie publiskie ceļi

Avots: `lib/seo-public-paths.ts` → `INDEXABLE_PUBLIC_PATHS` (× 4 locales sitemapā):

| Ceļš | Lapas metadati | Canonical + hreflang | JSON-LD (lapā) |
|------|----------------|----------------------|----------------|
| `/` (`page.tsx`) | `buildPublicPageMetadata` | jā | Organization + WebSite (layout), Service offers (sākums) |
| `/vin-koda-parbaude` | jā | jā | (saturs + iekšējās saites) |
| `/vin-dekoders` | jā | jā | - |
| `/pakalpojumi` | jā | jā | Service offers |
| `/biezi-jautajumi` | jā | jā | FAQPage |
| `/par-mums` | jā | jā | BreadcrumbList |
| `/blogs` | jā | jā | Blog (indeksa saraksts) |
| `/blogs/[slug]` | pielāgots `generateMetadata` | jā (tikai indeksējamas valodas) | BlogPosting |
| `/partneriem` | jā | jā | BreadcrumbList |
| `/privatuma-politika` | jā | jā | BreadcrumbList |
| `/lietosanas-noteikumi` | jā | jā | BreadcrumbList |
| `/partneriem/noteikumi` | jā | jā | - |

`app/[locale]/layout.tsx` metadati (mantojas, ja lapa neoverride): globālais **title template**, **keywords**, OG noklusējums, `robots: index, follow`. Indeksējamās apakšlapas **obligāti** izsauc `buildPublicPageMetadata`, lai canonical neuzkristu uz sākumlapu.

## Neindeksējamās publiskās / token plūsmas

Avots: `NEVER_INDEX_PUBLIC_PATHS` + atsevišķi apvalki.

| Maršruts | noindex avots | robots.txt |
|----------|---------------|------------|
| `/admin/**` | `app/admin/layout.tsx` | `/admin` |
| `/b/**`, `/s/**`, `/p/**`, `/a/**` | layout + lapu `metadata` | `/b/`, `/s/`, `/p/`, `/a/` |
| `/b2b-demo/**` | layout | `/b2b-demo/` |
| `/klienta-atskaite/**` | layout + page | `/klienta-atskaite/` |
| `/izsoles-izvele/**` | layout + page | `/izsoles-izvele/` |
| `/{locale}/pasutit`, `paldies` | `generateMetadata` | `/pasutit`, `/*/pasutit` u.c. (pēc labojuma) |
| `/{locale}/partneriem/konts/**`, `parole`, `registracija`, `apstiprinat` | lapu `generateMetadata` | prefiksots + `/*/…` |
| `/{locale}/papildinajums/[token]` | `generateMetadata` | `/*/papildinajums/` (pēc labojuma) |
| `/{locale}/provin-select-pieteikums` | `generateMetadata` (labots PR) | `/*/provin-select-pieteikums` |
| `/{locale}/demo/**`, `view/**`, `dev/**` | segmenta layout / page | `/demo/`, `/view/`; `/*/dev/` |

**Piezīme par zīmolu:** `/p/`, `/a/` layout **title** ir „Dzintarzeme Auto” (IRISS piedāvājuma / car share saites, ne PROVIN publiskā SEO). `/s/`, `/b/` lieto PROVIN AUDITS / BUSINESS. SEO mērķim šīs lapas ir **noindex**, tātad title neietekmē organisko pozicionējumu.

## Title un description (garums, trūkumi, unikalitāte)

Teksti no `messages/{lv,en,de,ru}/meta.json`, `vinCheck.json`, `legal.json`. **Nav tukšu atslēgu** indeksējamajām lapām.

### Title garums (aptuveni Google SERP)

| Lapa | lv | en | de | ru | Piezīme |
|------|----|----|----|-----|---------|
| Sākums | 52 | 51 | 49 | 44 | OK |
| VIN landing | **62** | 59 | **67** | 59 | de/ru/lv: virs ~60 zīmēm, SERP var nogriezt |
| VIN dekoders | 58 | 58 | **62** | 58 | DE title garāks |
| Pakalpojumi | 45 | 45 | 45 | 45 | OK |
| BUJ | 50 | 44 | 44 | 44 | OK |
| Par mums | 52 | **71** | **64** | 52 | EN/DE title garš |
| Blogs (indekss) | 58 | 58 | 58 | 58 | OK |
| Partneriem | 55 | 55 | 55 | 55 | OK |
| Privātums | **27** | **23** | **29** | (lv līdzīgi) | Īss, bet ar atšķirību no citām lapām |
| Noteikumi | **29** | **25** | **28** | - | Īss |
| Partneru noteikumi | 38 | **22** | **27** | - | EN īsākais |

**Unikalitāte:** vienādi title teksti dažādās lapās / valodās **nav** konstatēti.

### Description garums (mērķis ~150-160 zīmes)

| Lapa | Garākie novirzieni |
|------|-------------------|
| VIN landing DE | **175** zīmes (virs 160) |
| VIN dekoders DE | **166** zīmes |
| Partneriem LV | 122 |
| Noteikumi LV | 129 |
| Partneru noteikumi LV | 137 |

**Ieteikums (bez izmaiņām šajā PR):** saīsināt DE `vinCheck` / `vinDecoder` description; EN „About” title var saīsināt; juridisko lapu title var paplašināt ar „\| PROVIN”, ja vēlaties vienotu SERP zīmolu (šobrīd pietiekami atšķiras no citām lapām).

### Zīmols un „oficiālā dīlera dati”

- Publiskajos **Meta** tekstos dīlera pakotne formulēta kā oficiāla dīlera servisa vēsture (`offerDealerName` / `offerDealerDesc`), nevis SIA ĪRISS/Dzintarzeme SEO.
- About/Blogs description mencē **IRISS pieredzi** kā stāsta kontekstu (pārdevēja pieredze), ne kā pakalpojuma sniedzēju vietā PROVIN.LV.

### Cita novirze (tikai atskaitei)

- `app/[locale]/pasutit/page.tsx`: standarta pasūtījuma `description` ir **tikai latviešu** fiksēts teikums (ne `messages/`). Lapai ir `noindex`; ja kādreiz indeksētu, vajadzētu 4 valodu atslēgas.

## Canonical un hreflang

- Indeksējamās lapas: `publicPageAlternates()` → `canonical` = `https://www.provin.lv/{locale}{path}`, `languages` = visi `INDEXABLE_PUBLIC_LOCALES` + `x-default` → `lv`.
- Blogs: hreflang tikai valodām, kur `isBlogLocaleIndexable`; neindeksējamas valodas saņem `robots.index: false` un netiek ieliktas sitemap.
- `i18n/routing.ts`: `alternateLinks: false` (next-intl automātiskie linki izslēgti); hreflang tikai no Next `metadata.alternates`.

## Open Graph un Twitter

- Noklusējums: `DEFAULT_OG_IMAGE_PATH` (`/og.png`), 1200×630, `siteName` = `getCompanyPublicBrand()` (PROVIN.LV).
- Lapām ar `buildPublicPageMetadata`: `openGraph.url` = canonical, `locale` / `alternateLocale` pēc `openGraphLocale()`.
- Bloga raksti: `og:type` = `article`, vāka attēls vai fallback OG.

## robots.txt (`app/robots.ts`)

- `Allow: /`, `Sitemap: …/sitemap.xml`.
- Aizliedz admin, API admin, token ceļus, demo, view, atskaites, izvēles, `/test-*`, partneru kontu plūsmas.
- **Labojums 2025-12:** pievienoti Google atbalstītie `/*/pasutit`, `/*/paldies`, `/*/papildinajums/`, `/*/provin-select-pieteikums`, `/*/dev/` u.c., jo dzīvie URL ir ar `/{locale}/` prefiksu.

## sitemap.xml (`app/sitemap.ts` → `buildPublicSitemap`)

- Tikai kanoniski URL, ko apstiprina `isCanonicalSitemapHref()`.
- Izslēdz `GSC_REDIRECTING_INDEX_URLS` un `GSC_NOINDEX_SITEMAP_BLOCKLIST` (kļūdaini indeksējami URL no GSC vēstures).
- Blogs: timeout aizsardzība (`SITEMAP_BLOG_LIST_TIMEOUT_MS`), lai Blob kavēšanās nerada 500.
- Vitest: katrs `loc` un hreflang atbilst `isIndexablePublicPage` + `publicPageRobots.index === true`.

## JSON-LD

| Veids | Kur | Derīgums |
|-------|-----|----------|
| Organization + WebSite | `SiteJsonLd` (locale layout) | `@graph`, bez juridiskā vārda/adreses publiski |
| Service / Offer | sākums, pakalpojumi | Cenas no `PUBLIC_SERVICE_OFFERS`; MINI slēpts no saraksta pēc produkta noteikumiem |
| FAQPage | BUJ | Jautājumi/atbildes no tulkojumiem |
| Blog / BlogPosting | blogs | Valodas atbilst indeksācijas noteikumiem |
| BreadcrumbList | vairākas lapas | Absolūti URL ar locale |

Vitest: `lib/seo-json-ld.test.ts` (Organizācija bez privātajiem rekvizītiem, FAQ URL ar prefiksu).

## Automatizētā pārbaude

- `lib/seo-robots-sitemap.test.ts`: robots.txt, sitemap indeksējamība, GSC blocklist, **token/admin failu noindex** avotā, bloga locale filtrs.
- `lib/seo-public-metadata.test.ts`: canonical, hreflang, robots vārteja.
- `lib/seo-json-ld.test.ts`: shēmu pamatforma.

## Veiktie labojumi (šis zars)

1. `app/[locale]/provin-select-pieteikums/page.tsx`: `robots: { index: false, follow: false }`, kad SELECT forma ir publiska (saskaņā ar `NEVER_INDEX_PUBLIC_PATHS`).
2. `app/robots.ts`: locale prefiksa disallow šabloni privātajām plūsmām.
3. `lib/seo-robots-sitemap.test.ts`: token maršrutu noindex un jauno robots disallow pārbaude.

---

**Nav veikts (pēc uzdevuma):** merge, deploy, esošo meta tekstu rediģēšana, PDF/izskata izmaiņas.