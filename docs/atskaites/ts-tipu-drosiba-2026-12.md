# TypeScript tipu drošības audits (2026-12)

Datums: 2026-12-04. Apgabali: `lib/`, `app/api/`, `components/`. Mērķis: saskaitīt biežākos tipu vājinājumus un izlabot drošus gadījumus `lib/` un `app/api/` bez uzvedības maiņas. PDF kods un `app/api/webhooks/stripe` netika mainīts.

## Metodika

Automātiska skenēšana pa visiem `*.ts` / `*.tsx` failiem mapēs:

| Markieris | Regulārā izteiksme (apartenē) |
|-----------|------------------------------|
| `: any`, `<any>`, `any[]`, `as any` | tipu anotācijas |
| `@ts-ignore`, `@ts-expect-error`, `@ts-nocheck` | komentāru suppress |
| `!` non-null | `.`, `[` tieši aiz `!` (regex capture, masīva elements u.tml.) |
| Mainīgie `any` | `const any` / `let any` (ne TypeScript tips, bet mulina metrikas) |

Atsevišķi: `lib/` sadalījums produkcija / testi / ceļš ar `pdf` nosaukumā.

## Saskaitījums pirms labojumiem

| Apgabals | `: any` / `as any` | `@ts-ignore` / `@ts-expect-error` | `!` non-null (apt.) | `const`/`let any` |
|----------|-------------------:|----------------------------------:|--------------------:|------------------:|
| `lib/` produkcija (bez pdf) | 1 | 0 | 411 | 11 |
| `lib/` testi | 24 | 0 | 653 | 0 |
| `lib/` pdf ceļi | 1* | 0 | 128 | 0 |
| `app/api/` | 0 | 0 | 17 | 0 |
| `components/` | 0 | 0 | 33 | 0 |
| **Kopā (trīs mapes)** | **26** | **0** | **1242** | **11** |

\* Vienīgais «`: any`» produkcijas pdf failā ir AI prompta angļu teikums (`source-pdf-ai-extract.ts`), ne TypeScript tips.

Secinājums: repo jau ir stingrs pret `any` un `@ts-ignore`. Galvenā atlikušā slodze ir `!` non-null (īpaši regex capture grupās un masīvu piekļuvē).

## Izlabojumi šajā zarā (drošie)

Apmērami **53** tipu vietas `lib/` un `app/api/` (bez pdf un Stripe webhook):

1. **Mainīgo pārdēvēšana** (`const any` / `let any` → semantiski vārdi) 11 failos, lai metrikas un lasāmība atbilstu tipiem (`dealer-check-history`, `dealer-check-manual-order`, `iriss-autoparks-dropbox-sync`, `listing-peek-comment-presets`, `odometer-anomaly-classify`, `iriss-piedavajumi`, `iriss-pavadzimes-parse`, `quick-eval-v4`, `vin-scan/summary`, `vin-scan/manual-order-seed`, `vendor-report-warnings`).
2. **Īsti `any` tipi testos** aizvietoti ar mock tipiem: `lib/iriss-waybill-warm.test.ts` (Playwright imitācija), `lib/iriss-waybill-adapter.test.ts` (`WaybillAdapterCjs`, `RefillArgs`).
3. **Non-null noņemšana / sašaurināšana** produkcijā: `dealer-data-job-merge`, `dealer-data-absent-guard`, `dealer-quality-gate`, `dealer-review-score`, `country-names-lv`, `quick-eval-v4`.
4. **API maršruti**: `app/api/partner/orders/bulk/route.ts`, `app/api/iriss-piedavajums/respond/route.ts`, `app/api/admin/iriss-autoparks-v2/pamatdati/[id]/foto/route.ts` (izvairīšanās no `!`, skaidrāka sašaurināšana).

Nav mainīta: PDF ģenerēšana/parse biznesa loģika, `app/api/webhooks/stripe`, `components/` izkārtojums.

## Saskaitījums pēc labojumiem (tā pati metodika)

| Apgabals | `: any` / `as any` | `@ts-ignore` / `@ts-expect-error` | `!` non-null (apt.) | `const`/`let any` |
|----------|-------------------:|----------------------------------:|--------------------:|------------------:|
| `lib/` produkcija (bez pdf) | **0** | 0 | **399** | **0** |
| `lib/` testi | **0** | 0 | 653 | 0 |
| `lib/` pdf ceļi | 1* | 0 | 128 | 0 |
| `app/api/` (bez stripe) | 0 | 0 | **14** | 0 |
| `components/` | 0 | 0 | 33 | 0 |

## Atlikušie riski un ieteikumi

- **`!` non-null**: vēl simtiem vietu `lib/` (īpaši `unified-mileage*.ts`, `cc-vin-report-parse.ts`, `comment-contradiction-check.ts`). Nākamais solis: pakāpeniski aizvietot ar `??`, lokāliem `const` pēc `if` guard vai tipu sašaurinātājiem, failu pa failam ar testiem.
- **PDF apakšsistēma**: atsevišķs audits ar skaidru «pdf» failu sarakstu; šeit neaizskarts.
- **`@ts-ignore`**: nav atrasts - turpināt aizliegumu jaunam kodam.

## Nobraukums (unified-mileage + km daļa comment-contradiction)

Fokuss: `lib/unified-mileage.ts`, `lib/comment-contradiction-check.ts` (tikai km atpazīšana, rollback, CSDD ārvalstu km, kanonisko faktu rādījumu parse). PDF līkne (`unified-mileage-chart.ts`) netika mainīta.

| Fails:rinda (pirms) | Risks | Rīcība |
|---------------------|-------|--------|
| `unified-mileage.ts:187` | Regex capture grupa teoretiski tukša | `m?.[1]` / `m[2]` pārbaude pirms `padStart` |
| `unified-mileage.ts:278` | `ranked[0]!` pēc tukša masīva | `if (!newest) return null` |
| `unified-mileage.ts:342` | `sorted[i]!` / `sorted[j]!` | `rowI` / `rowJ` ar `break` |
| `unified-mileage.ts:449` | `cluster[0]!` tukšam klasterim | `at(-1)` + agrīna tukša `display` atgriešana |
| `unified-mileage.ts:470` | `knownCountries[0]!` | `knownCountries[0] ?? primary.country` |
| `unified-mileage.ts:508` | `parseOdometerKm!` (jau filtrēts) | `if (km === null) continue` |
| `unified-mileage.ts:908` | `trustedMaxKm!` ārpus TS sašaurināšanas | Eksplicīts `trustedMaxKm !== null` ifā |
| `unified-mileage.ts:998-1024` | Masīva indeksi / `pts[i]!` | Guard pēc `idxA`/`idxB` un `pts[i]` |
| `unified-mileage.ts:1073-1113` | Analīzes cilpa `pts[i±1]!` | `prevPt` / `nextPt` / `continue` ja trūkst |
| `unified-mileage.ts:1487` | `h.odometer!` pēc filter | `flatMap` ar `odo?.trim()` |
| `unified-mileage.ts:1646-1654` | Tabulas / kv parse capture | Kolonnu trim pēc `if (date && …)` |
| `comment-contradiction-check.ts:59` | `m[1]!` regex | `if (!cap) continue` |
| `comment-contradiction-check.ts:529,580,646` | `sentences[0]!` rollback / km | `sentences[0] ?? text` |
| `comment-contradiction-check.ts:1130-1203` | Kanoniskās lapas km rindu parse | `?? ""` capture grupām |

Reāla loģikas kļūda netika konstatēta: labojumi ir aizsardzība pret `undefined` (TypeError), ne uzvedības maiņa parastos datos.

Jauni testi: `lib/unified-mileage-nonnull-safety.test.ts`, `lib/comment-contradiction-km-nonnull.test.ts`.

## Pārbaude pirms PR

- `NODE_OPTIONS='--max-old-space-size=8192' npx tsc --noEmit`
- `npx eslint` uz mainītajiem failiem
- Vitest uz skartajām modulēm (dīlera merge, waybill testi, valstu kodi, quick-eval, API route testi ja ir)
- Papildus: `npx vitest run lib/unified-mileage lib/comment-contradiction`

Ziņai: Andris.