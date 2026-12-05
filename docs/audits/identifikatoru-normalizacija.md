# Identifikatoru normalizācija un dublikāti (PROVIN / IRISS)

**1. solis (2026-12-04):** audits, dokumentācija un testi.

**2. solis (2026-12-04):** P1/P2 labojumi šajā pašā PR (`IDENT_NORM_KNOWN_DEBT_COUNT = 0`):

| Atrasts | Labojums |
| --- | --- |
| P1-1 listing peek VIN | `normalizeVin` `parseEntry` / `createListingPeek` |
| P1-2 dealer-check `byVin` | `lib/dealer-check-vin-index.ts` — kanoniska atslēga + lookup ar mantoto formu |
| P2-1 e-pasta atslēgas | `customerEmailKey` / `customer_email_key` checkout, operator order, client-link, paid index |
| P2-2 Stripe metadata VIN | `stripeMetadataVin` / `getOrderFieldsFromSession`, fulfillment, webhook valodai, refund |
| P2-3 dealer-check plate | `normalizePlateNumber` saglabāšanā |
| P2-4 IRISS waybill plate | `waybillPlateKey` / `waybillPlatesEqual` |

## Mērķis

Salīdzināt, kur glabāti un kā salīdzināti identifikatori: e-pasti (login, staff, B2B, klienti, pasūtījumi, Stripe metadata), VIN, valsts numurzīmes, pasūtījumu/sesiju ID, Blob/Dropbox ceļi. Meklētas lielo/mazo burtu atšķirības, trim, Unicode, VIN I/O/Q, numurzīmes ar/bez defises, rakstīšanas/lasīšanas nekonsekve, indeksu dublikāti, limitu apiešana, login uzskaitīšana.

## Smagums

| Līmenis | Nozīme |
| --- | --- |
| **P1** | Funkcionāls risks: sasaistes/salīdzināšanas kļūda, limits/dublikāti, datu šķeltuvs |
| **P2** | Nekonsekve normalizācija starp moduļiem; salīdzināšana dažviet strādā, saglabāšana citā reģistrā |
| **P3** | Tehnisks parāds, reti edge case, vai apzināts izņēmums |

## Kanons (šodien darbojas pareizi)

| Identifikators | Funkcija / vieta | Uzvedība |
| --- | --- | --- |
| VIN | `normalizeVin`, `isValidVin` (`lib/order-field-validation.ts`) | Noņem `VIN:` prefiksu, atstarpes/NBSP, `toUpperCase`; validācija bez I/O/Q |
| LV numurzīme | `normalizePlateNumber` (`lib/order-field-validation.ts`) | `trim`, `toUpperCase`, noņem atstarpes un `-` |
| Klienta e-pasts (salīdzināšanai) | `normalizeCustomerEmail` (`lib/admin-customer-identity.ts`) | `trim` + `toLowerCase` |
| Tālrunis (atslēga) | `normalizeCustomerPhoneKey` | Tikai cipari, pēdējie 8 |
| Staff e-pasts | `normalizeStaffEmail` (`lib/staff-roles.ts`) | `trim` + `toLowerCase`; login lockout pēc normalizācijas (`lib/staff-store.ts`) |
| B2B partneris | `normalizePartnerEmail` (`lib/b2b-partner-account.ts`) | `trim` + `toLowerCase`; meklēšana pēc atslēgas (`lib/b2b-partner-store.ts:151-155`) |
| B2B login rate limit | `app/api/partner/login/route.ts:47-54` | `accountKey = email.trim().toLowerCase()` |
| Neapmaksātie Stripe | `normalizeUnpaidEmail`, `unpaidGroupKey` (`lib/admin-unpaid-orders-core.ts:77-98`) | E-pasts + VIN normalizēti apvienošanai |
| Ātrais vērtējums / pasūtījums | `vehicleKey`, `pickAutoImportPeek` (`lib/quick-eval-match.ts`) | VIN/plate salīdzināšana; e-pasts caur `normalizeCustomerEmail` |
| Listing peek izveide | `createListingPeek` (`lib/listing-peek-store.ts:272`) | E-pasts normalizēts ierakstā un cooldown |
| Dīlera pārbaude indekss | `readDealerCheckByVin` (`lib/dealer-check-store.ts:344-349`) | `byVin` atslēga ar `normalizeVin` |
| IRISS tirdz. nr. | `compactDealerPlate`, `displayDealerPlate` (`lib/iriss-waybill-plates.ts`) | Atsevišķi no LV numurzīmēm (allowlist B192/B193/B762) |
| IRISS pavadzīmes create API | `normalizePlateNumber` (`lib/iriss-waybill-create.ts:290`) | Valsts numurzīme kā PROVIN kanons |
| Dropbox mapes | `orderDropboxFolderName` (`lib/order-dropbox-folder.ts:125-147`) | `normalizePlateNumber` / `normalizeVin` ceļā |
| Admin Google login | `verifyAdminGoogleIdToken` (`lib/admin-google-oidc.ts:242-243`) | **Tieša** e-pasta sakritība (bez case fold) — apzināts |

Testi: `lib/identifikatoru-normalizacija.test.ts` (esošā pareizā uzvedība + `it.todo` parādam).

---

## P1

### P1-1. Listing peek `vin` vecajos ierakstos var nesakt ar pasūtījuma VIN atslēgu

| | |
| --- | --- |
| **Vieta** | `lib/listing-peek-store.ts` ~101 (`parseEntry`), ~329 (`createListingPeek` saglabā `input.vin.trim().toUpperCase()` bez `normalizeVin`) |
| **Salīdzināšana** | `lib/quick-eval-match.ts` `vehicleKey` izmanto `normalizeVin` + noņem `-`/atstarpes |
| **Problēma** | Ja JSON/Blob ierakstā VIN ir ar iekšējām atstarpēm (`WVW ZZZ3CZE123456`), atslēga nesakrīt ar pasūtījuma VIN. Automātiskais `autoImportQuickEvalForPaidOrder` var nesanākt, lai gan e-pasts sakrīt |
| **Ieteikums** | Rakstīšanā un `parseEntry` vienmēr `normalizeVin`; vienreizēja migrācija indeksam (tikai normalizēts lauks, jauni dati neizdomā) |

### P1-2. Dīlera pārbaudes indekss `byVin`: teorētisks dubultieraksts pie mantotiem datiem

| | |
| --- | --- |
| **Vieta** | `lib/dealer-check-store.ts:357` (`index.byVin[record.vin]`), ~324 (indeksa lasīšana ar `normalizeVin`) |
| **Problēma** | Ieraksta `vin` lauks tiek normalizēts lasīšanā, bet ja mantotajā indeksā atslēga reiz saglabāta necaur `normalizeVin`, `readDealerCheckByVin` var neredzēt ierakstu, bet `writeDealerCheck` var pievienot otro atslēgu |
| **Ieteikums** | Pārrakstīt indeksu ar vienu palaidienu (tikai atslēgas); `writeDealerCheck` vienmēr lietot `normalizeVin(record.vin)` kā atslēgu |

---

## P2

### P2-1. E-pasts saglabāts “kā klients ierakstīja”, bet salīdzināšana ir lowercase

| | |
| --- | --- |
| **Vietas** | `app/api/checkout/route.ts:105-155` (`customer_email: email` pēc `trim`); `lib/create-operator-order.ts:37`; `lib/client-link.ts:255-293` (resolved `email` bez `normalizeCustomerEmail`); `lib/admin-orders.ts:219,457` (Stripe `customer_email` kā ir); `lib/admin-stripe-paid-index.ts:48` |
| **Salīdzināšana strādā** | `buildCustomerHistory`, `normalizeCustomerEmail`, `unpaidGroupKey`, admin dashboard (`emailKey` toLowerCase) |
| **Problēma** | DB/indeksā un PDF var būt `Klients@Example.com`, bet atgādinājumi un neapmaksātie lieto `klients@example.com`. Meklēšana pēc precīzas virknes adminā var šķirt vienu personu |
| **Ieteikums** | Vienots `normalizeCustomerEmail` visos **rakstīšanas** ceļos (checkout metadata opcija, draft, paid index) |

### P2-2. Stripe `metadata.vin` dažos fulfillment ceļos tikai `trim`

| | |
| --- | --- |
| **Vietas** | `lib/stripe-session.ts:214` (`getOrderFieldsFromSession`); `lib/order-upsell-fulfill.ts:53`; `lib/manual-order-fulfill.ts:80`; `lib/business-partner-sales.ts:26`; `app/api/webhooks/stripe/route.ts:249` (dažviet) |
| **Kanons** | `app/api/checkout/route.ts:103` jau `normalizeVin` pirms metadata |
| **Problēma** | Ja metadata mainīta/manuāla sesija ar atstarpēm/mazajiem burtiem, apgriezeniskā plūsma var uzrādīt atšķirīgu virkni nekā `order-plate-vin-resolve` |
| **Ieteikums** | `getOrderFieldsFromSession` un visi webhook/fulfillment lasītāji: `normalizeVin(meta('vin'))` |

### P2-3. Dīlera pārbaudes `plate` lauks: tikai `trim`, filtrs lieto `normalizePlateNumber`

| | |
| --- | --- |
| **Vieta** | `lib/dealer-check-store.ts:259` vs `lib/dealer-check-history.ts:188` |
| **Problēma** | Saglabāts `kg 982`, meklēšana ar `KG982` strādā; UI rāda nekanonisku formu |
| **Ieteikums** | `normalizePlateNumber` saglabāšanā |

### P2-4. IRISS pavadzīmju salīdzināšana: dublikāta `compact` loģika

| | |
| --- | --- |
| **Vietas** | `lib/iriss-waybill-requests-store.ts:211`, `lib/iriss-waybill-requests.ts:521` (inline `trim().toUpperCase().replace(/[\s-]/g,"")`); kanons `compactDealerPlate` (`lib/iriss-waybill-plates.ts:65`) |
| **Problēma** | Ja kāds ceļš maina regex, pending collision pārbaude var atšķirties |
| **Ieteikums** | Visur `compactDealerPlate` vai kopīga `normalizeDealerTradePlate()` |

### P2-5. Listing peek atbrīvojuma e-pasti publiskā repo

| | |
| --- | --- |
| **Vieta** | `lib/listing-peek-store.ts:69-75` |
| **Uzvedība** | Rate limit izņēmums tikai ar admin sesiju (`app/api/listing-peek/route.ts:77`) |
| **Piezīme** | Nav P1, ja API guards paliek; dokumentēts kā operātora tests |

---

## P3

### P3-1. Unicode e-pasts (NFC/NFD, IDN, homoglifi)

| | |
| --- | --- |
| **Vieta** | `isValidOrderEmail` (`lib/order-field-validation.ts:152-161`) — ASCII `@` regex |
| **Problēma** | Domēns ar punycode/garumzīmēm var būt derīgs lietotājam, bet netiek normalizēts; salīdzināšana ar `toLowerCase` nepietiek homoglifiem |
| **Ieteikums** | Produkta lēmums: vai atbalstīt tikai ASCII e-pastus (skaidri UI) vai `normalizeCustomerEmail` paplašināt ar NFC + IDN |

### P3-2. VIN ar kirilicas homoglifiem

| | |
| --- | --- |
| **Vieta** | `isValidVin` — atļautais alfabēts `[A-HJ-NPR-Z0-9]` |
| **Secinājums** | Kirilicas līdzīgie simboli **netiek** pieņemti kā derīgs VIN (drošības plus) |

### P3-3. Admin Google sesijas `email` žetonā

| | |
| --- | --- |
| **Vieta** | `lib/admin-session-token.ts:67` — `data.email === ADMIN_GOOGLE_ALLOWED_EMAIL` |
| **Secinājums** | Apzināta tieša salīdzināšana ar `info@provin.lv` |

### P3-4. Pasūtījumu sesijas ID un Blob ceļi

| | |
| --- | --- |
| **Vietas** | `dealer-data-job-store.ts`, `dealer-check-store.ts`, `listing-peeks/index.json` |
| **Secinājums** | `sessionId` / `cs_*` case-sensitive; mapju nosaukumi caur `sanitizeDropboxName` + normalizētu VIN/plate |

---

## Drošība: login uzskaitīšana

| Plūsma | Atslēga | Normalizācija |
| --- | --- | --- |
| Staff (`lib/staff-store.ts`) | `normalizeStaffEmail` | `failedLoginCount`, lockout pēc 5 mēģinājumiem |
| B2B partneris (`app/api/partner/login/route.ts`) | IP + `partner-login-acc:${email.toLowerCase()}` | Turnstile pirms limita |
| Admin Google | Nav paroles; ID token e-pasts tieši | — |
| Listing peek | IP + e-pasts/telefons (normalizēti) | 7 d cooldown kontaktam |

---

## Produkta lēmumi (nav koda šajā PR)

1. Vai **vienmēr** saglabāt klienta e-pastu lowercase (ne tikai salīdzināšanai)?
2. Vai atbalstīt **IDN / Unicode** e-pastus, vai publicēt “tikai ASCII”?
3. Vai **migrēt** listing-peek / paid index e-pastus un VIN uz kanonu?

Atzīmēts testos kā `it.todo("lēmums Claude/Nils: …")`.

---

## Nākamais solis (2. fāze, atsevišķs PR)

- Kopīga `lib/identifier-normalize.ts` (vai paplašināt `order-field-validation` + `admin-customer-identity`) un vienots izsaukums rakstīšanā.
- Migrācijas skripts (tikai normalizācija, bez satura izdomāšanas).
- Indeksu pārbaude: `dealer-check` `byVin`, listing peek `entries`.

Testu komanda: `npx vitest run lib/identifikatoru-normalizacija.test.ts`