# Konstantes: dublētas un maģiskās vērtības

Statuss: **2. solis (PR #1753)** - laboti tikai «Droši» atradumi un identisku centu/importu konsolidācija koda ceļos (`lib/product-prices.ts`, `lib/money-eur.ts`, `lib/time-units.ts`). Vērtības, `messages/**` literāļi, rate limit 40/20, Apify noklusējumu maiņa un SLA FAQ paliek «Lēmums» (`lib/constants-audit.test.ts`: `CONSTANTS_KNOWN_DEBT_COUNT = 20`).

**1. solis** (audits vienīgi): zemākējās tabulas sākotnējais stāvoklis.

Leģenda:

- **Risks**: kas var nošķērsties, ja maina vienu vietu.
- **Ieteikums**: tehnisks virziens nākamajam solim.
- **Droši**: var konsolidēt bez biznesa lēmuma.
- **Lēmums**: cenas, SLA, griesti vai kopējās limits - tikai pēc Nila / Claude apstiprinājuma.

Kanons nākamajam refaktoram (mērķis, ne šīs PR darbs): `lib/constants/` vai esošie `lib/*-types.ts` eksporti + `messages/**` caur formatētājiem, ne jauni cietie EUR literāļi UI.

---

## CONST-001 PROVIN AUDITS 99,99 € (9999 centi)

| Lauks | Vērtība |
| --- | --- |
| Vērtība | `9999` centi |
| Vietas | `lib/order-upsell.ts:39` (`AUDIT_PRICE_CENTS`); `app/api/checkout/route.ts:46` (`AUDIT_UNIT_AMOUNT_CENTS`); `lib/test-pricing-5-inline-checkout.ts:35`; `lib/client-link.ts:14` (`CLIENT_LINK_DEFAULT_AMOUNT_CENTS`); `lib/b2b-partner-copy.ts` (nav tieši, sk. CONST-004); `messages/lv/legal.json`, `messages/*/faq.json`, `messages/*/misc.json`, `messages/*/vinCheck.json`; `lib/messages/registry-data.ts` (paraugi) |
| Risks | Stripe `/api/checkout` un sākumlapas `test-pricing` var atšķirties, ja maina tikai vienu failu; juridiskie teksti un Meta CAPI (`99.99`) dzīvo atsevišķi. |
| Ieteikums | Viena eksporta `AUDIT_PRICE_CENTS`; checkout un tp5 importē; juridiskie teksti ģenerēti no centiem + i18n formāta. |
| **Lēmums** | Jā (kods 2. solī: `product-prices` + tp5/checkout/client-link; `messages/**` vēl `it.todo`) |

## CONST-002 PROVIN MINI 39,99 € (3999)

| Lauks | Vērtība |
| --- | --- |
| Vērtība | `3999` |
| Vietas | `lib/order-upsell.ts:41`; `lib/test-pricing-5-inline-checkout.ts:29`; `lib/admin-customer-identity.ts:105`; `lib/dealer-product-scope.ts:59,77`; `lib/audit-report-pdf-filename.ts:125` (`MINI_AMOUNT_CENTS`); `messages/*/legal.json` |
| Risks | `MINI_CATALOG_CENTS` un `MINI_AMOUNT_CENTS` ir divi nosaukumi vienai summai; produkta noteikšana pēc summas (`>= 3999`) sakrīt ar MINI, bet nav saistīta ar eksportu. |
| Ieteikums | Viens `MINI_CATALOG_CENTS`; PDF filename importē; `3999` literāli izņemt no `dealer-product-scope`. |
| **Lēmums** | Jā (kods 2. solī: `MINI_CATALOG_CENTS`; `messages/**` vēl `it.todo`) |

## CONST-003 Dīlera dati katalogs 24,99 € (2499)

| Lauks | Vērtība |
| --- | --- |
| Vērtība | `2499` |
| Vietas | `lib/order-upsell.ts:40`; `lib/test-pricing-5-inline-checkout.ts:41`; `lib/promo/black-friday.ts:45,108` (`regularCents`); `lib/b2b-wallet.ts:30` (`dealer_pro.defaultCents`); `lib/admin-customer-identity.ts:121`; `messages/lv/hero.json`, `messages/lv/order.json`, `messages/lv/pricing.json` ("no 24,99 €"); `messages/*/legal.json` |
| Risks | Hero/order CTA "no 24,99 €" nav saistīts ar Stripe; akciju `regularCents` dublē katalogu. |
| Ieteikums | `DEALER_CATALOG_CENTS` + `formatEurFromCents` publiskajiem CTA caur i18n parametru. |
| **Lēmums** | Jā (kods 2. solī: tp5 + `black-friday` regularCents; hero CTA vēl `it.todo`) |

## CONST-004 PROVIN BUSINESS 69,99 € (6999)

| Lauks | Vērtība |
| --- | --- |
| Vērtība | `6999` |
| Vietas | `lib/b2b-wallet.ts:28`; `lib/b2b-partner-copy.ts:379-386`; `lib/business-link.ts:31`; `lib/order-upsell.ts:43` (`B2B_AUDIT_TARGET_CENTS` - **cits** produkts, tā pati summa); `lib/admin-customer-identity.ts:120` |
| Risks | `B2B_AUDIT_TARGET_CENTS` un `business.defaultCents` ir vienādi skaitļi dažādos kontekstos; partneru **teksts** "69,99 €" (`B2B_PARTNER_PRICE`) dzīvo atsevišķi no centiem. |
| Ieteikums | Business cena tikai no `B2B_WALLET_PRODUCTS.business`; partner copy ģenerē virkni no centiem; B2B audit mērķi nosaukt skaidri (vai tiešām = business cena). |
| **Lēmums** | Jā (kods 2. solī: wallet + partner copy no `product-prices`; 10-pak. 1799 vēl `it.todo`) |

## CONST-005 B2B dīlera pakotnes un minimālās cenas

| Lauks | Vērtība |
| --- | --- |
| Vērtība | `1999` (default), `1199`/`1499` (min), `1799` (10 pak.) |
| Vietas | `lib/b2b-wallet.ts:29-30`; `lib/b2b-partner-copy.ts:385,400-402`; `lib/test-pricing-5-inline-checkout.ts:47` (`koreaUsa` atsevišķi) |
| Risks | B2B "dealer" virkne `19,99 €` neatbilst B2C katalogam `24,99 €`; partneru 10-pak. `1799` nav centralizēts ārpus `B2B_DEALER_PACKS`. |
| Ieteikums | Dokumentēt produktu kartējumu (B2B dealer_raw vs B2C dealer); vienots eksports pakotnēm. |
| **Lēmums** | Jā |

## CONST-006 Akcijas cenas (BF un dealer1999)

| Lauks | Vērtība |
| --- | --- |
| Vērtība | `1749`, `1999` promo; metadata `dealer1999`, `bf2026` |
| Vietas | `lib/promo/black-friday.ts:45-46,107-109`; `lib/order-upsell.ts:120`; `app/api/checkout/test-pricing/route.ts` (caur promo checkout) |
| Risks | Promo centi dublēti ar `BLACK_FRIDAY_PRICES` un `DEALER_1999_PRICES`; beigu datumi cieti kodā. |
| Ieteikums | Kampāniju reģistrs jau eksistē - pārbaudīt, ka Stripe vienmēr lasa no viena `resolvePromoPrice` ceļa. |
| **Lēmums** | Jā |

## CONST-007 Black Friday piemaksa līdz AUDITS 79,99 € (7999)

| Lauks | Vērtība |
| --- | --- |
| Vērtība | `7999` (piepirkums, ne kataloga audits) |
| Vietas | `lib/order-upsell.ts:50`; `lib/admin-customer-identity.ts:124` (`>= 7999` = AUDITS etiķete) |
| Risks | `7999` nozīmē gan **vecāko audit cenu**, gan **BF piepirkuma** summu; etiķete "PROVIN AUDITS" pasūtījumiem ar 79,99 € maksājumu var būt pareiza, bet ar 7999 par vienu maksājumu (bez konteksta) sajauc vēsturi. |
| Ieteikums | Atsevišķi nosaukti eksporti: `LEGACY_AUDIT_AMOUNT_CENTS` vs `BF_DEALER_TO_AUDIT_CHARGE_CENTS`. |
| **Lēmums** | Jā |

## CONST-008 Koreja/ASV produkts 19,99 € (1999)

| Lauks | Vērtība |
| --- | --- |
| Vērtība | `1999` |
| Vietas | `lib/test-pricing-5-inline-checkout.ts:47` |
| Risks | Nav `order-upsell` eksporta; tikai tp5 checkout. |
| Ieteikums | Pievienot `KOREA_USA_CATALOG_CENTS` blakus pārējām cenām vai dokumentēt kā atsevišķu produktu moduli. |
| **Lēmums** | Jā; **2. solis: labots** (`KOREA_USA_CATALOG_CENTS` + tp5 import) |

## CONST-009 Dīlera summas josla (11-30 €) un admin noteikšana

| Lauks | Vērtība |
| --- | --- |
| Vērtība | `1100`-`3000` centi; admin max `3000` |
| Vietas | `lib/dealer-data-job-types.ts:169-170`; `lib/admin-customer-identity.ts:83-93`; `lib/dealer-product-scope.ts` (importē MIN/MAX) |
| Risks | Trīs moduļi - gandrīz saskaņoti, bet `DEALER_ORDER_AMOUNT_MAX_CENTS` nav importēts no `DEALER_DATA_MAX_AMOUNT_CENTS`. |
| Ieteikums | `DEALER_ORDER_AMOUNT_MAX_CENTS = DEALER_DATA_MAX_AMOUNT_CENTS`. |
| **Droši** | **2. solis: labots** (`lib/dealer-amount-limits.ts`; admin importē bez `dealer-data-job-types` — VIN kameras grafam) |

## CONST-010 Telegram grupa 9,99 € (999 ±900-1000)

| Lauks | Vērtība |
| --- | --- |
| Vērtība | `999` centi, josla `900`-`1000` |
| Vietas | `lib/admin-customer-identity.ts:12-14,77-79` |
| Risks | Izolēts; ja cena mainās, jāmaina 3 literāļi vienā failā. |
| Ieteikums | Viens objekts `TELEGRAM_GROUP_PAYMENT_CENTS`. |
| **Lēmums** | Jā (ja produkts vēl aktuāls) |

## CONST-011 EUR formatēšana un parsēšana

| Lauks | Vērtība |
| --- | --- |
| Vērtība | `formatEurFromCents` / `parseEurToCents` / B2B `parseEuroTextToCents` |
| Vietas | `lib/order-upsell.ts:97-101`; `lib/client-link.ts:114+`; `lib/b2b-wallet.ts:198+`; `lib/b2b-partner-account.ts:128+` |
| Risks | Trīs parsētāji ar līdzīgu uzvedību; admin placeholder "79,99" (`AdminOrdersTable.tsx`) nav saistīts ar lib. |
| Ieteikums | Viens `lib/money-eur.ts` (format + parse); admin placeholder no tā paša. |
| **Droši** | **2. solis: labots** (`lib/money-eur.ts`; wallet/partner/client-link parsēšana) |

## CONST-012 LV PVN 21 % (0,21)

| Lauks | Vērtība |
| --- | --- |
| Vērtība | `0.21` |
| Vietas | `lib/iriss-listings-cost.ts:27` (`LV_VAT_RATE`); `lib/b2b-demo-order-pricing.ts:5` (lokāls `LV_VAT_RATE`); UI literāļi `LISTING_VAT_LABEL`, `IrissListDrawer` |
| Risks | Divi faili - ja likme mainās likumā, viegli aizmirst demo moduli. |
| Ieteikums | `LV_VAT_RATE` tikai `iriss-listings-cost.ts`; demo importē. |
| **Lēmums** | Jā likmes maiņa; **2. solis: labots** imports (`b2b-demo-order-pricing` -> `iriss-listings-cost`) |

## CONST-013 Apify un marketplace USD griesti

| Lauks | Vērtība |
| --- | --- |
| Vērtība | Kods: mēnesis `20`, ielāde `0.5` (`MARKETPLACE_DEFAULT_*`); `.env.example`: `MARKETPLACE_MONTHLY_USD_CAP=4.5`, `MARKETPLACE_PER_RUN_USD_CAP=0.5`; UI: `IrissMarketplaceLoadPanel.tsx:239` fallback `4.5`; testi/admin: `0.25` un `4.5` (`lib/admin-costs.test.ts:101`) |
| Vietas | `lib/marketplace/cost-caps.ts:10-11`; `.env.example:427-428`; `lib/admin-costs-load.ts:47-55`; `components/admin/IrissMarketplaceLoadPanel.tsx:239`; `scripts/admin-costs-fixture.html` |
| Risks | **Trīs avoti** noklusējumam (kods 20/0.5, env 4.5/0.5, UI cieti 4.5); dokumentācija un operatora uztvere atsaucas uz 0,25/4,50 $, bet repo noklusējuma kods run caps ir 0,50 $. |
| Ieteikums | Nav cietā `4.5` UI; vienmēr `marketplaceMonthlyUsdCap()` / env; `.env.example` un `cost-caps` defaults saskaņot. |
| **Lēmums** | Jā; **2. solis**: komentārs `cost-caps.ts` (vērtības nemainītas) |

## CONST-014 Apify actor izmaksu heuristika

| Lauks | Vērtība |
| --- | --- |
| Vērtība | start `0.005`; mobile.de `0.00059`/rezultāts; AutoScout `0.00049` |
| Vietas | `lib/marketplace/cost-caps.ts:20-22`; `lib/marketplace/apify-client.ts` |
| Risks | Zemas - centralizētas; atkarīgas no Apify konta cenu plāna. |
| Ieteikums | Dokumentēt avotu (Apify dashboard); env override ja vajag. |
| **Droši** | Uzturēšana |

## CONST-015 Google Maps kvota 10 000 / mēn.

| Lauks | Vērtība |
| --- | --- |
| Vērtība | `10_000` vienības |
| Vietas | `lib/admin-costs.ts:248-262` (`defaultLimitUnits` dynamic + geocoding); `lib/admin-costs.test.ts:92-93` |
| Risks | Google Cloud kvota nav kodā automātiski lasāma - snapshots/agent manuāli. |
| Ieteikums | Konstanti nosaukt `GOOGLE_MAPS_FREE_MONTHLY_UNITS`; sync ar billing API vēlāk. |
| **Droši** | **2. solis: labots** (`GOOGLE_MAPS_FREE_MONTHLY_UNITS` admin-costs) |

## CONST-016 IRISS pavadzīme 48 h (CSDD max)

| Lauks | Vērtība |
| --- | --- |
| Vērtība | `48` stundas |
| Vietas | `lib/iriss-waybill-create.ts:30-31`; `components/admin/IrissWaybillMobileForm.tsx`; `scripts/iriss-ttr/*`; `relay/provin-autodna/server.mjs:35` (PDF TTL komentārs) |
| Risks | Dažās vietās `48 * 3_600_000` / `48 * 60 * 60 * 1000` atkārtots, ne vienmēr importē `WAYBILL_VALID_MAX_HOURS`. |
| Ieteikums | Visur importēt no `iriss-waybill-create`; relay dokumentācija atsaucas uz lib. |
| **Droši** | **2. solis: labots** (`WAYBILL_VALID_MAX_MS`, importi lib/; relay/scripts paliek atsevišķi) |

## CONST-017 Sagatavošanas SLA 48 h / dīlera 24 h

| Lauks | Vērtība |
| --- | --- |
| Vērtība | `48` h audits/mini/business; `24` h dealer |
| Vietas | `lib/admin-audit-deadline.ts:15-17`; `messages/lv/faq.json` ("Izpilde: 24h" dīlerim) |
| Risks | FAQ teksts nav saistīts ar `orderPreparationWindowMs`; valodu paritāte 4 valodās. |
| Ieteikums | SLA eksporti jau ir - publiskie teksti no viena avota vai i18n ar skaidru atsauci. |
| **Lēmums** | Jā (SLA maiņa) |

## CONST-018 Klienta saites derīgums 48 h

| Lauks | Vērtība |
| --- | --- |
| Vērtība | noklusējums `48` h; atļauts `1,6,12,24,48,72,168` |
| Vietas | `lib/client-link.ts:15-16`; `lib/business-link.ts:32`; testi `48 * 60 * 60 * 1000` |
| Risks | Business saite kopē default no client-link - labs; admin UI jāpārliecās, ka serveris validē to pašu masīvu. |
| Ieteikums | **Droši** - jau centralizēts. |
| **Droši** | Jā (jau centralizēts; `MS_PER_HOUR` `expiresAtFromCreated`) |

## CONST-019 Klienta atskaites saite 30 dienas

| Lauks | Vērtība |
| --- | --- |
| Vērtība | `30` dienas (env `CLIENT_REPORT_LINK_TTL_DAYS`, 1-365) |
| Vietas | `lib/client-report-link.ts`; `lib/client-report-link-store.ts:152` |
| Risks | Atšķiras no `/s/` 48 h - apzināti dažādi produkti. |
| Ieteikums | Dokumentēt tabulā "produkts -> TTL". |
| **Lēmums** | Jā (ja vilkt uz vienotu politiku) |

## CONST-020 Piepirkuma saites TTL 30 dienas

| Lauks | Vērtība |
| --- | --- |
| Vērtība | `30 * 24 * 60 * 60 * 1000` ms |
| Vietas | `lib/order-upsell.ts:37` (`UPSELL_LINK_TTL_MS`) |
| Risks | Nav dublējuma; atšķiras no client-link 48 h. |
| Ieteikums | Palikt; iespējams `lib/constants/time.ts` kopā ar citiem TTL. |
| **Droši** | **2. solis: labots** (`UPSELL_LINK_TTL_MS` = `30 * MS_PER_DAY`) |

## CONST-021 Checkout rate limit

| Lauks | Vērtība |
| --- | --- |
| Vērtība | `40` pieprasījumi / `10 * 60 * 1000` ms |
| Vietas | `app/api/checkout/route.ts:39-40`; `app/api/operator-order/route.ts:21` (`20` pieprasījumi, **tāds pats** logs) |
| Risks | Divi dažādi griesti bez kopīga eksporta; logs 10 min dublēts. |
| Ieteikums | `lib/rate-limit-checkout.ts` ar `PUBLIC_CHECKOUT_*` un `OPERATOR_CHECKOUT_*`. |
| **Lēmums** | Jā (drošība) |

## CONST-022 Admin pasūtījumu lapošana

| Lauks | Vērtība |
| --- | --- |
| Vērtība | desktop `50`, mobile `5`, max fetch `5000` |
| Vietas | `lib/admin-orders-page-query.ts:8-12` |
| Risks | Zemas, ja maina tikai šeit. |
| Ieteikums | **Droši** - jau eksportēts. |
| **Droši** | Jā |

## CONST-023 Admin RAW un PDF augšupielādes limiti

| Lauks | Vērtība |
| --- | --- |
| Vērtība | RAW `2_000_000`; mileage paste `100_000`; listing `200_000`; PDF import `500_000`; blob upload `3 * 1024 * 1024`; foto `320 * 1024` |
| Vietas | `lib/admin-raw-field-limits.ts`; `lib/admin-source-pdf-blob-constants.ts`; `lib/admin-source-block-photo-store.ts`; `lib/pdf-api-limits.ts` (`48 * 1024 * 1024` PDF kopā) |
| Risks | `CSDD_RAW_UNPROCESSED_MAX_LEN` = alias uz ADMIN - labi; `clipComment` `50_000` `admin-source-blocks.ts` nav saistīts ar RAW limitiem. |
| Ieteikums | Viens `admin-limits.ts` re-eksportam. |
| **Droši** | Daļēji |

## CONST-024 Dīlera job retry un taimauti

| Lauks | Vērtība |
| --- | --- |
| Vērtība | pending retry `3 min` x `6`; failed `30 min`; upstream `10/30/120 min`; run budget `250_000` ms |
| Vietas | `lib/dealer-data-job.ts:375-378,437`; `lib/dealer-data-job-types.ts:620-621` |
| Risks | Centralizēti dealer modulī - labs paraugs. |
| Ieteikums | Neatķeksēt citos moduļos (vin-scan `50_000` / `150_000` ir cita domēna). |
| **Droši** | Dokumentācija |

## CONST-025 VIN SCAN / sagatavošanas budžeti ms

| Lauks | Vērtība |
| --- | --- |
| Vērtība | piem. `50_000`, `150_000`, `250_000` ms vairākos moduļos |
| Vietas | `lib/vin-scan/source-timeouts.ts`; `lib/admin-bg-jobs-server.ts:27`; `lib/marketplace/auto-load.ts:58`; `lib/dealer-data-job.ts:437` |
| Risks | Vienāds skaitlis dažādās nozīmēs (API timeout vs job budget) - viegli sajaukt ms ar sekundēm. |
| Ieteikums | Prefiksi `*_TIMEOUT_MS` vs `*_BUDGET_MS`; kopīgs `lib/time-budgets.ts` tikai ja nozīme identiska. |
| **Droši** | Pārsaukumi |

## CONST-026 Izmaksu brīdinājums 80 % / 100 %

| Lauks | Vērtība |
| --- | --- |
| Vērtība | `0.8` / `CostAlertLevel 80 \| 100` |
| Vietas | `lib/marketplace/cost-caps.ts:170-172`; `lib/admin-costs.ts:40`; `lib/iriss-limits-view.ts:24-27` (95/80%) |
| Risks | IRISS limits UI lieto `95` / `80`, admin costs lieto `80` / `100` - **atšķiras slieksņi**. |
| Ieteikums | Vienot kritērijus vai dokumentēt, kāpēc atšķiras. |
| **Lēmums** | Jā |

## CONST-027 Meta Pixel EUR vērtības

| Lauks | Vērtība |
| --- | --- |
| Vērtība | `39.99`, `99.99` (float EUR, ne centi) |
| Vietas | `lib/meta-capi.test.ts`; runtime `resolveInitiateCheckoutValueEur` |
| Risks | Cenas jāņem no tiem pašiem centiem coerced uz float; promo laikos var neatspoguļot faktisko Stripe summu. |
| Ieteikums | Viena funkcija `centsToMetaEur(cents)` blakus checkout cenām. |
| **Lēmums** | Jā |

## CONST-028 E-pasta veidņu paraugi ar cenu literāļiem

| Lauks | Vērtība |
| --- | --- |
| Vērtība | `"99,99 €"` sample |
| Vietas | `lib/messages/registry-data.ts`; `lib/messages/auction-archive-send-template-defs.ts` |
| Risks | Tikai paraugi admin UI; ja operators kopē, var novecot. |
| Ieteikums | Paraugi no `AUDIT_PRICE_CENTS` runtime vai skaidrs "paraugs, ne produkcija". |
| **Droši** | **2. solis: labots** (`registry-data`, `auction-archive-send-template-defs` no `AUDIT_PRICE_CENTS`) |

## CONST-029 `roundUpsellChargeTo99` biznesa noteikums

| Lauks | Vērtība |
| --- | --- |
| Vērtība | matemātikas noteikums `.99` noapaļojumam |
| Vietas | `lib/order-upsell.ts:58-61` |
| Risks | Nav dublējuma; kritiski piepirkumiem. |
| Ieteikums | Palikt; tests jau ir `order-upsell.test.ts`. |
| **Lēmums** | Jā (mārketings) |

## CONST-030 Mini piepirkums dīlera addon 19,99 €

| Lauks | Vērtība |
| --- | --- |
| Vērtība | `1999` (`MINI_DEALER_ADDON_CENTS`) |
| Vietas | `lib/order-upsell.ts:45`; `lib/messages/template-vars.ts` |
| Risks | Sakrīt ar B2B dealer cenu un akciju - **dažādas nozīmes, viena summa**. |
| Ieteikums | Komentārs / atsevišķi nosaukumi eksportos. |
| **Lēmums** | Jā |

---

## Kopsavilkums

| Kategorija | Galvenais risks |
| --- | --- |
| B2C/B2B cenas | Centi dublēti 4+ moduļos + `messages/**` literāļi |
| Akcijas | Promo faili + upsell īpašie 7999 |
| Apify/Google | Env vs kods vs UI fallback |
| Laiki 48h/24h | Daudz `48 * ...` bez importa |
| PVN 21 % | Divi `LV_VAT_RATE` |
| Limiti | RAW/PDF labi failā; rate limit dublēts |

Nākamais solis: atlikušie 20 `it.todo` (`CONSTANTS_KNOWN_DEBT_COUNT`) - galvenokārt `messages/**`, Apify/env saskaņošana, rate limit, Meta CAPI, SLA FAQ.