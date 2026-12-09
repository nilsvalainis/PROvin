# Neizmantotais kods un atkarības (Knip, 2026-12)

Pārskats repo `nilsvalainis/PROvin` ar [Knip](https://knip.dev). **Kods un `package.json` nav mainīti** - lēmums koordinatoram.

## Kā veikts

1. Zars `cursor/knip-parskats-1942`, konfigurācija tikai PR: `knip.json` (Next.js un Vitest automātiski, papildu `entry`: `scripts/**`, `social-banner/**`).
2. `./node_modules` pēc `npm install` (lokāli; `package-lock.json` netika commitots).
3. `npx knip` un `npx knip --reporter json` (2026-12-04).
4. Katrs atradums pārbaudīts ar `rg` (import ceļi un string atsauces).
5. **Ārpus scope:** `relay/**` (atsevišķi `package.json`), `j34/**` mockup.

### Salīdzinājums bez konfigurācijas

Bez `knip.json` un ar daļējiem `node_modules` Knip ziņoja **1782** „nelietotus” failus (gandrīz viss tests un viss `app/`, jo nebija Vitest entry). Ar `knip.json` rezultāts ir uzticamāks uzturēšanai.

## Kopsavilkums pa kategorijām

| Kategorija | Kopā | Drošs dzēšanai | Šaubīgs | Viltus pozitīvs |
|------------|-----:|---------------:|--------:|----------------:|
| Faili (nelietoti) | 46 | 21 | 21 | 4 |
| `dependencies` (nelietotas) | 2 | 0 | 0 | 2 |
| `devDependencies` (nelietotas) | 3 | 0 | 0 | 3 |
| Nelietoti eksporti (`export`) | 2655 | ~120 | ~2535 | 0 |
| Nelietoti eksportēti tipi | 452 | 0 | 452 | 0 |
| Dublēti eksporti (alias) | 23 | 0 | 23 | 0 |
| Neuzskaitītās atkarības | 2 | 0 | 2 | 0 |
| Neatrisināti importi | 6 | 0 | 6 | 0 |

Piezīme par eksportiem: lielākā daļa ir **aktīvos** failos (admin UI, `lib/vin-scan`, PDF). Tie bieži ir palīgfunkcijas, konstantes un tipi, ko lieto tikai tajā pašā modulī vai testos ar `renderHtml` - Knip tos atzīmē kā „nelietotus”, bet agresīva tīrīšana bez mezglu analīzes ir riskanta. Skaitlis „drošs ~120” attiecas uz eksportiem, kas skaidri pieder **mirušiem failiem** zemāk tabulā (kopā ar failu dzēšanu).

## Top 10 drošākie dzēšanai (faili)

Nav dinamisku `import()`, nav Next konvenciju, nav `rg` importu no citiem **ražošanas** moduļiem (tikai paši sevi vai avota-teksta testi).

| # | Fails | Īss pamatojums |
|---|-------|----------------|
| 1 | `components/admin/AdminAutoRecordsPdfUpload.tsx` | Nav atsauču repo |
| 2 | `components/admin/AdminOrderProgressNav.tsx` | Nav atsauču repo |
| 3 | `components/admin/AdminSavableAttachmentRow.tsx` | Nav atsauču repo |
| 4 | `components/admin/UnifiedMileageIframe.tsx` | Nav atsauču repo |
| 5 | `components/admin/IrissOfferFieldTag.tsx` | Nav atsauču repo |
| 6 | `components/admin/IrissSpecChoiceSelect.tsx` | Nav atsauču repo |
| 7 | `components/admin/iriss-lv-transit-plate-font.ts` | Nav atsauču repo |
| 8 | `components/demo/azvin/AzvinBrandMark.tsx` | Demo, nav importu |
| 9 | `components/home/v6/HomeCaseTimeline.tsx` | Nav importu (arī CSS modulis) |
| 10 | `lib/premium-glass.ts` | Nav atsauču repo |

Papildu **droša pakete** (viena lēmuma blokā): `AdminOutvinDataSourcesCard.tsx` + `AdminOutvinStructuredSections.tsx`, `AdminGradientHeaderBar.tsx` + `lib/admin-header-gradients.ts`, B2B bloks `B2bPartnerReportsInfo.tsx` -> `B2bPartnerCatalog.tsx` -> `DealerCoverageBrandSections.tsx` (neviens nav lapās).

---

## 1. Nelietoti faili (46)

| Fails | Klasifikācija | `rg` / piezīmes |
|-------|---------------|-----------------|
| `components/admin/AdminAiStreamPreview.tsx` | Šaubīgs | Tikai `lib/ai-eval/prompt-invariants.test.ts` (pārbauda, ka workspace vairs neimportē) |
| `components/admin/AdminAutoRecordsPdfUpload.tsx` | Drošs | Nav atsauču |
| `components/admin/AdminGradientHeaderBar.tsx` | Drošs | Tikai miris `admin-header-gradients` |
| `components/admin/AdminOrderProgressNav.tsx` | Drošs | Nav atsauču |
| `components/admin/AdminOutvinDataSourcesCard.tsx` | Drošs | Tikai savienots ar mirušu `AdminOutvinStructuredSections` |
| `components/admin/AdminOutvinStructuredSections.tsx` | Drošs | Tikai Outvin kartes ķēdē |
| `components/admin/AdminSavableAttachmentRow.tsx` | Drošs | Nav atsauču |
| `components/admin/iriss-lv-transit-plate-font.ts` | Drošs | Nav atsauču |
| `components/admin/IrissAdminSidebarNav.tsx` | Šaubīgs | Izmanto `IrissNewOfferMenuButton`; atsauces tikai `lib/iriss-listings-toolbar.test.ts` (avota teksts) |
| `components/admin/IrissClientFinancingSection.tsx` | Drošs | Nav atsauču |
| `components/admin/IrissListingPlatformChipsInline.tsx` | Drošs | Nav atsauču |
| `components/admin/IrissLogisticsAppShell.tsx` | Šaubīgs | `lib/iriss-page-bg-layout.test.ts` lasa failu kā tekstu |
| `components/admin/IrissLogisticsHomeClient.tsx` | Šaubīgs | `lib/iriss-logistics-ui.test.ts` |
| `components/admin/IrissNewOfferMenuButton.tsx` | Šaubīgs | Tikai miris `IrissAdminSidebarNav` |
| `components/admin/IrissOfferFieldTag.tsx` | Drošs | Nav atsauču |
| `components/admin/IrissOrderClientDataCard.tsx` | Šaubīgs | `lib/iriss-order-overview-layout.test.ts` |
| `components/admin/IrissPasutijumiNewFab.tsx` | Šaubīgs | `lib/iriss-pasutijumi-list-view.test.ts` |
| `components/admin/IrissScanNewFab.tsx` | Šaubīgs | `lib/iriss-scan-list-layout.test.ts` |
| `components/admin/IrissSpecChoiceSelect.tsx` | Drošs | Nav atsauču |
| `components/admin/UnifiedMileageIframe.tsx` | Drošs | Nav atsauču |
| `components/b2b/B2bPartnerCatalog.tsx` | Šaubīgs | Tikai miris `B2bPartnerReportsInfo` |
| `components/b2b/B2bPartnerPricingCard.tsx` | Šaubīgs | Nav lapu; `lib/vin-checkdigit-nonblocking.test.ts` minēts fails |
| `components/b2b/B2bPartnerReportsInfo.tsx` | Drošs | Nav importu no `app/` |
| `components/CompanyLegalDisclosure.tsx` | Šaubīgs | Dokumentācijā minēts; `Footer` lieto `LegalReveal` + `getCompanyLegal()`, ne šo komponenti |
| `components/CompanyLegalOneLine.tsx` | Šaubīgs | Kā iepriekš - iespējams nākotnes / aizstāts |
| `components/demo/azvin/AzvinBrandMark.tsx` | Drošs | Demo |
| `components/Faq.tsx` | Šaubīgs | Lapas lieto `FaqClient` / `HomeFaqSection`, ne `Faq.tsx` |
| `components/home/v6/HomeCaseTimeline.tsx` | Drošs | Nav importu |
| `components/icons/SectionLineIcon.tsx` | Drošs | Nav importu |
| `components/iriss/IrissStaggerShell.tsx` | Šaubīgs | Ķēde ar mirušu `iriss-thread` |
| `components/IrissSection.tsx` | Šaubīgs | `IrissZigzagRow`; sajauc ar tipu `IrissSection` no `staff-roles` |
| `components/IrissYoutubePreview.tsx` | Šaubīgs | Tikai `IrissZigzagRow` / docs |
| `components/IrissZigzagRow.tsx` | Šaubīgs | Tikai `IrissSection` ķēdē |
| `components/test-pricing-5/DealerCoverageBrandSections.tsx` | Šaubīgs | Tikai miris B2B katalogs |
| `components/test-pricing-5/Tp5DesktopFeatureIconRow.tsx` | Drošs | Nav importu |
| `lib/admin-header-gradients.ts` | Drošs | Tikai miris `AdminGradientHeaderBar` |
| `lib/carvertical-report-html.ts` | Šaubīgs | Tikai `lib/public-copy-dashes.test.ts` failu sarakstā |
| `lib/history-reports-compare.ts` | Šaubīgs | Tikai `lib/ui-copy-no-long-dash.test.ts` |
| `lib/invoice-html.ts` | Viltus pozitīvs | Barrels uz `generate-invoice-html` (tieši tas tiek importēts) |
| `lib/iriss-logistics-maps-v4.ts` | Šaubīgs | Tikai `lib/iriss-logistics-ui.test.ts` lasa avotu |
| `lib/iriss-mobile-playwright-stealth.ts` | Šaubīgs | `scripts/auth-mobile.mjs` dublē konstantes komentārā; modulis reeksportē `iriss-playwright-extra-stealth` |
| `lib/iriss-thread.ts` | Šaubīgs | Tikai miris `IrissStaggerShell` |
| `lib/premium-glass.ts` | Drošs | Nav atsauču |
| `lib/service-work-icon.ts` | Šaubīgs | Tikai komentārā `admin-lucide-registry.ts`, nav `import` |
| `lib/test-empty-server-only.ts` | Viltus pozitīvs | `vitest.config.ts` alias `server-only` |
| `lib/unit-facts/index.ts` | Viltus pozitīvs | Barrels; viss iet caur `@/lib/unit-facts/check` u.c. |

---

## 2. Nelietotas `dependencies`

| Pakotne | Klasifikācija | `rg` / piezīmes |
|---------|---------------|-----------------|
| `@tesseract.js-data/eng` | Viltus pozitīvs | `lib/tesseract-local-lang.ts` ceļš `node_modules/@tesseract.js-data/eng/...`; `next.config.ts` `outputFileTracingIncludes` |
| `puppeteer-extra-plugin-user-preferences` | Viltus pozitīvs | `next.config.ts` `serverExternalPackages`; atkarība `puppeteer-extra` ķēdei |

Knip **bez** konfigurācijas vēstīja arī par `@tiptap/pm` kā nelietotu; ar `knip.json` tā vairs neparādās (tipiski peer no `@tiptap/react`).

---

## 3. Nelietotas `devDependencies`

| Pakotne | Klasifikācija | `rg` / piezīmes |
|---------|---------------|-----------------|
| `eslint` | Viltus pozitīvs | `eslint.config.mjs`, `npm run lint` |
| `eslint-config-next` | Viltus pozitīvs | `eslint.config.mjs` |
| `tailwindcss` | Viltus pozitīvs | `postcss.config.mjs`, `@tailwindcss/postcss` |

---

## 4. Neuzskaitītās atkarības un binārie

| Kas | Klasifikācija | Piezīmes |
|-----|---------------|----------|
| `puppeteer` (`social-banner/generate.js`, `iriss-thumbs/generate.js`) | Šaubīgs | Nav `package.json`; palaist ar `npx puppeteer` vai pievienot `devDependencies` |
| `pdftocairo` (`scripts/render-soft-page1.mjs`) | Šaubīgs | Sistēmas rīks (poppler); nav npm pakotnes |

---

## 5. Nelietoti eksporti (2655) un tipi (452)

Knip saraksts ir pārāk liels pilnai tabulai PR. Struktūra repozitorijā:

| Apakšgrupa | Aptuveni | Klasifikācija | Piezīmes |
|------------|----------|---------------|----------|
| Admin komponentu palīgi un CSS konstantes (`ADMIN_*_CLASS`, mazas `function`) | ~400 | Šaubīgs | Bieži lietotas vienā failā vai testos |
| `lib/vin-scan/**` tipi un parsera palīgi | ~500 | Šaubīgs | Daudz `export type` API robežām |
| PDF / rēķinu / e-pasta ģeneratori | ~200 | Šaubīgs | Daļa tikai caur dinamiskiem ceļiem |
| Pārējie `lib/**` utili | ~1500 | Šaubīgs | Nepieciešama mezglu izvēle, ne masveida dzēšana |
| Eksporti mirušajos failos no §1 | ~120 | Drošs | Dzēš kopā ar failiem |

### Dublēti eksporti (23) - visi **šaubīgs** (apzināti alias / BC)

| Eksporti | Fails |
|----------|-------|
| `AdminInternalRichCommentEditor` / `AdminRichCommentField` | `components/admin/AdminInternalRichCommentEditor.tsx` |
| `APP_LOCALES` / `PUBLIC_LOCALES` / `B2B_LOCALES` | `i18n/locales.ts` |
| `AI_SUMMARY_ANALYSIS_SYSTEM` / `AI_CLIENT_SUMMARY_SYSTEM` | `lib/admin-ai-prompts.ts` |
| `WINTER_SALT_CORE_SPOTS_LV` / `WINTER_SALT_TYPICAL_SPOTS_LV` | `lib/admin-ai-winter-salt-rust.ts` |
| `coalesceOrderWorkspacePersistBody` / `deepMergeWorkspacePersistBody` | `lib/admin-order-workspace-persist.ts` |
| `pickOrderWorkspaceHydrationServerFirst` / `pickOrderWorkspaceHydration…` | `lib/admin-order-workspace-persist.ts` |
| `HIDE_PHOTO_WATERMARKS_DEFAULT` / `HIDE_CC_VIN_PHOTO_WATERMARKS_DEFAULT` | `lib/admin-photo-watermark.ts` |
| `ADMIN_RAW_UNPROCESSED_MAX_LEN` / `ADMIN_DRAFT_STRING_MAX_LEN` | `lib/admin-raw-field-limits.ts` |
| `CSDD_FORM_STRUCTURED_FIELDS` / `CSDD_FORM_SHORT_FIELDS` | `lib/admin-source-blocks.ts` |
| `AI_SOURCE_COMMENT_BLOCK_KEYS` / `MAIN_ANALYSIS_SOURCE_BLOCK_KEYS` | `lib/admin-source-comment-blocks.ts` |
| `CARVERTICAL_REPORTS_URL` / `CARVERTICAL_LV_BASE_URL` | `lib/admin-vin-urls.ts` |
| `ADMIN_SUMMARY_SECTION_RISK_HEADING` / `PDF_IRISS_SECTION_TECHNICAL_RIS…` | `lib/admin-workspace-field-labels.ts` |
| `ADMIN_SUMMARY_SECTION_INSPECTION_HEADING` / `PDF_IRISS_SECTION_INSPECT…` | `lib/admin-workspace-field-labels.ts` |
| `ADMIN_SUMMARY_SECTION_SUMMARY_HEADING` / `PDF_IRISS_SECTION_SUMMARY` | `lib/admin-workspace-field-labels.ts` |
| `TP5_DEALER_BRAND_GROUPS` / `TP5_DEALER_BRAND_ROWS` | `lib/dealer-brands.ts` |
| `B2B_DEALER_READY_SUBJECT` / `DEALER_READY_SUBJECT` | `lib/dealer-data-client-email.ts` |
| `DEALER_DATA_MAX_AMOUNT_CENTS` / `DEALER_REFUND_MAX_CENTS` | `lib/dealer-data-job-types.ts` |
| `generateDzintarzemeTamePdfBytes` / `generateDzintarzemeTame` | `lib/dzintarzeme-tame-pdf.ts` |
| `b2bProvinEmailHtml` / `b2bIrissEmailHtml` / `b2bWalletRefundEmailHtml` | `lib/email/html-templates.ts` |
| `EU_VAT` / `COUNTRY_VAT` | `lib/iriss-listings-vat.ts` |
| `PURCHASED_SOURCE_BLOCK_KEYS` / `VIN_REUSABLE_SOURCE_BLOCK_KEYS` | `lib/quick-eval-merge.ts` |
| `UNIFIED_MILEAGE_ANOMALY_MIN_DROP_KM` / `SAME_DAY_SOURCE_PAIR_MIN_DIFF_…` | `lib/unified-mileage.ts` |
| `VIN_SCAN_SOURCE_IDS` / `VIN_SCAN_FAST_IDS` | `lib/vin-scan/catalog.ts` |

Pilns JSON: lokāli `/tmp/knip-report.json` pēc `npx knip --reporter json` (nav commitots).

---

## 6. Neatrisināti importi (6)

| Imports | No | Klasifikācija |
|---------|-----|---------------|
| `./ctl/waybill-run.mjs` (x5) | `scripts/iriss-ttr/*.js` | Šaubīgs | Trūkstošs fails vai gitignorēts `ctl/` - pārbaudīt pirms skriptu lietošanas |
| `./scripts/stub-server-only.mjs` | `scripts/list-affected-client-reports.mjs` | Šaubīgs | fails nav repo vai pārsaukts |

---

## Ieteikums koordinatoram

1. **Ātrais ieguvums:** dzēst Top 10 failus un Outvin / B2B / gradientu ķēdes no §1 (kopā ~15-20 failu), pēc tam `npx vitest run` un `npx tsc --noEmit`.
2. **Neņemt nost** `@tesseract.js-data/eng`, `puppeteer-extra-plugin-user-preferences`, `eslint*`, `tailwindcss` tikai Knip dēļ - konfigurācijas viltus pozitīvi.
3. **IRISS admin UI** komponentes ar tikai „avota teksta” testiem: vai nu pieslēgt lapām, vai dzēst kopā ar testu asertācijām.
4. **`CompanyLegalDisclosure`:** salīdzināt ar Stripe / kājenes prasību; ja `LegalReveal` ir kanons, dokumentāciju un mirušos komponentus saskaņot.
5. **Knip uzturēšanai:** paturēt `knip.json`, paplašināt `entry` ja pievieno jaunus globālus skriptus; `relay/**` analīzē atsevišķi ar savu Knip projektu.
6. **Eksporti:** nākamais solis - mezglu līmeļa PR (piem. tikai mirušie B2B / Outvin), ne 2655 rindu vienā commit.

---

## Konfigurācijas fails (`knip.json`)

Šī PR pievieno `knip.json` repo saknē. Pēc apstiprinājuma var atstāt CI vai periodiskai pārbaudei (`npx knip` bez ieraksta `package.json`).