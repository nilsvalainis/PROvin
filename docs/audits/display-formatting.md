# Audits: skaitļu, naudas, attāluma un datumu attēlošana

**Datums:** 2025-12-04 (atjaunināts pēc PR #1710 labojumiem)  
**Apjoms:** web (publiskā vietne), admin UI, e-pasta teksti / `lib/email/*`, i18n (`messages/**`). **PDF ģenerators nav labots** - tikai atzīmes zemāk.  

### Izlabots PR #1710 (2. kārta)

- **P1 km:** `lib/carfax-us-report-parse.ts`, `lib/vin-scan/parse-joj.ts` - lietotāja tekstā tikai `km`; `miles` / `mi` struktūrā.
- **P1 hidrācija:** `formatMoneyCentsDisplay` (`lib/format-money.ts`) - deterministisks centu → `39,99 €` / `4,50 $`; `formatMoneyEur` to izmanto (t.sk. `AdminOrdersTable`).
- **P2 nauda:** `formatOneautoCostEur`, `AdminHeardAboutCard`, `AdminBusinessPogaCard`, `AdminB2bPartnerEmbed`, `MenuWidgetContent`.
- **P2 datumi / km:** `Europe/Riga` vairākās admin vietās; `formatKmGrouped` mobilajā dīlera panelī, VIN atmiņā, Igaunijas pretrunu tekstos.
- **Parāds:** `FORMAT_KNOWN_DEBT_COUNT = 7` (`lib/display-formatting-audit.test.ts`).
**Kanons (mērķis):** LV nauda `39,99 €` (komats, 2 dec., atstarpe pirms `€`); tikai **km** (jūdzes konvertē); datumi **`DD.MM.GGGG`** ar `Europe/Riga` (laikam `DD.MM.GGGG HH:MM`); tūkstoši ar atstarpi; visur īsā ASCII defise `-`; EN lokālē atbilstošs EN formāts (piem. `€24.99`).

## Kopīgie formatētāji (esošais centrs)

| Modulis | Funkcijas | Piezīmes |
| --- | --- | --- |
| `lib/format-money.ts` | `formatMoneyCentsDisplay`, `formatMoneyEur` | Deterministisks: `39,99 €`, `4,50 $` (parasta atstarpe); SSR-drošs admin tabulām. |
| `lib/miles-to-km.ts` | `milesToKmRounded`, `formatKmGrouped`, `milesToKmGrouped` | Tūkstoši ar parastu atstarpi; nav `Intl`. |
| `lib/riga-datetime.ts` | `formatRigaIsoShort` | `DD.MM.GGGG HH:MM`, `Europe/Riga`, `en-GB` + `formatToParts`. |
| `lib/format-order-datetime.ts` | `formatOrderTimestampSec` | `Intl` ar `dateStyle: "long"` + `timeStyle: "short"` - **nav** īsā `DD.MM.GGGG`. |
| `lib/promo/black-friday.ts` | `formatPromoEur` | LV: `24,99 €`; EN: `€24.99` (apzināts). |
| `lib/iriss-price-format.ts` | `formatIrissEurWhole`, `formatIrissEurCents` | IRISS; tūkstoši ar `\u00a0`. |
| `lib/loss-amount-format.ts` | `normalizeLossAmountEurDisplay`, `formatLossEurWholeDisplay` | LTAB / negadījumu summas (bez centiem vai ar komatu). |
| `lib/ltab-report-extract.ts` | `formatLtabCentsAsEur`, `formatLtabCertificateAmountEur`, `formatLtabIssuedAtFromIso` | Centi + `DD.MM.GGGG HH:MM:SS` Rīgā. |
| `lib/csdd-bloki.ts` | `formatNum` + eiro helper | PDF/CSDD bloki (daļēji klienta HTML). |

**Secinājums:** vienots centrs **nav** - vairums UI izmanto lokālus `toFixed` / `toLocaleString("lv-LV")` kopējumus.

## Apiešana (paraugi)

- **Nauda (vēl):** `lib/b2b-wallet.ts`, `lib/b2b-partner-copy.ts`, `lib/stripe-charge-events.ts`, `lib/quick-eval-cards.ts` (`priceFmt`), `lib/admin-ad-attribution-stats.ts`, `lib/iriss-listings-ai-filter.ts` (`EUR` bez simbola). *(Oneauto, Business poga, HeardAbout, B2B embed, menu ienākumi - salāgoti.)*
- **Km:** `formatKmGrouped` - `"use" ` count ~15; `toLocaleString("lv-LV")` + `replace(/,/g," ")` - desmitiem vietu admin / quick-eval / VIN avotos.
- **Datumi:** `formatRigaIsoShort` - reti; plaši `new Date(...).toLocaleString("lv-LV")` **bez** `timeZone: "Europe/Riga"` (sk. `AdminVinRegistrySourceBlock`, `AdminSavablePortfolioFileRow`, `AdminAuditKnowledgePanel`).
- **Hidrācija:** `formatMoneyEur` tagad deterministisks; `ClientHydrationGate` `AdminOrderDetailView` paliek kā drošības tīkls datumam.

## PDF (neauditēts labojumam)

Atsevišķi `Intl.DateTimeFormat("lv-LV")`, `toFixed`, km/grafiki: `lib/client-report-html.ts`, `lib/pdf-dealer-cover-mileage.ts`, `lib/pdf-mileage-history.ts`, `lib/iriss-pasutijums-pdf.ts`, `lib/invoice-pdf.ts`, u.c. (`rg 'Intl\.(Number|DateTime)Format' lib/pdf-*.ts lib/client-report*.ts` - simtiem atsauču). Klienta PDF formātu regresijām jau ir `lib/pro-audit-formats-d.test.ts`, `lib/pdf-dates-europe-riga.test.ts`.

## Garās svītras (`–`, `—`)

- `messages/**` - **nav** em/en domuzīmju (pārbaudīts `rg`).
- Klienta/e-pasta teksti - vairāki **aizlieguma** testi (`lib/email/*.test.ts`, `lib/dealer-data-client-email.test.ts`).
- Atlikušās vietas galvenokārt **koda komentāros** vai iekšējos prompt/doc failos (`scripts/comment-generation-prompts.md`, `components/**` JSDoc) - lietotājam nerādās.

## Jūdzes / `mi`

- **Konversija:** `lib/miles-to-km.ts`, ingest (`checkthisreg`, `carfax`, `outvin`, u.c.) - pārsvarā kārtībā.
- **Rādīšana admin:** CARFAX ASV + JoJ laboti; `lib/pdf-report-top.ts` - tikai PDF (neapstrādāts).
- **Lint:** `lib/pre-pdf-ai-lint.ts` brīdina par `mi` ✨ tekstā.

## Atradumi (tabula)

| Vieta | Problēma | S | Ieteikums |
| --- | --- | --- | --- |
| `lib/format-order-datetime.ts:9-14` | Admin pasūtījuma laiks kā „2023. gada 15. novembris …”, ne `DD.MM.GGGG` | P2 | Ja vajag īso formātu - `formatRigaIsoShort` vai jauns `formatOrderDateShort`; vai dokumentēt, ka admin izmanto `long`. |
| `lib/format-money.ts:7-12` | `\u00a0` pirms `€`; citur bieži parasta atstarpe | P2 | Vienot ar `formatIrissEurCents` / `formatPromoEur` vai dokumentēt NBSP kā kanonu naudai. |
| `components/admin/AdminOrderDetailView.tsx:621` | Tikai šeit `ClientHydrationGate` + `formatMoneyEur` | P1 | Vai vākt naudu ar deterministisku formatētāju bez `Intl` serverī, vai gate visā admin tabulā. |
| `components/admin/AdminOrdersTable.tsx:426,1314` | `formatMoneyEur` SSR bez gate | P1 | Tāds pats risks kā iepriekš; salīdzināt servera/klienta HTML CI. |
| `components/admin/AdminHeardAboutCard.tsx:8-9` | `toLocaleString` naudai (max 2 dec., bet locale atkarīgs); datums bez `Europe/Riga` | P2 | `formatMoneyEur` + `formatRigaIsoShort` / en-GB parts. |
| `components/admin/mobile/MenuWidgetContent.tsx:98` | `revenueCents/100` → `toLocaleString` bez decimāliem | P2 | `formatMoneyEur` vai `formatIrissEurCents`. |
| `lib/oneauto-catalog.ts:234-236` | `€${n.toFixed(2)}` - EN kārtība, punkts | P2 | `formatPromoEur` vai `formatMoneyEur` (centi). |
| `lib/dealer-check-delivery.ts:19` | `lastCostEur: (cents/100).toFixed(2)` - `79.99` | P2 | Centi → kopīgs LV formatētājs. |
| `lib/dealer-check-manual-order.ts:263` | Tas pats | P2 | Kā iepriekš. |
| `lib/dealer-data-job.ts:356` | Iekšējs EUR strings ar `.` | P3 | Ja nonāk UI - formatēt. |
| `lib/carfax-us-report-parse.ts:259` | Lietotājam redzams admin teksts: `… mi (… km)` | P1 | Vienīgi km vai km ar iekavu oriģinālā `mi` tikai kā metadati; saskaņā ar `AI_MILES_KM_RULES`. |
| `lib/vin-scan/parse-joj.ts:123-127` | Rinda ar atsevišķu `… mi` (ASV) | P1 | Rādīt tikai km; `mi` glabāt struktūrā, nerādīt. |
| `lib/quick-eval-cards.ts:158-186` | Lokāls `priceFmt` / `kmFmt`; cenu izmaiņa ar `→` | P2 | Izmantot `formatKmGrouped` / kopīgu naudu; `→` - produkta lēmums. |
| `lib/iriss-listings-ai-filter.ts:18` | `… EUR` ne `€` | P2 | `formatIrissEurWhole` vai kanons. |
| `lib/csdd-registry-signals.ts:217` | `… EUR` suffix | P2 | `… €` ar grupēšanu. |
| `components/admin/IrissStaffUsersClient.tsx:83-88` | `getFullYear()` / lokālais `Date` bez Rīgas TZ | P2 | `Europe/Riga` caur `formatRigaIsoShort` vai en-GB parts. |
| `components/admin/AdminVinRegistrySourceBlock.tsx:488` | `toLocaleString("lv-LV")` bez TZ | P2 | `timeZone: "Europe/Riga"`. |
| `components/admin/AdminSavablePortfolioFileRow.tsx:31` | Datums bez TZ | P2 | Kā iepriekš. |
| `components/admin/AdminAuditKnowledgePanel.tsx:52` | Datums bez TZ | P2 | Kā iepriekš. |
| `lib/b2b-wallet.ts:195` | Duplicēts `(cents/100).toFixed(2).replace` | P2 | Ekstraktēt `formatLvEurFromCents` un lietot visur B2B. |
| `lib/b2b-partner-copy.ts:406` | Tas pats | P2 | Kā iepriekš. |
| `lib/stripe-charge-events.ts:89` | Tas pats | P2 | Kā iepriekš. |
| `lib/admin-ad-attribution-stats.ts:416-431` | `toLocaleString` + manuāla nauda EUR/RoAS | P2 | Vienots modulis + testi. |
| `lib/vin-sources/estonia-parse.ts:57` | `value.toFixed(2) €` - punkts | P2 | LV komats. |
| `messages/en/*.json` (cenas) | `€24.99` / `from €69.99` | P3 | Atbilst `formatPromoEur` EN zarai; apzināti. |
| `messages/lv/misc.json:14` | `99,99 €` | - | Saskaņā ar kanonu. |
| `lib/consultation-whatsapp-quick-pdf.ts:51` | `toLocaleString("lv-LV")` (PDF-adjacent) | P3 | PDF nav mainīts; piezīme. |
| `lib/claim-rows-parse.ts:87+` | Iekšējie `EUR` virknes avotu datos | P3 | Normalizēt uz `€` tikai display slānī. |

**Smagums:** P1 = redzama nekonsistence vai noteikumu pārkāpums lietotājam/admin; P2 = formatējuma dublikāti / TZ / naudas forma; P3 = iekšēji / EN / PDF-adjacent / komentāri.

## Nākamie soļi (ārpus šī PR)

1. Izvilkt `lib/display-format.ts` (vai paplašināt `format-money.ts`): `formatLvEurCents`, `formatLvKm`, `formatRigaDate`, `formatRigaDateTime`.
2. Aizstāt top 10 `toFixed`/kopējumus admin + B2B.
3. CI: `display-formatting-audit.test.ts` + lint, kas lieg `toFixed(2)` tieši JSX e-pasta body (opcionāli).
4. PDF - atsevišķs darbs; tikai salīdzināt ar šo kanonu.

## Testi

`lib/display-formatting-audit.test.ts` - kopīgo formatētāju bāzes testi + `it.todo` zināmajam parādam (`FORMAT_KNOWN_DEBT_COUNT`).