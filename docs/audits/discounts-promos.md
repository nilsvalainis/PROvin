# AUDITS: atlaides, promo kodi, kampaņu cenas

Datums: 2026-12-04. Produkta kods šajā solī **nav mainīts** - tikai inventarizācija un tests `lib/discounts-promos-audit.test.ts`.

## Kopsavilkums

- **Stripe Promotion Codes / Coupons** repozitorijā nav (nav `allow_promotion_codes`, nav `coupon` parametru).
- **B2C akcijas** ir koda kampaņas `lib/promo/black-friday.ts` (BF `bf2026`, decembris `dealer1999`), serverī `applyBlackFridayToCheckout` (`lib/promo/black-friday-checkout.ts`), checkout `POST /api/checkout/test-pricing` (tikai `dealer` plānam).
- **Piepirkumi (upsell)** aprēķins serverī `lib/order-upsell.ts`; Stripe summa no saglabātā `chargeCents` (`app/api/checkout/upsell/route.ts`).
- **B2B** maka cena no `resolveB2bWalletPrice` (partnera `walletPrices`, ne no pieprasījuma); veci **kredīti** joprojām tērējami bez termiņa (`isLiveB2bCreditLot` ignorē `expiresAt`).
- **Manuālā cena** tikai admin autentificētam `POST /api/admin/manual-orders/checkout`.
- **Fiksētas saites**: Business link 69,99 €, client link summa no ieraksta, legacy AUDITS 99,99 €.

## Tabula

| Vieta | Fails:rinda | Servera pārbaude (laiks / cena) | Risks | Ieteikums |
| --- | --- | --- | --- | --- |
| Kampaņu konfigūācija (Rīga, cenas) | `lib/promo/black-friday.ts:14-169` | Intervāls `Europe/Riga` (`rigaLocalToUtcMs`); pirmā aktīvā kampaņa uzvar | P3 | Pēc kampaņas pārskatīt `PROMO_CAMPAIGNS` un env slēdzi |
| BF checkout piemērošana | `lib/promo/black-friday-checkout.ts:36-66` | `nowMs` + `enabled`; ignorē klienta `unit_amount` | P3 | Saglabāt tikai servera `Date.now()` checkoutā |
| Dīlera checkout API | `app/api/checkout/test-pricing/route.ts:196-204` | `applyBlackFridayToCheckout` + `blackFridayEnabledFromEnv()` | P3 | Nav pieņemt `promo`/`price` no JSON (jau netiek) |
| Legacy PROVIN AUDITS checkout | `app/api/checkout/route.ts:46,164` | Fiksēts `AUDIT_UNIT_AMOUNT_CENTS = 9999` | P3 | - |
| Publiskais promo UI | `components/promo/BlackFridayPromo.tsx:19-43` | Tikai attēlojums; laiks klientā, refresh 60 s | P3 | Maksājums nebalstās uz UI |
| BF zīmola josla (tikai `black-friday` brand) | `components/promo/BlackFridayB.tsx:133-134` | `useBlackFridayBrandedPrice` - `dealer1999` nerāda BF zīmolu | P3 | Pēc BF beigām BF UI pazūd; `plain` akcija paliek tikai cena |
| Piepirkuma cenas formula | `lib/order-upsell.ts:58-261` | `quoteOrderUpsell` no Stripe summas/metadata; BF 79,99 € fiksēti | P3 | Dokumentēts Nila lēmums; nav kombinēt ar Stripe kuponu |
| Piepirkuma Stripe sesija | `app/api/checkout/upsell/route.ts:42-75` | `chargeCents` no krātuves `found.offer`, ne no body | P2 | Webhookā salīdzināt `amount_total` ar `offer.chargeCents` |
| Piepirkuma webhook | `lib/order-upsell-fulfill.ts:16-48` | Token/kind; **nav** summas pārbaudes | P2 | Noraidīt apmaksu, ja `session.amount_total !== offer.chargeCents` |
| Manuālā pasūtījuma cena | `app/api/admin/manual-orders/checkout/route.ts:79-110` | Admin sesija + `parseManualOrderPaymentInput` (min 1,00 €) | P3 | Operacionāla atbildība |
| Manuālā pasūtījuma webhook | `lib/manual-order-fulfill.ts:27-34,56-59` | Ieraksta `amount_total` no Stripe; **nav** atteikuma pie mismatches | P2 | Pirms `apply` salīdzināt ar sagaidāmo `rec.amountTotal` |
| Client link checkout | `app/api/client-link/checkout/route.ts:85-90` | `amountCents: record.amountCents` | P3 | Body nevar mainīt summu |
| Business link checkout | `app/api/business-link/checkout/route.ts` (sk. `lib/business-link-routes.test.ts:109-119`) | Fiksēts 69,99 € | P3 | Jau testēts pret klienta `amountCents` |
| B2B maka pirkums | `app/api/partner/wallet/purchase/route.ts:82-90` | `resolveB2bWalletPrice` partnera datos | P3 | Body nesatur `priceCents` |
| B2B maka papildināšana | `app/api/checkout/partner/topup/route.ts:47-70` | `isValidB2bWalletTopupCents` (500-1 000 000); summa no klienta **apzināti** | P3 | Brīvas summas papildināšana - nav atlaižu kombinācijas |
| B2B individuālā cena | `lib/b2b-wallet.ts:128-136` | `Math.min(override, defaultCents)` - ne augstāk par katalogu | P3 | Atlaide tikai uz leju |
| B2B vecais kredīts | `lib/b2b-partner-credits.ts:52-54`, `app/api/partner/orders/route.ts:44+` | Noraksta serverī; termiņš lotā netiek piemērots | P2 | Produkts: vai ieslēgt `expiresAt` / migrēt uz maku |
| B2B kredītu paku pirkums | `app/api/checkout/partner/route.ts:15-20` | Slēgts (410) | P3 | - |
| Stripe promo kodi | (nav implementācijas) | - | P3 | Ja pievienos: tikai serverī, bez kombinācijas ar `price_data` akcijām |
| Meta InitiateCheckout vērtība | `lib/meta-capi.ts:358+` | `resolveInitiateCheckoutValueEur(session.amount_total, fallback)` | P3 | Fallback tikai, ja Stripe atgriež null |
| Noapaļošana upsell | `lib/order-upsell.ts:58-61` | `roundUpsellChargeTo99` uz leju līdz X,99 | P3 | Summas < 1 € paliek kā ir |
| Manuālā summa min/max | `lib/manual-order-payment.ts:13-14,54-66` | 1,00-5 000,00 €; 0 un negatīvas noraidītas | P3 | - |
| Env slēdzis akcijām | `layout.tsx` + checkout: `PROMO_BF_ENABLED` | UI un maksājums: laiks **vienmēr** serverī/konfigā | P3 | Pēc sezonas var izslēgt env (laiks tāpat beidz akciju) |

## Secinājumi pa smagumu

### P1

Nav konstatēts ceļš, kā publiskais klients bez Stripe sesijas manipulācijas iegūtu zemāku **kataloga** cenu, ja checkout iziet caur esošajiem API (cena tiek veidota serverī).

### P2

1. Piepirkuma webhook nevalidē faktisko Stripe summu pret saglabāto `chargeCents`.
2. Manuālā pasūtījuma webhook pieņem jebkuru `amount_total` un atjaunina ierakstu (risks, ja admin atstāj veco Checkout sesiju ar citu summu).
3. B2B kredītu `expiresAt` netiek piemērots - “bonuss” no pagātnes bez termiņa ierobežojuma.

### P3

1. Nav Stripe coupon/promo code ceļa - nākotnes funkcionalitātei vajadzēs atsevišķu dizainu.
2. `PROMO_BF_ENABLED` jāizslēdz manuāli pēc sezonas (laika logs tomēr pasargā).
3. UI akcijas pazūd ar līdz 60 s aizturi pēc beigām (tikai vizuāli).
4. B2B topup summa brīvi no klienta - paredzēts, ne atlaide.

## Saistītie testi

- `lib/discounts-promos-audit.test.ts` (šis audits + `PROMO_KNOWN_DEBT_COUNT`)
- Esošie: `lib/promo/black-friday*.test.ts`, `lib/test-pricing-checkout-route.test.ts`, `lib/order-upsell*.test.ts`, `lib/business-link-routes.test.ts`, `lib/manual-order-payment.test.ts`