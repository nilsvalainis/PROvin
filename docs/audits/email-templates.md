# E-pasta veidņu audits (transakciju e-pasti)

Datums: 2025-12-04. Solis 1: inventārs un atradumi. **Kods šajā solī netika labots.**

## Apjoms

- SMTP izeja: `lib/email/send-transactional.ts` (`sendSmtpMail`), admin testa sūtījums `lib/messages/send-template-test-email.ts`.
- HTML makets: `lib/email/html-templates.ts`, `lib/email/email-layout.ts`.
- Teksti no reģistra: `lib/messages/registry-data.ts`, `render-template.ts`, `resolve-message.ts`, `localized-templates.ts` (EN/RU/DE).
- Atsevišķi veidotāji: dīlera sūtīšana, izsoļu arhīvs, B2B maks, neapmaksāta atgādinājums, klienta saite, upsell, rīta kopsavilkums, IRISS staff u.c. (sk. inventāru).

## Inventārs (izejošie e-pasti)

| Kanāls | Temats / teksts | HTML | Funkcija | Galvenais avots |
|--------|-----------------|------|----------|-----------------|
| Admin | jā | jā | `sendAdminNewOrderNotificationEmail` | `send-transactional.ts` |
| Admin | jā | jā | `sendAdminB2bCreditOrdersEmail` | `send-transactional.ts` |
| Admin | jā | jā | `sendAdminDealerDataAlertEmail` | `send-transactional.ts` |
| Admin | jā | jā | `sendAdminAuditSlaWarningEmail` | `send-transactional.ts` |
| Admin | jā | jā | `sendAdminBusinessPogaDigestEmail` | `business-poga-digest.ts` + `send-transactional.ts` |
| Admin | jā | jā | `sendAdminIrissOfferDecisionEmail` | `iriss-offer-notify-shared.ts` |
| Admin | jā | jā | `sendAdminIrissOfferQuestionEmail` | `iriss-offer-notify-shared.ts` |
| Admin | jā | jā | `sendAdminNewPartnerNotificationEmail` | `send-transactional.ts` |
| Admin | jā | jā | `trySendAdminPartnerLeadEmail` | `send-transactional.ts` |
| Admin | jā | jā | `sendProvinSelectConsultationLeadEmail` | `send-transactional.ts` |
| Admin | jā | jā | `sendListingPeekLeadEmail` | `send-transactional.ts` |
| Admin | jā | jā | `sendMorningSummaryEmail` | `admin-morning-summary-email.ts` |
| Klients | jā | jā | `sendPaymentConfirmationEmail` | reģistrs / `paymentConfirmationHtml` |
| Klients | jā | jā | `sendReportReadyEmail` | reģistrs / `auditCompletedEmailHtml` |
| Klients | jā | jā | `sendDealerDataOperatorEmail` | operators / `dealerDataOperatorMessageEmailHtml` |
| Klients | jā | jā | `sendDealerDataRefundEmail` | `dealer-data-client-email.ts` |
| Klients | jā | jā | `sendListingPeekCustomerCommentEmail` | reģistrs / `listingPeekCustomerCommentHtml` |
| Klients | jā | jā | `sendUnpaidOrderReminderEmail` | `admin-unpaid-reminder-mail.ts` |
| Klients | jā | jā | `trySendReviewAskEmail` | `review-ask.ts` + `reviewAskEmailHtml` |
| Klients | jā | jā | `trySendAuctionArchiveClientEmail` | `auction-archive-email.ts` |
| B2B partneris | jā | jā | `sendPartnerVerifyEmail` | reģistrs + dublēts copy `send-transactional.ts` |
| B2B partneris | jā | jā | `sendPartnerPasswordResetEmail` | reģistrs + dublēts copy |
| B2B partneris | jā | jā | `sendB2bWalletRefundEmail` | `b2b-wallet-refund-email.ts` |
| B2B partneris | jā | jā | `sendB2bWalletTopupInvoiceEmail` | `b2b-topup-invoice.ts` |
| DZA (bez PROVIN zīmola) | jā | jā | `sendPlainBrandlessEmail` | `dealer-check-report.ts` (`dealerCheckDzaEmailHtml`) |
| IRISS staff | jā | jā | `sendStaffInviteEmail` | `send-transactional.ts` + `staffInviteEmailHtml` |
| Automātika (Īsceļi) | jā | tukšs | `sendCsddSmsTriggerEmail` | tikai `text` |
| Admin tests | jā | jā | `sendTemplateTestEmail` | `message-templates/.../test` API |

Papildu **teksta** ģenerētāji bez tieša SMTP (nonāk operatora dialogā vai citā ceļā): `buildDealerSendMessage`, `buildAuctionArchiveSendMessage`, `buildClientLinkEmailCopy`, `buildUpsellDraft`, `buildManualOrderPaidEmail`, `buildMorningSummaryEmail`, `renderB2bTopupInvoiceEmail`, u.c.

## Atradumu tabula

| ID | Fails / mezgls | Problēma | Risks | Statuss |
|----|----------------|----------|-------|---------|
| EML-001 | `lib/email/mail-config.ts` (`getSiteOrigin`) | Ja nav `NEXT_PUBLIC_SITE_URL`, admin saites e-pastos var būt `https://<vercel-preview>.vercel.app` vai `http://localhost:3000`. | Klientam/adminam nepareiza saite uz adminu vai lapu. | lēmums Nils |
| EML-002 | `send-transactional.ts` (`sendReportReadyEmail` ar `custom`) | Operatora temats tikai `trim()`, bez `slice(0, 180)` un bez `\r`/`\n` noņemšanas (atšķirībā no `sendDealerDataOperatorEmail`). | Garš temats vai header injekcija caur adminu. | lēmums Claude |
| EML-003 | `dealer-check-platform.ts`, `admin-dealer-refund-submit.ts`, `audits-send-message.ts` u.c. | Daļa ceļu griež tematu pie 180; daļa nē. Nav vienotas `sanitizeEmailSubject()`. | Neprognozējams temats SMTP/RFC pusē. | lēmums Claude |
| EML-004 | `lib/messages/email-html-from-template.ts` | Ja Blob šablons satur TipTap rich HTML (`shouldUseRichEmailHtml`), tas nonāk e-pastā ar stiliem, **bez** pilnas HTML sanitizācijas (nav `esc` satura tagiem). | Teorētisks XSS/HTML injekcija, ja adminā nonāk ļaunprātīgs markup. | lēmums Claude |
| EML-005 | `registry-data.ts` | Paralēli ID: `email.dealer.*` un `email.dealer_send.*`; atmaksa arī `buildDealerNoDataEmailDraft` / `buildDealerCancelledEmailDraft`. | Dubulta uzturēšana, admin labo vienu, automātika lieto otru. | lēmums Claude |
| EML-006 | `send-transactional.ts` (`sendPartnerVerifyEmail`, `sendPartnerPasswordResetEmail`) | Tematos un `lead` tekstos hardkodēts **PROVIN.LV**; reģistrā ir atsevišķi šabloni, bet fallback dublē kodu. | B2B noteikums «tikai PROVIN bez .LV» tiek pārkāpts partnera e-pastos. | lēmums Nils |
| EML-007 | `shared-blocks.ts` / `applyB2bSignature` | Audita kritērijs «Nils / Nils / IRISS» klientiem; kods 25.11+ likumā **bez vārda**, paraksts `Ar cieņu,\nPROVIN.LV` (B2C) vai `PROVIN` (B2B). | Neatbilstības starp audit spec un produkta lēmumu. | lēmums Nils |
| EML-008 | `dealer-check-report.ts` (`DEALER_CHECK_DZA_FROM_NAME`) | Dzintarzeme šablons parakstā «Nils Valainis», ne PROVIN un ne vienots «Nils» formāts. | Pareiza zīmolu atdalīšana, bet nav vienota paraksta politika starp kanāliem. | lēmums Nils |
| EML-009 | `send-transactional.ts` (`sendCsddSmsTriggerEmail`) | `html: ""` (tikai plain text). | Daži klienti rāda tukšu HTML daļu; Īsceļiem var būt apzināti. | lēmums Nils |
| EML-010 | `auction-archive-offer-service.ts` | Preview attēlu URL `${origin}${path}` - tas pats `getSiteOrigin` risks kā EML-001. | Saites e-pastā uz preview hostu. | lēmums Nils |
| EML-011 | `render-template.ts` | Mainīgie `{{x}}` aizvieto bez HTML escape (pareizi plain text; HTML ģenerē atsevišķi). | Ja kāds šablonu liktu HTML ceļā bez `esc`, var būt injekcija. | lēmums Claude |
| EML-012 | `dealer-check-report.ts` | `dealerCheckMentionsProvin()` aizsargā DZA tekstu, bet nav automātiskas pārbaudes pirms sūtīšanas API slānī. | Cilvēka kļūda var ielikt PROVIN DZA vēstulē. | lēmums Claude |
| EML-013 | `send-transactional.ts` (admin lead e-pasti) | Formas lauki `name`, `message`, `listingUrl` HTML daļā caur `escHtmlMail`; plain text bez escape (ok). | Droši HTML; plain tekstā joprojām jāuzrauga header lauki. | droši |
| EML-014 | `listingPeekCustomerCommentEmail` | Ja `getSiteOrigin` ir localhost, CTA aizvieto ar `https://provin.lv/?plan=audits#home-hero`. | Absolūta publiska saite klientam. | droši |
| EML-015 | `email-layout.ts` | E-pasta ikonas tikai `https://www.provin.lv/email/*.png`. | Nav relatīvu asset ceļu. | droši |
| EML-016 | `send-transactional.ts` (vairums funkciju) | Katram klienta/admin e-pastam ir gan `text`, gan `html` (izņ. EML-009). | Plain-text alternatīva pastāv. | droši |
| EML-017 | `applyB2bSignature` + B2B `from` | B2B klientu ceļos paraksts un sūtītājs bez `.LV` / bez IRISS. | Zīmolu nodalīšana B2C vs B2B. | droši |
| EML-018 | `staffInviteEmail` / `sendStaffInviteEmail` | IRISS iekšējais staff; PROVIN branding netiek lietots; «Nils» kontekstā uzaicinājumam. | Atbilst IRISS kanālam, nav jauc ar PROVIN klientiem. | droši |
| EML-019 | `email-i18n-audit.test.ts`, `remaining-emails-i18n.test.ts` u.c. | Regresijas testi: valoda, bez LV noplūdes, bez `—`/`–`, B2B paraksts. | Segums daudziem, bet ne visiem EML-001..012. | droši |
| EML-020 | `send-transactional.ts` | `Auto-Submitted: auto-generated` (neapmaksātajam atgādinājumam `no`). | RFC 3834 atbilstība. | droši |
| EML-021 | `dealerDataOperatorMessageEmailHtml` | Operatora teksts `esc()` / `linkifyEscaped`; sludinājuma komentārs escapots. | Lietotāja ievade HTML body. | droši |
| EML-022 | `OrderEmailPayload` admin plain | Trūkstošie lauki `?? "-"` admin paziņojumā. | Nav `undefined` tekstā admin e-pastā. | droši |

## Piezīmes

- Klientu paraksts produkcijā: **PROVIN.LV** (B2C) / **PROVIN** (B2B), bez personas vārda (apzināts produkta lēmums; sk. EML-007).
- Garās domuzīmes klientu tekstos: esoši testi meklē `—` un `–`; jaunajos šablonos turpināt tikai ASCII `-`.
- Solis 2 (vēlāk): implementēt `it.todo` punktus `lib/email-templates-audit.test.ts`, labojumi atsevišķos PR.