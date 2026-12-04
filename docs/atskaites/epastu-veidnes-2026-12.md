# Klientu un partneru e-pastu veidņu audits (2026-12)

Apjoms: `lib/email/**`, `lib/email/send-transactional.ts`, `lib/messages/**` (e-pasta kanāls), `lib/dealer-data-client-email.ts`, `lib/client-link.ts`, `lib/admin-unpaid-reminder-copy.ts`, `lib/email/auction-archive-email.ts`, admin API maršruti, kas izsauc sūtīšanu. Transports: nodemailer + Google Workspace SMTP (`SMTP_USER` / `SMTP_PASS`). Nav merge, nav deploy, nav reālu sūtījumu.

## Kopsavilkums

- **Tehniski labots šajā zarā:** klientu saites bez localhost (`getPublicSiteOriginForEmail`), drošas pogas/saites (`emailSafeHref`), CSDD SMS trigerim pievienots minimāls HTML blakus `text/plain`, jauni invariantu testi `lib/email/epastu-veidnes-audit.test.ts`.
- **Kopumā:** HTML veidnes escapo operatora un klienta laukus, absolūtas saites dominē; garās Unicode svītras klientu tekstos nav. Atlikušie punkti lielākoties ir **ieteikumi** (tonis, zīmols, subject garums), ne kļūdas.

Smaguma skala: **kritiska** | **augsta** | **vidēja** | **zema** | **ieteikums**

---

## 1. Klientu (B2C) transakciju e-pasti

| Veidne | Avots (fails:rinda) | Problēma | Smagums |
|--------|---------------------|----------|---------|
| Maksājums saņemts | `lib/email/send-transactional.ts` (`sendPaymentConfirmationEmail`) + `paymentConfirmationHtml` | Valoda: Stripe `locale` → LV rediģējamā veidne vai `paymentConfirmationCopy` (EN/DE/RU). Summa: `formatEmailAmountEur` → `69,99 €`. Paraksts caur kājeni PROVIN.LV (variants A). **Labots:** rēķina saite vairs nevar būt `javascript:` pogā (`emailSafeHref`). | ieteikums: Production Vercel env `NEXT_PUBLIC_SITE_URL` obligāts (sk. 7. punkts) |
| Atskaite gatava (AUDITS / MINI / dīlera dati) | `sendReportReadyEmail` + `auditCompletedEmailHtml` / `dealerDataOperatorMessageEmailHtml` | Valoda: `ClientReportLang`; B2B bez .LV. Produkts dīlerim: «Oficiālā dīlera dati». `text` + `html` vienmēr. Subject: `buildReportReadySubject` / rediģēts (≤180 sūtīšanā). | ieteikums: pārāk garu rediģētu subject QA pirms sūtīšanas |
| Dīlera «Sūtīt klientam» / atmaksa / operatora ziņa | `sendDealerDataOperatorEmail`, `sendDealerDataRefundEmail` | Escaping: `dealerDataOperatorMessageEmailHtml`. Atmaksas summa noklusējums `24,99 €`. Paraksts B2B → `applyB2bSignature` (PROVIN). | ieteikums: gramatika statusa kartē «Oficiālā dīlera dati» vs gramatika teikumos «oficiālā dīlera dati» - apzināti atšķirīgi |
| Neapmaksāta atgādinājums | `sendUnpaidOrderReminderEmail` + `email.unpaid_reminder` | `text` + vienkāršs HTML (`unpaidReminderEmailHtml`). Tēmā viduspunkts `·`, ne em dash. Paraksts PROVIN.LV. | ieteikums: personīgais tonis - neatbilst citu auto sūtījumu stilam (apzināts) |
| Ātrais vērtējums (klients) | `sendListingPeekCustomerCommentEmail` | **Labots:** audits CTA vienmēr ar `getPublicSiteOriginForEmail()`. Sludinājuma saite tikai ja `isValidHttpUrl`. | zema |
| Google atsauksmes lūgums | `trySendReviewAskEmail` + `reviewAskEmailHtml` | Paraksts PROVIN.LV; `greeting`/`body` escapoti. | ieteikums: paraksts nav «Nils» (apzināts zīmola e-pasts) |
| Klienta maksājuma saite | `buildClientLinkEmailCopy` (`email.client_link`) | Absolūta `maksajuma_saite`; summas formāts caur `formatClientLinkAmount`. | ieteikums |
| Izsoļu arhīvs (klientam) | `trySendAuctionArchiveClientEmail` + `auction-archive-email.ts` | LV + EN/DE/RU kopijas atsevišķā modulī; km ar atstarpi; bez garajām svītrām (testi). | ieteikums |
| Bezmaksas audits / testa cenu e-pasts | `lib/test-pricing-checkout-email.ts` (ja ieslēgts) | Iekšējs produkta tests, ne masveida sūtīšana. | zema |
| Dīlera pārbaude (Dzintarzeme Auto zīmols) | `sendPlainBrandlessEmail` (`dealer-check-platform.ts`) | Bez PROVIN veidnes; from vārds no `fromName`. Nav PROVIN paraksta. | ieteikums: blakus PROVIN plūsmai - apzināti atsevišķi zīmoli |

---

## 2. B2B partneru e-pasti

| Veidne | Avots | Problēma | Smagums |
|--------|-------|----------|---------|
| Partnera e-pasta apstiprinājums | `sendPartnerVerifyEmail` | Tēma un teksti LV/EN/DE/RU; subject satur **PROVIN.LV** (partneru portāls). HTML: `partnerVerifyEmailHtml`. | **ieteikums:** iekšējā politika «B2B tikai PROVIN bez .LV» šeit attiecas uz From/parakstu atskaitēs, bet subject joprojām ir PROVIN.LV (domēna atpazīstamība) |
| Paroles atjaunošana | `sendPartnerPasswordResetEmail` | Kā augstāk. | ieteikums |
| Maka papildināšanas rēķins | `sendB2bWalletTopupInvoiceEmail` + `b2bProvinEmailHtml` | From `getB2bMailFromAddress()` → «PROVIN»; bez .LV kājenē. | atbilst |
| Maka atmaksa (dīlera dati nav) | `sendB2bWalletRefundEmail` | Tas pats B2B HTML rāmis. | atbilst |
| B2B atskaite / diskrētā sūtīšana | `sendReportReadyEmail` (`b2bClient: true`) | Paraksts tikai PROVIN. | atbilst |

---

## 3. Iekšējie / operatora e-pasti (nav klientu zīmola)

| Veidne | Avots | Problēma | Smagums |
|--------|-------|----------|---------|
| Jauns Stripe pasūtījums | `sendAdminNewOrderNotificationEmail` | Admin HTML, bez PROVIN klienta kājenes. `text` + `html`. | zema |
| B2B kredīta pasūtījumi | `sendAdminB2bCreditOrdersEmail` | Saite uz `${origin}/admin/orders/...` - absolūta, ja `getSiteOrigin` ir pareizs. | vidēja, ja env bez `NEXT_PUBLIC_SITE_URL` (admin atvērt no preview URL) |
| Dīlera ielādes trauksme | `sendAdminDealerDataAlertEmail` | Kā augstāk admin saites. | vidēja |
| Audita SLA 3 h | `sendAdminAuditSlaWarningEmail` | `adminAuditSlaWarningHtml` + CTA. | zema |
| Business poga kopsavilkums | `sendAdminBusinessPogaDigestEmail` | `businessPogaDigestHtml` / rīta kopsavilkums. | zema |
| Rīta kopsavilkums (cron) | `sendMorningSummaryEmail` | `morningSummaryEmailHtml`. | zema |
| Jauns B2B partneris / cenu pieteikums | `sendAdminNewPartnerNotificationEmail`, `trySendAdminPartnerLeadEmail` | Reply-To uz partneri. | zema |
| IRISS piedāvājuma lēmums / jautājums | `sendAdminIrissOfferDecisionEmail`, `sendAdminIrissOfferQuestionEmail` | Tikai uz admin; IRISS konteksts, ne PROVIN klients. | zema |
| Ātrā vērtējuma pieteikums | `sendListingPeekLeadEmail` | Inline HTML ar `escHtmlMail` ievadei. | atbilst |
| PROVIN SELECT pieteikums | `sendProvinSelectConsultationLeadEmail` | Escaping `escHtmlMail`. | atbilst |
| IRISS staff uzaicinājums | `sendStaffInviteEmail` + `staffInviteEmailHtml` | Paraksts «Nils» tekstā; IRISS zīmols. | atbilst |
| CSDD SMS trigeris (iPhone) | `sendCsddSmsTriggerEmail` | Tikai `text` + tagad minimāls `html` (`<pre>`). Temats fiksēts `PROVIN CSDD SMS`. | **labots** |

---

## 4. Rediģējamas veidnes (`lib/messages/registry-data.ts`)

| ID | Kanāls | Valoda | Piezīmes |
|----|--------|--------|----------|
| `email.payment_confirmation` | e-pasts | LV (admin) | Ārzemju: hardcoded `paymentConfirmationCopy` |
| `email.report_ready.{audits,mini,dealer}` | e-pasts | LV | Ārzemju: `auditCompletedEmailHtml` / report-ready-copy |
| `email.dealer.{ready_pdf,no_data,cancelled}` | e-pasts | LV | B2B/valoda: `dealer-data-client-email.ts` |
| `email.dealer_send.*` | e-pasts/WA | visas | `buildDealerSendMessage` (nav atsevišķs SMTP, bet kopīgs teksts) |
| `email.listing_peek` | e-pasts | LV | HTML: `listingPeekCustomerCommentHtml` |
| `email.client_link` | e-pasts | LV + i18n | `client-link.ts` |
| `email.unpaid_reminder` | e-pasts | LV | `admin-unpaid-reminder-copy.ts` |
| `email.partner_verify.*` / `email.partner_password_reset` | e-pasts | lv/en/de/ru | Partneru portāls |
| `email.upsell.*` | e-pasts | LV | Upsell teksti |

**Ieteikums:** periodiski pārbaudīt adminā saglabātos pārrakstus uz garām svītrām vai relatīvām saitēm (validācija UI līmenī).

---

## 5. Saites un domēns

| Punkts | Stāvoklis |
|--------|-----------|
| Absolūtas `https://` saites klientiem | Pietiekami: `www.provin.lv`, `provin.lv`, `g.page`, sludinājumi no avota |
| `localhost` / `127.0.0.1` klientu e-pastos | **Labots** caur `getPublicSiteOriginForEmail()` maksājuma rēķinam un listing peek CTA |
| Vercel preview (`*.vercel.app`) kā `getSiteOrigin()` | Joprojām iespējams, ja nav `NEXT_PUBLIC_SITE_URL` | **augsta** (ieteikums: Production env obligāts) |
| Relatīvas `/admin/...` saites | Tikai admin e-pastos ar `getSiteOrigin()` prefiksu - OK |
| E-pasta ikonas | `https://www.provin.lv/email/*.png` (`email-layout.ts`) |
| B2B / juridiskās saites kājenē | `clientEmailContractLinks(lang)` → `https://www.provin.lv/{lang}/...` |

---

## 6. Paraksti un brendings

| Joma | Gaidīts | Faktiski |
|------|---------|----------|
| PROVIN B2C | PROVIN.LV, jautājumu rinda, variants A kājene | Atbilst `emailDocument` + `client-email-contact.ts` |
| PROVIN B2C personīgais paraksts «Nils» | Atsevišķos personīgos e-pastos | Masveida veidnēs zīmols PROVIN.LV, ne Nils (apzināts) |
| IRISS staff | Nils | `staffInviteEmailHtml` |
| B2B klienta atskaite | tikai «PROVIN» | `b2bClient`, `getB2bMailFromAddress` |
| B2B partneru verifikācija | PROVIN.LV domēns subject | Atšķiras no B2B atskaišu paraksta - ieteikums neapvienot bez Nila lēmuma |
| SIA ĪRISS / Dzintarzeme PROVIN e-pastos | nedrīkst | Nav konstatēts PROVIN klienta HTML (izņēmums: atsevišķs brandless DZA kanāls) |

---

## 7. Formāti un drošība

| Kontrole | Rezultāts |
|----------|-----------|
| Summas `69,99 €` | `formatEmailAmountEur`, auction/offers `&nbsp;€` HTML |
| Tikai km (ne mi) | Izsoļu arhīvā «km»; citur nobraukums no datiem |
| Garās svītras `—` / `–` | Klientu izejās nav (`public-copy-dashes.test.ts`, e-pasta testi) |
| Lietotāja ievade HTML | Escaping `esc` / `escHtml` / `escHtmlMail`; **labots:** `emailSafeHref` blokē `javascript:`/`data:` pogās |
| `text/plain` | Visi `sendSmtpMail` ar `text` + `html`, izņemot agrāk tukšu CSDD HTML (**labots**) |
| Subject garums | Operatora sūtījumos `.slice(0, 180)`; citur parasti < 100 rakstzīmes |

---

## 8. API maršruti (sūtīšana)

`app/api/webhooks/stripe/route.ts` (maksājums, B2B rēķins), `app/api/listing-peek/route.ts`, `app/api/partner/lead/route.ts`, `app/api/provin-select-consultation/route.ts`, `app/api/admin/notify-report-ready`, `app/api/admin/dealer-data/*`, `app/api/admin/unpaid-orders/*/remind`, `app/api/admin/order-client-marks` (review ask), `app/api/admin/auction-archive-*`, `app/api/cron/morning-summary`, `app/api/admin/ecsdd/paid/auto-send`, staff invite API. Visi caur mock/Workspace SMTP testu līmenī - šajā auditā netika sūtīti.

---

## 9. Veiktās izmaiņas (tikai tehniskas)

1. `lib/email/mail-config.ts` - `getPublicSiteOriginForEmail()`
2. `lib/email/email-layout.ts` - `emailSafeHref`, pogas/saites
3. `lib/email/send-transactional.ts` - maksājuma un listing peek izcelsme; CSDD HTML
4. `lib/email/epastu-veidnes-audit.test.ts` - galveno veidņu invarianti
5. Šī atskaite

---

## 10. Ieteicamie nākamie soļi (bez koda šajā zarā)

- Pārliecināties, ka **Production** `NEXT_PUBLIC_SITE_URL=https://www.provin.lv` (Stripe, rēķini, admin saites).
- Vienot B2B partneru subject `PROVIN.LV` vs atskaites `PROVIN` - tikai pēc Nila mārketinga lēmuma.
- Periodisks admin veidņu pārlasījums (garās svītras, relatīvas saites).

---

*Audits: 2026-12-04. Zars: `cursor/epastu-veidnes-audits-397d`.*