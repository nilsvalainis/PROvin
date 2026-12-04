# Audits: cietkodētas vērtības un vienots patiesības avots (1. solis)

Datums: 2026-12-04. Tikai dokumentācija un testi (`lib/hardcoded-values-audit.test.ts`). Produkta kods nav mainīts.

## Kopsavilkums

| Prioritāte | Skaits | Apraksts |
|-----------|--------|----------|
| P1 | 2 | Cenu vai juridisko rekvizītu risks (MINI 19,99 vs 39,99; `company.ts` fallback) |
| P2 | 5 | Dublēti avoti, URL, kontakti, checkout centi |
| P3 | 2 | Mārketinga «no 24,99 €»; EN FAQ `€99.99` formāts |

Zināms parāds testos: `HARDCODE_KNOWN_DEBT_COUNT = 9` (`it.todo` tajā pašā failā).

## Ieteicamie kanoniskie moduļi

| Joma | Kanons šodien | Ko vēl salāgot |
|------|---------------|----------------|
| B2C produktu centi, EUR formatējums, piepirkumi | `lib/order-upsell.ts` (`AUDIT_PRICE_CENTS`, `DEALER_CATALOG_CENTS`, `MINI_CATALOG_CENTS`, `formatEurFromCents`) | `app/api/checkout/route.ts`, `lib/seo-offers.ts`, `messages/**`, `lib/test-pricing-plans.ts` |
| B2B wallet / Business cenas | `lib/b2b-wallet.ts` | `lib/business-link.ts`, partneru `messages/*/legal.json` 2.3 |
| Kontakti (e-pasts, tālrunis, WhatsApp) | `lib/contact.ts` | `components/client-report-link/ClientReportLinkView.tsx`, daļa e-pasta šablonu |
| Publiskais zīmols + juridiskie rekvizīti | `lib/company.ts` + env `NEXT_PUBLIC_COMPANY_*` | kājene, Stripe, PDF footer |
| Dīlera cenu josla / atmaksa | `lib/dealer-data-job-types.ts` (`DEALER_DATA_MIN/MAX_AMOUNT_CENTS`) | admin manuālā summa |
| Apify / marketplace USD | `lib/marketplace/cost-caps.ts` | admin UI teksti (`IrissMarketplaceLoadPanel`) |
| Google Maps kvotas (IRISS loģistika) | `lib/iriss-logistics-maps-quota.ts` | admin costs |
| Failu izmēšu griesti | moduļi pa plūsmām (`lib/dealer-send-extra-files.ts` 18 MB; `lib/csdd-pdf-inbox-logic.ts` 8 MB; u.c.) | vienots `lib/upload-limits.ts` (vēl nav) |
| Cron grafiki | `vercel.json` `crons[]` | `docs/mobile-de-akamai.md` un citi docs (daži laiki UTC vs Rīga komentāros) |
| Stripe Price ID | env `STRIPE_PRICE_*` + `lib/test-pricing-plans.ts` | checkout bieži `price_data` bez ID |

---

## P1

### MINI cena: 19,99 € (test-pricing) vs 39,99 € (katalogs / legal / FAQ)

- `lib/test-pricing-plans.ts` rinda ~37-38: `amountCents: 1999`, `priceLabel: "19,99 €"`.
- `lib/order-upsell.ts` rinda ~41: `MINI_CATALOG_CENTS = 3999`.
- `messages/lv/legal.json` `termsSections` (5.2): PROVIN MINI **39,99 €**.
- **Ieteikums:** viens `lib/product-catalog.ts` (vai paplašināt `order-upsell`) + messages ģenerēšana / kopīgs eksports testiem. **lēmums Claude/Nils.**

### `lib/company.ts` fallback rekvizīti repozitorijā

- Rindas ~15-18: `FALLBACK_COMPANY_LEGAL_NAME`, `FALLBACK_COMPANY_REG_NO`, adrese (ja env tukšs).
- **Ieteikums:** prodā tikai env; repozitorijā dokumentācija bez personas koda atkārtošanas jaunos failos. **lēmums Claude/Nils.**

---

## P2

### Dīlera «nav datu» audits CTA URL

- `lib/messages/shared-blocks.ts` ~3: `DEALER_NO_DATA_AUDIT_CTA_URL = "https://provin.lv"`.
- `lib/dealer-send-message.ts` ~18: `DEALER_SEND_AUDITS_URL = "https://www.provin.lv/lv?plan=audits"`.
- E-pasta šabloni (`template-parity` snap): teksts `Pasūtīt: https://provin.lv` vs citur `?plan=audits`.
- **Ieteikums:** `lib/site-url.ts` / `lib/paths.ts` + viens `auditsOrderUrl(lang)`.

### Legacy checkout dublē AUDITS centus

- `app/api/checkout/route.ts` ~46: `AUDIT_UNIT_AMOUNT_CENTS = 9999`.
- Kanons: `AUDIT_PRICE_CENTS` `lib/order-upsell.ts` ~39.
- **Ieteikums:** importēt konstanti no `order-upsell`.

### `dealer-data-client-email` noklusējuma summa

- `lib/dealer-data-client-email.ts` ~25-27: `amountLine` fallback `"24,99 €"`.
- Kanons: `formatEurFromCents(DEALER_CATALOG_CENTS)`.
- **Ieteikums:** importēt formatētāju un centus.

### SEO / JSON-LD dīlera nosaukums

- `lib/seo-offers.ts` ~16: `sku: "DĪLERA DATI"`.
- `lib/test-pricing-plans.ts` ~117: `productName: "Oficiālā dīlera servisa vēstures dati"`.
- Legal / FAQ: «Oficiālā dīlera …» / «24,99 €».
- **Ieteikums:** vienots `PRODUCT_DISPLAY_NAMES` ar B2C/B2B variantiem. **lēmums Claude/Nils.**

### Client report link kontakti ārpus `contact.ts`

- `components/client-report-link/ClientReportLinkView.tsx` ~31-36: cietkodēts `info@provin.lv`, `+371 29 502 039`.
- Kanons: `lib/contact.ts` ~9-15.
- **Ieteikums:** `contactEmail()`, `CONTACT_PHONE_DISPLAY`, `contactTelHref()`.

---

## P3

### EN FAQ cenu pieraksts `€99.99`

- `messages/en/faq.json`: `PROVIN AUDITS (€99.99)` (punkta decimālis, simbols priekšā).
- LV/DE/RU: `99,99 €`.
- **Ieteikums:** vienots `formatEurFromCents` / i18n cenu placeholders. **lēmums Claude/Nils.**

### «PASŪTĪT no 24,99 €» uz AUDITS sadaļām

- `messages/lv/pricing.json` ~6: `comparisonAuditCta` (PROVIN AUDITS bloks).
- `messages/lv/hero.json` ~46-47, `order.json` ~15: tas pats «no 24,99 €».
- AUDITS faktiskā cena: **99,99 €** (`AUDIT_PRICE_CENTS`).
- Var būt apzināts «no zemākās paketes»; juridiski 5.2 uzskaita visas cenas atsevišķi.
- **Ieteikums:** vai nu «no 99,99 €» uz AUDITS CTA, vai skaidrs «no» = dīlera minimālā. **lēmums Claude/Nils.**

---

## Sakritības (nav parāda)

- B2C **24,99 / 39,99 / 99,99 €** LV lietošanas noteikumu 5.2 = `order-upsell` centi (tests).
- B2B **69,99 / 14,99 €** partneru 2.3 = `B2B_WALLET_PRODUCTS.business.minCents` / `dealer_pro.minCents`.
- `CLIENT_LINK_DEFAULT_AMOUNT_CENTS` = `AUDIT_PRICE_CENTS`.
- `BUSINESS_LINK_AMOUNT_CENTS` = Business `minCents`.
- `PUBLIC_SERVICE_OFFERS` schema cenas (punkts) = centi / 100.
- `DEFAULT_PUBLIC_ORIGIN` = `https://www.provin.lv`.
- Apify: `MARKETPLACE_APIFY_START_USD` 0,005; mobile.de 0,00059 $/rez.; AutoScout24 0,00049 $/rez. (`cost-caps.ts`). UI formatējums `4,50 $` / `0,25 $` ir `formatMarketplaceUsd`, ne Apify tarifi.
- Maps: mēneša 10 000, dienas ~320 (`iriss-logistics-maps-quota.ts`).
- PVN: B2B demo `LV_VAT_RATE = 0.21` (`b2b-demo-order-pricing.ts`); top-up rēķini bez PVN rindas (`b2b-topup-invoice.ts`); MUN 139.² pants tekstos.
- `messages/**` izlase (faq, legal, pricing, hero, order): nav `—` / `–` (tests).
- Nobraukums klienta tekstos: km (nav sistemātisku «jūdžu» messages).

---

## Citi avoti (informācijai, bez P1-P3)

| Vieta | Vērtība | Piezīme |
|-------|---------|---------|
| `lib/quick-eval-auto-core.ts` ~260-263 | «Dīlera dati» + `DEALER_CATALOG_CENTS` | Īsais nosaukums adminā |
| `lib/promo/black-friday.ts` | BF cenas, `BF_DEALER_TO_AUDIT_CHARGE_CENTS` | Atsevišķs promo modulis |
| `lib/messages/shared-blocks.ts` ~5 | `GOOGLE_REVIEW_URL` | Viena saite |
| `lib/iriss-brand.ts` | SIA ĪRISS, Dzintarzeme | Atšķirts no PROVIN `company.ts` |
| `vercel.json` `crons` | Piem. `dealer-data-sweep` `*/5 * * * *` | Dokumentācijā laiki dažreiz Rīgas laiks |
| `.env.example` | `STRIPE_PRICE_*` | Nav repo noslēpumu |

---

## Testi

```bash
NODE_OPTIONS='--max-old-space-size=8192' npx vitest run lib/hardcoded-values-audit.test.ts
```

2. solis (vēl nav): novērst `it.todo`, samazināt `HARDCODE_KNOWN_DEBT_COUNT`, pievienot `lib/product-catalog.ts` (vai līdzvērtīgu).