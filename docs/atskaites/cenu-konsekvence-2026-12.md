# PROVIN produktu cenu konsekvences audits (2026-12)

Datums: 2026-12-04. Mērķis: inventarizēt, kur cenas definētas vai rādītas, un vai tās sakrīt ar servera checkout avotiem. **Cenas un teksti nav mainīti** – tikai šī atskaite un tests `lib/product-price-consistency.test.ts`.

## Servera kanons (apmaksas summas)

Galvenie avoti B2C:

| Produkts (biznesa nosaukums) | Centi | Formāts LV | Avots |
|-----------------------------|------:|-------------|--------|
| PROVIN AUDITS | 9999 | 99,99 € | `lib/order-upsell.ts:39` (`AUDIT_PRICE_CENTS`), `app/api/checkout/route.ts:46`, `lib/test-pricing-5-inline-checkout.ts:35` (plāns `premium`) |
| PROVIN MINI (publiskais) | 3999 | 39,99 € | `lib/order-upsell.ts:41` (`MINI_CATALOG_CENTS`), `lib/test-pricing-5-inline-checkout.ts:29` (plāns `plus`, Stripe nosaukums «PROVIN MINI») |
| Oficiālā dīlera dati | 2499 | 24,99 € | `lib/order-upsell.ts:40` (`DEALER_CATALOG_CENTS`), `lib/test-pricing-5-inline-checkout.ts:41` |
| ASV UN KOREJA | 1999 | 19,99 € | `lib/test-pricing-5-inline-checkout.ts:47` |
| Dīlera akcija BF 2026 | 1749 | 17,49 € | `lib/promo/black-friday.ts:45` |
| Dīlera akcija 19,99 | 1999 | 19,99 € | `lib/promo/black-friday.ts:109` |

B2B / saites / piepirkumi:

| Produkts | Centi | Formāts | Avots |
|----------|------:|---------|--------|
| PROVIN Business (partneris) | 6999 | 69,99 € | `lib/b2b-partner-copy.ts:383-385`, `lib/business-link.ts:30-31`, `lib/b2b-wallet.ts:28` |
| Dīlera dati partneris (katalogs) | 1999 | 19,99 € | `lib/b2b-partner-copy.ts:383-385`, `lib/b2b-wallet.ts:29` (`dealer_raw`) |
| Dīlera PRO (noklusējums) | 2499 | 24,99 € | `lib/b2b-wallet.ts:30` (`dealer_pro.defaultCents`) |
| Dīlera PRO (minimums makā) | 1499 | 14,99 € | `lib/b2b-wallet.ts:30` (`dealer_pro.minCents`) |
| Dīlera 10× PRO paka (vienība) | 1799 | 17,99 € | `lib/b2b-partner-copy.ts:400-402` |
| MINI → dīlera piepirkums | 1999 | 19,99 € | `lib/order-upsell.ts:45` |
| Dīlera → AUDITS piemaksa (BF) | 7999 | 79,99 € | `lib/order-upsell.ts:50` |
| B2B dīlera → AUDITS mērķis | 6999 | 69,99 € | `lib/order-upsell.ts:43` |
| Klienta saite `/s/` noklusējums | 9999 | 99,99 € | `lib/client-link.ts:14` |
| B2B maka top-up | mainīga | - | `app/api/checkout/partner/topup/route.ts:47-70` (`B2B_WALLET_TOPUP_MIN_CENTS` 500) |

Cits (nav PROVIN audit produkts): admin CSDD SMS **1,50 €** – `components/admin/vin-scan-v4/VinScanV4Paid.tsx:129`.

## Tabula: kur cena parādās

Formāts kolonnā **Summa**: `69,99 €` (komats). **Sakrīt ar serveri**: jā / nē / daļēji / nav servera avota.

### Checkout un Stripe

| Produkts | Vieta | Summa | Valoda | Sakrīt |
|----------|-------|-------|--------|--------|
| AUDITS | `app/api/checkout/route.ts:46` `AUDIT_UNIT_AMOUNT_CENTS` | 99,99 € | - | jā |
| AUDITS / MINI / dīleris / Koreja | `app/api/checkout/test-pricing/route.ts:174-189` | pēc plāna | - | jā |
| Piepirkums | `app/api/checkout/upsell/route.ts` (caur `lib/order-upsell.ts`) | mainīga | - | jā (formula) |
| B2B top-up | `app/api/checkout/partner/topup/route.ts` | brīva | - | jā (nav fiksēta cena) |
| B2B paku checkout | `app/api/checkout/partner/route.ts:20` | slēgts | - | nav aktīvs |

### `lib/` konstantes un UI

| Produkts | Vieta | Summa | Valoda | Sakrīt |
|----------|-------|-------|--------|--------|
| Plānu katalogs | `lib/test-pricing-plans.ts:37-147` | 19,99-99,99 € | LV | **daļēji** (sk. zemāk) |
| TP5 Stripe | `lib/test-pricing-5-inline-checkout.ts:21-48` | 39,99 / 99,99 / 24,99 / 19,99 € | - | jā |
| Hero mobilais | `lib/test-pricing-5-mobile.ts:221-401` | tās pašas | lv/en/de/ru | jā |
| JSON-LD avots | `lib/seo-offers.ts:14-16` | 39.99 / 99.99 / 24.99 (skaitlis) | - | jā |
| JSON-LD `priceRange` | `lib/seo-json-ld.ts:70` | 24,99 €-99,99 € | - | jā |
| B2B kartes | `lib/b2b-partner-copy.ts:378-403` | 69,99 € / 19,99 € / pakas | - | jā |
| Ātrais vērtējums (copy) | `lib/quick-eval-auto-core.ts:262-263` | AUDITS / dīleris | - | jā |

### `messages/` (4 valodas)

| Produkts | Vieta | Summa | Valoda | Sakrīt |
|----------|-------|-------|--------|--------|
| FAQ AUDITS | `messages/{lv,en,de,ru}/faq.json` ~20. rinda | 99,99 € / €99.99 | visi | jā |
| FAQ dīleris | `messages/*/faq.json` ~35. rinda | 24,99 € / €24.99 | visi | jā |
| Lietošanas noteikumi 5.2 | `messages/*/legal.json` `termsSections` | 24,99 / 39,99 / 99,99 € | visi | jā |
| Partneru noteikumi 2.3 | `messages/*/legal.json` `partnerTermsSections` | no 69,99 € / no 14,99 € | visi | **daļēji** (14,99 = B2B min, ne 19,99) |
| Hero CTA «no X €» | `messages/*/hero.json` | no 24,99 € | visi | jā (lētākais publiskais) |
| Pasūtījuma hero | `messages/*/order.json:15` | no 24,99 € | visi | jā |
| Pricing salīdzinājums | `messages/*/pricing.json:6` | no 24,99 € | visi | jā |
| Misc josla | `messages/*/misc.json:14` | 99,99 € | visi | jā |
| VIN atbloķēšana | `messages/*/vinCheck.json` `VinDecoder.ctaUnlock` | 99,99 € / €99.99 | visi | jā |
| Partneru landing | `messages/*/partner.json` `landingPacks` | 69,99 / 14,99 € | visi | **daļēji** (14,99 minimums) |
| PROVIN SELECT | `messages/*/provinSelect.json:25,52` | 49,99 € / €49.99 | visi | **nē** |

### E-pasti / admin

| Produkts | Vieta | Summa | Valoda | Sakrīt |
|----------|-------|-------|--------|--------|
| Atmaksas paraugi | `lib/messages/dealer-send-template-defs.ts:22` | parauga 24,99 € | LV | paraugs (dinamisks) |
| CSDD SMS admin | `components/admin/vin-scan-v4/VinScanV4Paid.tsx:129` | 1,50 € | LV | ārējs maksas pakalpojums |
| Admin SELECT paraugs | `lib/demo-orders.ts:81` | 49,99 € | - | demos, nav checkout |

### Scripts / maketi (nav production)

`scripts/*.html` satur dažādas konceptu cenas (69,99 €, 17,99 € u.c.) – **nav** servera avota; netiek izmantoti checkout.

## Zināmas neatbilstības (nav labotas šajā PR)

1. **`test-pricing-plans` plāns `mini` (19,99 € / 1999)** vs publiskais **PROVIN MINI 39,99 €** (`plus` / `MINI_CATALOG_CENTS`). Slēpts plāns `mini` vairs netiek pārdots publiski (`lib/test-pricing-checkout-guard.ts`), bet konstante paliek.
2. **PROVIN SELECT 49,99 €** visās `provinSelect.json`, bet `app/api/checkout/route.ts:99-100` atgriež **404** `provin_select`; publiski slēgts (`lib/provin-select-flags.ts`). Nav `*_CENTS` konstantes serverī.
3. **Partneru «no 14,99 €»** (`legal` 2.3, `partner.json` landing) sakrīt ar `dealer_pro.minCents` (1499), **ne** ar partneru kataloga 19,99 € – apzināta «no» cena.
4. **`TEST_PRICING_PLANS` nosaukumi** (`PLUS` 39,99 €) vs Stripe produkts «PROVIN MINI» – cena sakrīt, nosaukums atšķiras (nav cenu kļūda).

## Tests

- `lib/product-price-consistency.ts` – salīdzināšanas palīgfunkcijas.
- `lib/product-price-consistency.test.ts` – JSON-LD, FAQ, noteikumi 5.2, TP5 mobilais, partneru 14,99 € loģika.
- `it.todo`: PROVIN SELECT un slēptais `mini` 19,99 € plāns.

Palaišana: `npm test -- lib/product-price-consistency.test.ts`

Ziņai: Andris.