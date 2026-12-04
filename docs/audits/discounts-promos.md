# AUDITS: atlaides, promo kodi, kampaņu cenas

Datums: 2026-12-04 (atjaunināts). Produkta izskats nemainīts.

## Kopsavilkums

- **Stripe Promotion Codes / Coupons** repozitorijā nav.
- **B2C akcijas** (`bf2026`, `dealer1999`): serveris `applyBlackFridayToCheckout` + `Europe/Riga` intervāls; checkout `POST /api/checkout/test-pricing` (tikai `dealer`).
- **Piepirkumi un manuālā apmaksa** (2026-12-04): pirms `paid` atzīmes salīdzina `session.amount_total` un `currency` ar sagaidāmo; nesakrīt - `stripePaymentReview` ierakstā, brīdinājums logā, **bez** e-pasta klientam un **bez** izpildes.
- **B2B legacy kredīti**: `expiresAt` lotos **netiek piemērots** (ietekmētu esošos partneru atlikumus) - atvērts produkta lēmums, sk. tests.

## Tabula (galvenie cenu ceļi)

| Vieta | Fails:rinda | Servera pārbaude | Risks | Statuss / ieteikums |
| --- | --- | --- | --- | --- |
| Kampaņu laiks un cenas | `lib/promo/black-friday.ts` | Rīgas TZ + `PROMO_BF_ENABLED` | P3 | Kampaņai beidzoties env var izslēgt; laiks pasargā arī ar ieslēgtu env |
| Dīlera checkout | `app/api/checkout/test-pricing/route.ts:196-204` | `Date.now()` + `applyBlackFridayToCheckout` | P3 | Klients nevar padot promo/cenu JSON |
| Piepirkuma webhook | `lib/order-upsell-fulfill.ts:44-72` | `matchStripeCheckoutPayment` vs `chargeCents` | ~~P2~~ | **Labots** - nesakrīt -> `stripePaymentReview`, status `open` |
| Manuālā apmaksa webhook | `lib/manual-order-fulfill.ts:44-67` | vs `rec.amountTotal` | ~~P2~~ | **Labots** - `mismatch_review`, bez `paidAt` |
| Summas salīdzināšana (tīra) | `lib/stripe-checkout-payment-match.ts` | EUR + centi | - | Testi: sakrīt / mazāk / valūta |
| Publiskais promo UI | `components/promo/BlackFridayPromo.tsx:36-41` | Klienta laiks, refresh 60 s | P3 | Maksājums nebalstās uz UI; pēc loga beigām ≤60 s līdz cenas pazušanai |
| BF zīmola josla | `components/promo/BlackFridayB.tsx` | Tikai `brand=black-friday` | P3 | `dealer1999` nerāda BF zīmolu; pēc 01.12 BF UI pazūd |
| B2B maka cena | `lib/b2b-wallet-purchase.ts:49` | `resolveB2bWalletPrice` | P3 | Body nesatur cenu |
| B2B topup | `app/api/checkout/partner/topup/route.ts:47-70` | Klienta summa apzināti (500-1M centi) | P3 | Nav atlaides stack |
| B2B legacy kredīti | `lib/b2b-partner-credits.ts:52-54` | `isLiveB2bCreditLot` ignorē `expiresAt` | P2 produkts | **Nav mainīts** - lēmums Claude/Nils |
| Stripe promo kodi | (nav) | - | P3 | Ja pievienos: tikai serverī |

## P2/P3 secinājumi

### P1

Nav publiska ceļa samazināt kataloga cenu bez servera aprēķinātas Stripe sesijas (esošie checkout API).

### P2 (atlikuši)

- **B2B legacy kredītu termiņš**: ieslēdzot `expiresAt`, daļa partneru zaudētu esošos kredītus - vajag migrācijas/ komunikācijas lēmumu.

### P3 (dokumentēti)

- Nav Stripe coupon ceļa.
- UI akcijas atjaunošana ~60 s (tikai vizuāli).
- `PROMO_BF_ENABLED` manuāls slēdzis (laika logs tomēr izslēdz akcijas cenu serverī).

## Testi

- `lib/discounts-promos-audit.test.ts` - `PROMO_KNOWN_DEBT_COUNT`
- `lib/stripe-checkout-payment-match.test.ts` - summas/valūtas salīdzināšana
- `lib/manual-order-payment.test.ts` - `applyManualOrderStripePayment` (sakrīt / mismatch / atkārtojums)
- Esošie BF/upsell/checkout testi