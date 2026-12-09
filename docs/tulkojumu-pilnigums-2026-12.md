# Tulkojumu pilnīguma pārbaude (bez AI) - 2026-12

Datums: 2026-12-03
Modelis: Gemini 4 Neon
Apjoms: statiska koda un vārdnīcu pārbaude bez maksas API un bez AI tulkošanas izsaukumiem (kods netika mainīts).

## Kopsavilkums pa valodām

| Avots / slānis | Kopā vienību (LV) | Trūkst EN | Trūkst RU | Trūkst DE | LV noplūdes EN | LV noplūdes RU | LV noplūdes DE |
|---|---:|---:|---:|---:|---:|---:|---:|
| Publiskās vietnes `messages/{lv,en,ru,de}/*.json` (22 faili) | 1092 atslēgas | 0 | 0 | 0 | 0 | 1 | 1 |
| `lib/client-report-i18n.ts` (`STATIC_TRANSLATIONS` + `CLIENT_REPORT_DE` + apakšvārdnīcas) | 382 atslēgas (357 stat. + 12 dīl. + 13 īpaš.) | 0 | 0 | 0 | 0 | 0 | 0 |
| Citi `lib/*-i18n.ts` moduļi (10 vārdnīcu faili) | 639 ieraksti | 0 | 0 | 0 | 0 | 0 | 0 |
| Klienta PDF HTML ģeneratori (LV virknes ārpus statiskā un dinamiskā tulkotāja) | 12 neaptvertas virknes | 12 | 12 | 12 | 12 | 12 | 12 |
| Ziņu šabloni `lib/messages/registry-data.ts` pret `localized-templates.ts` (PRO klientu kanāli: `email`, `whatsapp`, `block`) | 53 PRO šabloni (30 tulkoti) | 23 | 23 | 23 | 23 | 23 | 23 |
| Publiskās un B2B komponentes / metadati (`app/[locale]`, `components/`) | 5 daudzvalodu faili | 5 vietas | 5 vietas | 5 vietas | 5 vietas | 5 vietas | 5 vietas |
| Klientu e-pastu HTML un teksta ģeneratori (`lib/email/*`) | 5 nepilnīgi bloki/funkcijas | 5 | 5 | 5 | 5 | 5 | 5 |
| Partnera pasūtījuma saites plūsma (`/b/*`, `components/business-link/*`) - tikai LV | 3 faili (68 virknes) | 68 | 68 | 68 | 68 | 68 | 68 |

Piezīme par tikai-LV moduļiem (nav iekļauti augstāk esošajos kopsummas skaitļos, jo šobrīd paredzēti tikai LV darbībai):
- `lib/messages/registry-data.ts` IRISS kanāla šabloni: **39** `iriss.*` šabloni (0 EN / 0 RU / 0 DE).
- `app/b2b-demo/**` un `components/b2b-demo/**`: iekšējā dīlera demo vide (tikai LV).
- `components/iriss-*` un `components/shared/SharedOrderCriteriaForm.tsx`: IRISS publiskie piedāvājumi un kritēriju forma (tikai LV).

**Kopā pārbaudītie trūkumi un noplūdes (bez tikai-LV IRISS/demo moduļiem):**
- **EN:** 113 vienības (0 trūkstošas JSON atslēgas + 0 iekšējās `client-report-i18n.ts` atslēgas + 12 neaptvertas PDF virknes + 23 netulkoti PRO ziņu šabloni + 5 publisko/B2B failu LV noplūdes + 5 e-pasta HTML/teksta bloki + 68 virknes `/b/*` partneru saites plūsmā).
- **RU:** 114 vienības (tās pašas 113 + 1 LV noplūde `messages/ru/order.json`).
- **DE:** 114 vienības (tās pašas 113 + 1 LV noplūde `messages/de/iriss.json`).

---

## 1. `messages/{lv,en,ru,de}/*.json` (publiskā vietne)

Pārbaudīti visi 22 JSON faili katrā no 4 valodām (1092 plakanas atslēgas katrā lokalē).

- **Trūkstoši faili:** 0 (EN: 0, RU: 0, DE: 0).
- **Trūkstošas vai liekas atslēgas:** 0 (EN: 0, RU: 0, DE: 0).
- **Vietturu (`{param}`) paritāte:** derīga visās valodās (4 atslēgas `messages/ru/partner.json` - `Partner.bulkChipInvalid`, `Partner.bulkOrderCta`, `Partner.bulkWalletOrderCta`, `Partner.packQtyN` - lieto korektu ICU daudzskaitļa sintaksi `{count, plural, ...}`).

### Konstatētās latviešu valodas noplūdes `messages/` failos

| Valoda | Fails | Atslēga | Pašreizējā vērtība | Problēma |
|---|---|---|---|---|
| DE | `messages/de/iriss.json` | `Iriss.videoTitle` | `"BEZ TABU - KĀ PAREIZI JĀPĒRK LIETOTS AUTO?"` | Pilnībā palikusi latviešu valodā (salīdzinājumam: EN ir `"NO TABOOS - HOW TO BUY A USED CAR THE RIGHT WAY"`, RU ir `"БЕЗ ТАБУ - КАК ПРАВИЛЬНО ПОКУПАТЬ ПОДЕРЖАННЫЙ АВТОМОБИЛЬ?"`). |
| RU | `messages/ru/order.json` | `Order.operatorNote` | `"Без Stripe. Заказ появится в админке с пометкой «Manuāls»."` | Latviešu vārds `«Manuāls»` krievu teikumā (salīdzinājumam: EN ir `"Manual"`, DE ir `„Manuell“` ). |

### Piezīmes (apzināti gadījumi, nav kļūdas)
- `messages/ru/hero.json` -> `Hero.h1Sludinajuma` ir tukšs (`""`), jo krievu H1 vārdu kārtībā vārds `ОБЪЯВЛЕНИЯ` ir pārcelts uz `Hero.h1Line2` (`АУДИТ VIN И ОБЪЯВЛЕНИЯ`).
- `messages/{en,ru,de}/partner.json` -> demo parauga lauki `Partner.demoCompany` (`"SIA Demo Auto"`), `Partner.demoAddress` (`"Brivibas iela 1, Riga"`), `Partner.demoContact` (`"Janis Berzins"`) ir apzināti Latvijas parauga rekvizīti bez diakritikas.

---

## 2. `lib/client-report-i18n.ts` un pārējās `lib/` i18n vārdnīcas

### 2.1. Iekšējā paritāte vārdnīcu failos

| Fails | Struktūra | Kopā | Trūkst EN | Trūkst RU | Trūkst DE | LV noplūdes |
|---|---|---:|---:|---:|---:|---:|
| `lib/client-report-i18n.ts` | `STATIC_TRANSLATIONS` + `CLIENT_REPORT_DE` | 357 | 0 | 0 | 0 | 0 |
| `lib/client-report-i18n.ts` | `DEALER_HIGHLIGHT_DETAIL` | 12 | 0 | 0 | 0 | 0 |
| `lib/client-report-i18n.ts` | `OWNER_MILEAGE_TEXT` | 13 | 0 | 0 | 0 | 0 |
| `lib/client-report-dynamic-i18n.ts` | `RULES` (dinamiskās frāzes ar skaitļiem/valstīm) | 12 | 0 | 0 | 0 | 0 |
| `lib/client-report-lv-terms-i18n.ts` | LV terminu vārdnīca PDF gājienam | 236 | 0 | 0 | 0 | 0 |
| `lib/csdd-ta-defects-i18n.ts` | CSDD TA standarta defektu teikumi | 47 (+ sānu kombinācijas) | 0 | 0 | 0 | 0 |
| `lib/auction-lot-cards-i18n.ts` | Izsoļu kartīšu etiķetes un vienības | 179 | 0 | 0 | 0 | 0 |
| `lib/auction-terms-i18n.ts` | Izsoļu terminu tulkojumi | 61 | 0 | 0 | 0 | 0 |
| `lib/dealer-vehicle-value-i18n.ts` | Dīlera auto datu vērtības | 91 | 0 | 0 | 0 | 0 |
| `lib/client-link-i18n.ts` | Klienta pasūtījuma saites lapa | 2 kopas | 0 | 0 | 0 | 0 |
| `lib/order-upsell-i18n.ts` | Papildinājuma (upsell) lapa | 1 kopa | 0 | 0 | 0 | 0 |
| `lib/email/auction-archive-email-i18n.ts` | Izsoļu arhīva e-pasta teksti | 1 kopa | 0 | 0 | 0 | 0 |
| `lib/review-ask.ts` | Atsauksmes lūguma e-pasti | 2 kopas | 0 | 0 | 0 | 0 |
| `lib/dealer-data-source-note.ts` | Dīlera avota piezīme | 5 ieraksti | 0 | 0 | 0 | 0 |

### 2.2. Latviešu virknes PDF/atskaišu HTML ģeneratoros, kas TRŪKST `lib/client-report-i18n.ts` / `lib/client-report-dynamic-i18n.ts` un noplūst EN/RU/DE PDF

Pārbaudīts, palaižot reālo bez-AI tulkošanas ķēdi `applyClientReportSweepTranslations(html, lang)` (`lib/client-report-dynamic-i18n.ts`) pret visām latviešu virknēm PDF HTML veidotājos. Sekojošās **12 virknes** paliek latviski visās 3 svešvalodās (EN, RU, DE):

| Nr. | Fails un rinda | Latviešu virkne / šablons | Trūkst kur |
|---|---|---|---|
| 1 | `lib/client-report-html.ts:1542` | `"datums nav zināms*"` | `STATIC_TRANSLATIONS` + `CLIENT_REPORT_DE` (`lib/client-report-i18n.ts`) |
| 2 | `lib/client-report-html.ts:1542` | `` `aptuveni ${u.approxMonth}*` `` | `RULES` (`lib/client-report-dynamic-i18n.ts`) |
| 3 | `lib/client-report-html.ts:2886-2889` | `` `Laikā no ${from} līdz ${to} apdrošināts ${days} dienas.` `` (LTAB izziņas periods) | `RULES` (`lib/client-report-dynamic-i18n.ts`) |
| 4 | `lib/client-report-html.ts:5394` | `"- daļa lauku ir parauga rakstura."` (tulkojas tikai `Demonstrācijas dati`) | `STATIC_TRANSLATIONS` + `CLIENT_REPORT_DE` (`lib/client-report-i18n.ts`) |
| 5 | `lib/unified-mileage-chart.ts:251` | `` `${n} rādījums` / `${n} rādījumi` `` (nobraukuma grafika punktu skaitītājs) | `RULES` (`lib/client-report-dynamic-i18n.ts`) |
| 6 | `lib/unified-mileage-chart.ts:393` | `aria-label="Nobraukuma līkne pēc gada"` (SVG atribūts netiek sweepots) | `buildUnifiedMileageChartWrapHtml` (pieņemt `lang`) |
| 7 | `lib/cc-vin-pdf-html.ts:71` | `"Veiktie darbi un detaļas (oriģināls)"` (tabulas galvene `servicesTable`, lai gan funkcija pieņem `lang`) | `STATIC_TRANSLATIONS` + `CLIENT_REPORT_DE` vai `servicesTable(b, lang)` |
| 8 | `lib/cc-vin-pdf-html.ts:229` | `"Bojājums"` (tabulas galvene) | `STATIC_TRANSLATIONS` + `CLIENT_REPORT_DE` |
| 9 | `lib/cc-vin-pdf-html.ts:235` | `"Atzīme"` (tabulas galvene) | `STATIC_TRANSLATIONS` + `CLIENT_REPORT_DE` |
| 10 | `lib/cc-vin-pdf-html.ts:241` | `"Reģistrs"` (tabulas galvene) | `STATIC_TRANSLATIONS` + `CLIENT_REPORT_DE` |
| 11 | `lib/cc-vin-pdf-html.ts:252` | `"Reģions"` un `"Piezīme"` (tabulas galvenes `titles` blokā) | `STATIC_TRANSLATIONS` + `CLIENT_REPORT_DE` |
| 12 | `lib/auction-lot-cards-html.ts:268`, `lib/auction-history-pdf-html.ts:527`, `lib/client-report-dynamic-i18n.ts:212` | `"(oriģināls)"` (apzināti izlaists `revertMixedLanguageTextNodes` pārbaudē, tāpēc EN/RU/DE PDF redzams latviešu `(oriģināls)` nevis `(original)` / `(оригинал)` / `(Original)`) | `STATIC_TRANSLATIONS` + `CLIENT_REPORT_DE` + `auction-lot-cards-i18n.ts` |

---

## 3. Ziņu šabloni (`lib/messages/registry-data.ts` pret `lib/messages/localized-templates.ts`)

`MESSAGE_TEMPLATE_DEFS` satur **92** šablonus:
- **30** ir pilnībā tulkoti EN, RU un DE (`16/27` e-pasta + `14/21` WhatsApp šabloni).
- **23** PRO klientu šabloniem **trūkst EN, RU un DE** versiju `lib/messages/localized-templates.ts` (visi 23 krīt atpakaļ uz LV noklusējumu).
- **39** IRISS šabloniem (`iriss.*`) ir tikai LV versija (atsevišķs LV modulis).

### Trūkstošās PRO klientu šablonu atslēgas (EN, RU, DE)

#### E-pasta šabloni (11 trūkst EN / RU / DE)
- `email.payment_confirmation` (Maksājums saņemts + rēķins; piezīme: HTML veidne `paymentConfirmationHtml` daļēji lokalizēta, bet šablonu reģistra teksts ir tikai LV)
- `email.report_ready.audits` (PROVIN AUDITS atskaite gatava)
- `email.report_ready.mini` (PROVIN MINI atskaite gatava)
- `email.report_ready.dealer` (Dīlera servisa vēsture gatava)
- `email.dealer.ready_pdf` (Dīlera PDF pielikumā)
- `email.listing_peek` (Ātrais vērtējums - īss komentārs par sludinājumu)
- `email.dealer.no_data` (Dīlera dati nav, ar atmaksu)
- `email.dealer.cancelled` (Pasūtījums atcelts)
- `email.partner_verify.signup` (B2B partnera e-pasta apstiprināšana; piezīme: `PARTNER_VERIFY_COPY` iekš `html-templates.ts` ir tulkots, bet reģistra šablons ir tikai LV)
- `email.partner_verify.change` (B2B partnera jaunā e-pasta apstiprināšana)
- `email.partner_password_reset` (B2B paroles atjaunošana)

#### WhatsApp šabloni (7 trūkst EN / RU / DE)
- `wa.report_ready.audits`
- `wa.report_ready.mini`
- `wa.report_ready.dealer`
- `wa.select_consultation`
- `wa.dealer.no_data_refunded`
- `wa.dealer.cancelled`
- `wa.listing_peek`

#### Kopīgie bloki (5 trūkst EN / RU / DE)
- `block.sign_off`
- `block.google_review`
- `block.audits_cta`
- `block.refund_bank_note`
- `block.email_footer_plain`

#### IRISS šabloni (39 - tikai LV, ārpus EN/RU/DE klientu plūsmas)
- `iriss.listing_offer` un 38 `iriss.pdf.*` šabloni (`iriss.pdf.offer.*`, `iriss.pdf.order.*`, `iriss.pdf.shared.*`).

---

## 4. Cieti iekodēts latviešu teksts komponentēs, metadatos un e-pastos (noplūdes EN/RU/DE izvadē)

### 4.1. Publiskā vietne un B2B komponentes (`app/[locale]/**`, `components/**`)

| Nr. | Fails un rinda | Iekodētā LV virkne | Ietekme uz EN/RU/DE |
|---|---|---|---|
| 1 | `components/b2b/B2bPartnerPricingCard.tsx:289,294` | `Maksāt - {B2B_PARTNER_PRICE[plan]}` un `Pasūtīt` | Komponente pieņem `locale` un pārējo tekstu tulko caur `uiCopy` / `getTp5MobileService`, taču abas CTA pogas paliek latviski EN/RU/DE skatos. |
| 2 | `app/[locale]/pasutit/page.tsx:28-29` | `description: "Pasūtījuma forma: VIN, sludinājuma saite, saziņas dati. Droša apmaksa ar Stripe."` | `generateMetadata` tulko `title` ar `getTranslations`, bet `<meta name="description">` paliek latviski `/en/pasutit`, `/ru/pasutit`, `/de/pasutit`. |
| 3 | `app/[locale]/blogs/[slug]/page.tsx:52` | `keywords: [...post.tags, "auto vēstures pārbaude", "VIN koda pārbaude", "PROVIN"]` | SEO atslēgvārdi rakstu lapās vienmēr pievieno latviešu frāzes arī EN/RU/DE lokalēs. |
| 4 | `components/LegalReveal.tsx:37` | `regLabel = "Reģ. nr."` | Noklusējuma parametrs latviski, ja izsaucējs nepadod tulkotu `regLabel`. |
| 5 | `app/[locale]/dev/b2b-topup-invoice/page.tsx:29-56` | `Darījumu vēsture`, `Darījums`, `Rēķins`, `Papildinājums` | Dev priekšskatījuma lapa zem `[locale]`, ignorē `locale` (zema prioritāte). |

### 4.2. Klientu e-pastu HTML un teksta ģeneratori (`lib/email/**`)

| Nr. | Fails un rinda | Funkcija / bloks | Iekodētie LV teksti un ietekme |
|---|---|---|---|
| 1 | `lib/email/html-templates.ts:1090-1160` | `dealerDataNoDataRefundEmailHtml` | Nepieņem `lang`; visi teksti cieti sasaistīti ar `.lv` (`STATUS_PRODUCT_EYEBROW.dealer.lv`, `STATUS_NO_DATA.lv`, `STATUS_CANCELLED.lv`, `DEALER_DATA_SOURCE_NOTE.lv`, `CLIENT_EMAIL_QUESTION_LINE.lv`, `"atmaksāts uz karti"`, `"dienas bankā"`, `"Labdien!"`, `"Pasūtīt PROVIN AUDITU"`). EN/RU/DE klienti saņem LV atmaksas e-pastu. |
| 2 | `lib/email/html-templates.ts:314-377` | `listingPeekCustomerCommentHtml` | Nepieņem `lang`; 100% LV (`"PROVIN.LV · Bezmaksas komentārs"`, `"Īss komentārs par sludinājumu"`, `"Sludinājums"`, `"Fotogrāfijas"`, `"Pasūtīt"`, `"Ja poga neatveras:"`, `"Pirms pirkuma pārbaudiet pilnu auto vēsturi ar PROVIN AUDITU."`, `"Ar cieņu,"`). |
| 3 | `lib/email/html-templates.ts:794-903` | `parseOfferFromParagraphs` + `offerBlockFromParsed` (iekš `dealerDataOperatorMessageEmailHtml`) | Lai gan `dealerDataOperatorMessageEmailHtml` pieņem `lang`, tajā iebūvētais AUDITS piemaksas bloks ir 100% LV (`OFFER_DEFAULT_LEAD`, `OFFER_BENEFITS`, `OFFER_BENEFITS_AUCTION_ARCHIVE`, `"Piedāvājums šim auto"`, `"Papildiniet līdz pilnam PROVIN AUDITAM"`, `"Pasūtīt pilno auditu"`, `"Saite derīga līdz ... · dati paliek tajā pašā pasūtījumā"`), un regulārās izteiksmes atpazīst tikai LV vārdus (`apmaksāt|pasūtīt`, `jau samaksāts|piemaksa|kopā`). |
| 4 | `lib/email/client-email-contact.ts:82` | `CLIENT_EMAIL_CONTACT_SITE_URL` | Cieti iekodēta saite `"https://www.provin.lv/lv"`, tāpēc arī EN/RU/DE klientu e-pastu kājenes saite ved uz latviešu versiju `/lv`. |
| 5 | `lib/email/mini-to-audits-approved-text.ts:6-29` | `MINI_TO_AUDITS_APPROVED_TEXT` | MINI -> AUDITS pārejas piedāvājuma šablons eksistē tikai latviešu valodā (nav EN/RU/DE versiju). |

### 4.3. Partnera sludinājuma pogas pasūtījuma plūsma (`/b/*`) - pilnībā bez lokalizācijas

Ja klients, kurš nelasa latviski, nospiež PROVIN Business pogu partnera auto sludinājumā, visa pasūtījuma plūsma ir cieti latviešu valodā (nav `next-intl` vai `lang` parametra):
- `components/business-link/BusinessPartnerLinkPage.tsx` - **37** LV virknes (L25-41, L91 u.c.: pakalpojumu apraksti, kļūdu ziņojumi, `(neobligāti)`).
- `components/business-link/BusinessLinkForm.tsx` - **29** LV virknes (L24-35, L56, L111, L115, L148 u.c.: formas etiķetes, validācijas kļūdas, VIN skaitītājs `17 zīmes`).
- `app/b/slegta/page.tsx` - **2** LV virknes (L24-25: slēgtās lapas paziņojums).

---

## Ieteicamā labošanas secība (bez AI)

1. **Ātrie labojumi (100% deterministiski):**
   - Iztulkot `messages/de/iriss.json` -> `Iriss.videoTitle` un `messages/ru/order.json` -> `Order.operatorNote` (`«Manuāls»`).
   - Pievienot `components/b2b/B2bPartnerPricingCard.tsx` CTA pogām atslēgas no `uiCopy` / `messages/*/partner.json`.
   - Lokalizēt `generateMetadata` iekš `app/[locale]/pasutit/page.tsx` un `app/[locale]/blogs/[slug]/page.tsx`.
   - Kājenes saitē `lib/email/client-email-contact.ts` veidot URL pēc `lang` (`https://www.provin.lv/${lang}`).
2. **PDF klientu atskaišu pilnīgums:**
   - Pievienot 12 neaptvertās LV virknes/šablonus no sadaļas 2.2 failiem `lib/client-report-i18n.ts` (`STATIC_TRANSLATIONS` + `CLIENT_REPORT_DE`) un `lib/client-report-dynamic-i18n.ts` (`RULES`), kā arī padot `lang` uz `buildUnifiedMileageChartWrapHtml`.
3. **E-pastu un ziņu šablonu pilnīgums:**
   - Pievienot `lang` parametru `dealerDataNoDataRefundEmailHtml`, `listingPeekCustomerCommentHtml` un `offerBlockFromParsed` iekš `lib/email/html-templates.ts`.
   - Papildināt `lib/messages/localized-templates.ts` ar 23 trūkstošajiem PRO klientu šabloniem (`email.*`, `wa.*`, `block.*`) un `mini-to-audits-approved-text.ts`.
4. **Partneru saites plūsma `/b/*`:**
   - Ja partneru vietnēs ir EN/RU/DE pircēji, pievienot valodas pārslēgu vai `lang` parametru `BusinessPartnerLinkPage.tsx`, `BusinessLinkForm.tsx` un `app/b/slegta/page.tsx`.
