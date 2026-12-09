# Iekšējo saišu audits (2026-12)

Statiska koda pārbaude pret `app/` maršrutiem un `next-intl` (`localePrefix: "always"`). Nav veikts pieprasījums uz production; nav mainīts lietojuma kods.

## Metodika

1. Maršrutu koks no `app/` (547 `page.tsx` / `route.ts` punkti, ieskaitot route groups un dinamiskos segmentus).
2. Statisko iekšējo ceļu meklēšana avotos (bez `*.test.*` un fixtures):
   - `href="/…"`, `href={'/…'}`, `href: "/…"`
   - `router.push('/…')`, `redirect('/…')` (`next/navigation` un `@/i18n/navigation`)
   - `destination: "/…"` (`next.config.ts`)
   - e-pastu veidnēs: `` `${origin}/…` ``, `` `https://www.provin.lv/…` ``
3. Ceļa derīgums: tieša sakritība ar maršrutu, `public/` statiskais fails, vai `next.config.ts` / `middleware` 308/307 (legacy aliasi `lib/seo-public-paths.ts` `LEGACY_PATH_ALIASES`).
4. Lokales prefikss: publiskajām lapām zem `app/[locale]/` — `@/i18n/navigation` `Link` / `useRouter` drīkst lietot ceļu **bez** `/lv` (prefiksu pievieno bibliotēka). `next/link` un `<a>` ārpus `[locale]` apvalka tiek atzīmēti atsevišķi.
5. Sitemap: `lib/seo-sitemap.ts` + `INDEXABLE_PUBLIC_PATHS` / `NEVER_INDEX_PUBLIC_PATHS` (`lib/seo-public-paths.ts`).
6. Redirect cilpas: ķēde no `next.config.ts` `redirects()` un legacy aliasiem (maks. 25 soļi).

## Maršrutu konteksts

| Zona | Prefikss | Piezīmes |
|------|-----------|----------|
| Publiskā vietne | `/lv`, `/en`, `/de`, `/ru` | `i18n/routing.ts`: `localePrefix: "always"`; `/` → `/lv` (`next.config.ts`) |
| Admin, API, tokeni | bez lokales | `/admin/*`, `/api/*`, `/p/`, `/b/`, `/s/`, `/a/`, `/apmaksa/`, utt. |
| Klienta atskaite | rewrite | Publiski `/{locale}/atskaite/{token}` → `klienta-atskaite/...` |

## Statistika (statiskā skena)

| Rādītājs | Vērtība |
|---------|--------|
| Skenēti `.ts` / `.tsx` (bez testiem) | 2939 faili |
| Atrasti statiski iekšējie ceļi (unikāli avota rindas) | 271 |
| App maršrutu punkti | 547 |

## 1. Saites uz neeksistējošiem maršrutiem

**Nav atrasts** neviens statisks ceļš (bez testiem), kas pēc lokales papildināšanas, `public/` faila vai konfigurētā redirecta joprojām neatbilst nevienam maršrutam.

Piezīmes:

- Dinamiski segmenti (`/admin/orders/{sessionId}`, `/lv/papildinajums/{token}`, `/lv/blogs/{slug}`) tiek uzskatīti par derīgiem, ja bāzes segments eksistē.
- Tīrs `/admin/orders` (bez `sessionId`) **nav** atsevišķas lapas; kodā tas parādās tikai kā prefikss (`orderDetailHrefBase + id`), nevis kā statiska saite uz tukšu ceļu.
- Paraugu PDF ceļi (`/samples/*.pdf`) ir `public/` vai `next.config.ts` redirect.

## 2. Saites bez lokales prefiksa (kur vajag / kad nē)

### Derīgi (next-intl)

Lielākā daļa publisko saišu izmanto `@/i18n/navigation` ar ceļiem bez `/lv`, piemēram:

- `lib/paths.ts` (`pakalpojumiHref()`, `vinCheckHref()`, …) — komentārs: tikai ar `Link` no i18n.
- `lib/site-rail-sections.ts` (`buildSiteRailSections`) — `/pakalpojumi`, `/blogs`, `/partneriem`, utt.
- `components/Footer.tsx`, `components/OrderForm.tsx`, B2B komponentes ar `useRouter` no i18n.

Šīs saites runtime saņem `/lv/...` (vai aktīvo lokali) — **nav kļūda**.

### Apzināti fiksēts `/lv` (lapas ārpus `[locale]`)

Šīs lapas nav `app/[locale]/` kokā; juridiskās saites un atgriešanās uz vietni ir cieti uz LV:

| Fails | Rinda | Ceļš |
|-------|------:|------|
| `components/business-link/BusinessLinkForm.tsx` | 214, 218 | `/lv/lietosanas-noteikumi`, `/lv/privatuma-politika` |
| `components/business-link/BusinessPartnerLinkPage.tsx` | 221, 279, 283 | `/lv`, `/lv/lietosanas-noteikumi`, `/lv/privatuma-politika` |
| `app/b/slegta/page.tsx` | 28 | `/lv` |

`next/link` (ne i18n). EN/DE/RU partnera skatā juridiskās saites vienmēr ved uz latviešu kopiju — zināma produkta iezīme, ne salūzts maršruts.

### Bezlokales ceļi ar 308 redirect (kanons nav prefiksā)

`next.config.ts` un apex `middleware` pārvirza uz `/lv/...`, piemēram `/pakalpojumi` → `/lv/pakalpojumi`. Statiskajā HTML tie reti parādās; ja parādās, tie **strādā**, bet SEO kanoniskais URL ir ar lokali (`lib/seo-public-paths.ts` `GSC_REDIRECTING_INDEX_URLS`).

## 3. Sitemap (`app/sitemap.ts`)

- Avots: `buildPublicSitemap()` → `INDEXABLE_PUBLIC_PATHS` × `PUBLIC_LOCALES` (`lv`, `en`, `de`, `ru`).
- Katram indeksējamam ceļam eksistē `app/[locale]/.../page.tsx` (tukšais `""` → `app/[locale]/page.tsx`).
- `NEVER_INDEX_PUBLIC_PATHS` (`/pasutit`, `/paldies`, `/partneriem/konts`, `/dev`, `/view`, `/papildinajums`, utt.) **nav** `INDEXABLE_PUBLIC_PATHS` sarakstā — sitemap tos neģenerē.
- Bloga ieraksti: dinamiski no Blob ar `isBlogLocaleIndexable`; nepareizi slugi tiek izlaisti caur `isCanonicalSitemapHref` (šajā auditā saturs netika lasīts).
- `GSC_NOINDEX_SITEMAP_BLOCKLIST` URL (piem. `?plan=mini`, noteikti blogi, samples PDF) nav sitemap loģikas daļa — atbilstoši.

**Secinājums:** statiskajā sitemap konfigurācijā nav ierakstu uz neeksistējošu lapu vai apzināti noindex ceļiem no `NEVER_INDEX` saraksta.

## 4. Redirect cilpas

Pārbaudīti starta punkti: `/`, `/lv`, `/faq`, `/lv/faq`, `/pakalpojumi`, `/lv/pakalpojumi`, legacy aliasi.

**Cilpu nav.** Tipiska ķēde: `/` → `/lv` (stabilā galapunkts); `/faq` → `/lv/biezi-jautajumi`.

## 5. E-pastu un paziņojumu ceļi (izlase)

| Avots | Ceļa paraugs | Piezīme |
|-------|--------------|---------|
| `lib/admin-unpaid-payment-link.ts` | `/{locale}/pasutit?vin=…` | Lapā `noindex` (`NEVER_INDEX`) |
| `lib/order-upsell.ts` | `/lv/papildinajums/{token}` | Derīgs maršruts; `noindex` |
| `lib/client-report-link.ts` | `/{locale}/atskaite/{token}` | Rewrite uz `klienta-atskaite` |
| `lib/notify.ts`, `lib/b2b-order-notify*.ts` | `/admin/orders/{id}` | Admin maršruts |
| `lib/email/send-transactional.ts` | `/?plan=audits#home-hero` | Query `plan` — robots `noindex` (`middleware`); atbilst `GSC_NOINDEX_SITEMAP_BLOCKLIST` principam |

## 6. Slēgti / redirect uz sākumu

`middleware` + `lib/legacy-standalone-product-routes.ts`: `/provin-select-pieteikums`, `/provin-audits`, `/demo/*` u.c. → redirect uz `/lv`. Publiskās navigācijas saites uz tiem netika atrastas (`isProvinSelectPublic()` ir `false`).

## Kopsavilkums

- Statiskajā kodā **nav konstatētas salūztas iekšējās saites** uz neesošiem App Router maršrutiem.
- Publiskajā UI lokales prefikss ir konsekventi caur **next-intl navigation**; izņēmumi ir dokumentēti (`business-link`, `/b/slegta` ar fiksētu `/lv`).
- **Sitemap** statiskā daļa atbilst esošām indeksējamām lapām; noindex plūsmas sitemap neietekmē.
- **Redirect cilpu** nav.

Ieteikums uz vēlāku (ārpus šī audita): ja business lapām vajag DE/EN juridiskos ceļus, apsvērt `client-link` stila `legal.hrefs` vai valodu no konteksta, nevis tikai `/lv/...`.

Ziņai: Andris