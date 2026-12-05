# Publiskās vietnes tehniskais SEO un saišu audits (2026-12)

Veikts lokāli (`next build` + `next start`), bez production deploy. Valodas: lv, en, de, ru.

Audita rīki repozitorijā:

- `lib/seo-robots-sitemap.test.ts` - robots.txt, sitemap.xml, hreflang un indeksējamība
- `lib/seo-messages-audit.test.ts` - title/description garumi un dublikāti no `messages/`
- `lib/seo-html-audit.test.ts` - HTML virskatu parsētājs
- `scripts/seo-audit-http.mjs` - HTTP pārbaude pret `PREVIEW_URL` (pēc `next start`)

## Kopsavilkums: atradumi pa kategorijām

| Kategorija | Pirms labojumiem | Pēc labojumiem | Piezīme |
|------------|------------------|----------------|---------|
| robots.txt / sitemap.xml | 0 | 0 | Vitest + manuāla pārbaude; sitemap ~45+ loc (starpība atkarīga no bloga ierakstiem) |
| hreflang / canonical | 0 | 0 | Indeksējamām lapām `buildPublicPageMetadata` / bloga `generateMetadata` |
| title / meta garums | 4 brīdinājumi | 4 | Bez teksta maiņas (DE/EN robežas) |
| H1 (trūkst / dublēti) | 0 | 0 | HTTP audits indeksējamām lapām no sitemap |
| Iekšējās saites 404 / redirect ķēdes | 0 | 0 | Publiskais menu izmanto `@/i18n/navigation` |
| Open Graph attēli | 0 | 0 | Noklusējums `/og.png`; blogam ar vāku - cover |
| JSON-LD derīgums | 0 | 0 | `lib/seo-json-ld.test.ts` + HTTP parsēšana |
| Nejauša indeksācija | 4 | 0 | Skat. labojumus zemāk |

## Ko pārbaudīja sitemap un robots

- `app/sitemap.ts` emitē tikai `INDEXABLE_PUBLIC_PATHS` + indeksējamus bloga rakstus (`lib/seo-public-paths.ts`).
- `NEVER_INDEX_PUBLIC_PATHS` (pasūtījums, paldies, demo, dev, view utt.) nav sitemap.
- `robots.txt` norāda `sitemap.xml`, bloķē `/admin`, `/api/admin`, īsās saites `/p/`, `/a/`, `/s/`, `/demo/`, partneru kontu plūsmas utt.
- GSC bloklistes `GSC_REDIRECTING_INDEX_URLS` un `GSC_NOINDEX_SITEMAP_BLOCKLIST` nav sitemap (vitest).

## Title un meta description

`lib/seo-messages-audit.ts` salīdzina garumus (brīdinājuma josla: title ~20-65, description ~50-165):

1. `en` / `about` - title garums 71
2. `de` / `vin-check` - title 67, description 175
3. `de` / `vin-decoder` - description 166

Dublikātu title starp dažādām lapām nav (vitest).

## H1

Indeksējamās lapas: viens galvenais H1 (sākums caur `ProvinPricingHero`, VIN lapas, FAQ, pakalpojumi, partneri, blogs u.c.). Demo / admin / saites ar tokenu - ārpus publiskā SEO.

## Iekšējās saites

- Publiskais UI: relatīvie ceļi caur `Link` no `@/i18n/navigation` (pareizs locale prefikss).
- `components/business-link/*` un daļa klienta saišu: hardcoded `/lv/...` uz noteikumiem (B2B / token lapas, `noindex`). Nav salauzts 404, bet nav valodas konsekvences - atstāts dokumentācijai.

## Open Graph un JSON-LD

- OG: `metadataBase` + `DEFAULT_OG_IMAGE_PATH` (`/og.png`, 1200x630).
- JSON-LD: Organization, WebSite, FAQ, Service offers, bloga `BlogPosting` (`lib/seo-json-ld.ts`), vitest.

## Nejauša indeksācija (pirms labojumiem)

1. **`public/*.html` prototipi (25 faili)** - bez `X-Robots-Tag`; tieši atvērami no saknes. Nav sitemap, bet meklētājs varēja indeksēt, ja atrada saiti.
2. **`/[locale]/dev/*`** - layout mantoja `robots: index` no `app/[locale]/layout.tsx`; tikai atsevišķām lapām bija `noindex`.
3. **`robots.txt`** - nebija `/*/dev/` disallow.
4. **`/[locale]/provin-select-pieteikums`** - kad funkcija publiska, trūka `robots: noindex` (ceļš `NEVER_INDEX_PUBLIC_PATHS`).

Citi jau aizsargāti: `demo`, `view`, `admin`, `b2b-demo`, `/samples/*.pdf`, īsās saites, atskaites (next.config + middleware).

## Izpildītie drošie labojumi (zars `cursor/seo-audits-bec3`)

1. `next.config.ts` - `X-Robots-Tag: noindex, nofollow` saknes `*.html` prototipiem.
2. `app/[locale]/dev/layout.tsx` - segmenta `metadata.robots` noindex.
3. `app/robots.ts` - `/*/dev/` un `/dev/` disallow.
4. `app/[locale]/provin-select-pieteikums/page.tsx` - `robots: noindex` publiskajam režīmam.
5. Audita bibliotēka un `scripts/seo-audit-http.mjs` (atkārtošanai lokāli).

**Nav darīts (pēc uzdevuma):** tekstu maiņas, `public/*.html` dzēšana, PDF kods, merge, deploy.

## Top 5 neizlabotie (apzināti)

1. **Meta garumi DE/EN** - prasa satura īsināšanu tulkojumos, ne tikai tehniku.
2. **`public/*.html` failu klātbūtne** - noindex headeri samazina risku; faili paliek dizaina arhīvam.
3. **Business-link `/lv/` noteikumi** - token lapās; labošana skartu B2B copy / UX, ne kritisko publisko SEO.
4. **Sākumlapa ar `?plan=`** - noindex metadata + `nofollow` uz saitēm; query URL nav sitemap (GSC blocklist).
5. **Plānas bloga lokalizācijas (de/ru/en)** - apzināti `noindex` un ārpus sitemap; hreflang tikai indeksējamām valodām.

## Lokālā HTTP pārbaude

```bash
NODE_OPTIONS='--max-old-space-size=8192' npm run build
npm run start -- --hostname 127.0.0.1 --port 3000
PREVIEW_URL=http://127.0.0.1:3000 node scripts/seo-audit-http.mjs
# Vai ar localhost, ja `NEXT_PUBLIC_SITE_URL` buildā ir localhost (skripts normalizē sitemap origin uz PREVIEW_URL).
```

Rezultātu JSON: `docs/seo-audit-http-results.json` (ģenerē skripts).

## Atkārtošana pirms release

```bash
NODE_OPTIONS='--max-old-space-size=8192' npx tsc --noEmit
npx eslint --max-warnings 0 <mainītie faili>
npx vitest run lib/seo-robots-sitemap.test.ts lib/seo-messages-audit.test.ts lib/seo-html-audit.test.ts
```