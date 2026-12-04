# Lietotāja ievades parsēšana un normalizācija (PROVIN / IRISS)

**1. solis:** inventārs un risku reģistrs. Produkta koda uzvedība šajā PR **nav mainīta**.

**Tvērums:** `components/`, `app/`, `lib/` (bez PDF ģenerēšanas labojumiem).

**Kritēriji (audita kolonna K):**

| K | Jautājums |
|---|-----------|
| K1 | `parseFloat` / `Number` uz LV formāta (`"12,5"` → `12` vai `NaN`) |
| K2 | Neesoši kalendāra datumi (`31.02.`) pieņemti vai nobīdīti |
| K3 | Laika josla datumam bez laika (`UTC` pusnakts vs Rīga) |
| K4 | Dažāda normalizācija vienam laukam (klients vs serveris) |
| K5 | Kļūdas ziņa nav latviski vai nav vispār |
| K6 | Ielīmēšana ar atstarpēm / neredzamām rakstzīmēm (NBSP, zero-width) |
| K7 | Negatīvas vai nereāli lielas vērtības |

**Prioritātes:** P1 = datu kļūda vai naudas/nobraukuma risks; P2 = nekonsistence vai admin/B2B; P3 = dokumentācija / nākotnes lauki.

---

## Esošie labie palīgi (turpināt lietot)

| Modulis | Lauki | Piezīmes |
|---------|-------|----------|
| `lib/order-field-validation.ts` | VIN, numurzīme, e-pasts, tālrunis, sludinājuma URL | Checkout UI + API kopīgs kanons; VIN noņem NBSP/FEFF |
| `lib/clean-date-str.ts` | `DD.MM.YYYY`, `YYYY-MM-DD`, `00.` → `01.` | `parseDotOrIsoDateToMs` UTC; kanons nobraukuma datumiem |
| `lib/unified-mileage.ts` | `parseMileageDateForSort`, `parseOdometerKm` | km: tikai cipari, 100–2 000 000 |
| `lib/iriss-autoparks-v2-format.ts` | `parseEurInput`, `parseNumberFieldInput` | LV tūkstoši (`17.900`), `€`, km suffix |
| `lib/currency-eur-convert.ts` | `parseAmountBounds`, `parseNumberToken` | Teksta summas, NBSP/narrow space |
| `lib/iriss-phone-normalize.ts` | `inspectIrissPhone` | IRISS: `+371` LV 8 cipariem |
| `lib/b2b-company-verify.ts` | `digitsOnlyReg`, `parseVatHint` | UR/VIES: `LV` + 11 cipari |
| `lib/date-ymd-lv.ts` | `formatYmdLv` | `type="date"` → attēlojums `DD.MM.YYYY` |
| `lib/iriss-pavadzimes-countdown.ts` | `parseLvTransitPlate` | Tranzīts `A123-4` (≠ reģ. numurzīme) |

---

## Inventārs un atradumi

### Datums

| ID | Vieta | K | P | Apraksts |
|----|-------|---|---|----------|
| DEBT-001 | `lib/clean-date-str.ts:42-50` | K2 | P1 | `31.02.2024` → `Date.UTC` nobīda uz nākamo mēnesi (piem. `02.03.2024`), nevis noraida |
| DEBT-002 | `lib/quick-eval-cards.ts:46-53` | K2,K4 | P2 | `parseDateLoose` dublē datumu bez `cleanDateStr`, bez diapazona pārbaudes; `31.02` arī nobīda |
| DEBT-003 | `components/admin/IrissOrderRoom.tsx:821` u.c. | K3 | P2 | Daudz `type="date"` (`YYYY-MM-DD`); ja kādā vietā `new Date(iso)` bez UTC, Rīgā var nobīdīt dienu |
| DEBT-004 | `components/b2b/B2bPartnerArchive.tsx:186,197` | K3 | P3 | B2B arhīva filtri: native date, nav kopīga parse helper |

### Summa / cena (EUR)

| ID | Vieta | K | P | Apraksts |
|----|-------|---|---|----------|
| DEBT-005 | `components/admin/iriss-logistika/IrissLogistikaNewPurchase.tsx:166` | K1 | P1 | `parseFloat(price.replace(",", "."))` - `12.500` LV = 12.5 EUR, ne 12 500; `12,5` ok |
| DEBT-006 | `components/admin/AdminOrdersTable.tsx:302-305` | K1 | P2 | Manuāla EUR→centi: tikai viena komata aizstāde, bez tūkstošu |
| DEBT-007 | `lib/dealer-data-job.ts:348-350` | K1 | P2 | `centsFromEur`: `replace(",", ".")` + strip; vāja LV tūkstošu formā |
| DEBT-008 | `lib/pkd-commission-invoice-pdf.ts:171` | K1 | P3 | Tiešs `parseFloat` bez LV normalizācijas |
| DEBT-009 | `app/api/admin/izmaksas/route.ts:28` | K1 | P2 | Tā pati komata aizstāde kā admin tabulā |

**Pozitīvs paraugs:** `lib/iriss-autoparks-v2-format.ts:55-63` (`parseEurInput`), `lib/currency-eur-convert.ts:142-157`.

### Nobraukums (km)

| ID | Vieta | K | P | Apraksts |
|----|-------|---|---|----------|
| DEBT-010 | `components/admin/iriss-logistika/IrissLogistikaNewPurchase.tsx:167` | K4 | P2 | `parseInt(km.replace(/\s/g,""))` bez `parseOdometerKm` robežām |
| DEBT-011 | `lib/dealer-check-store.ts:190-202` | K7 | P3 | `parseMileage` glabā tekstu, neskanē diapazonu |
| DEBT-012 | `components/admin/iriss-piedavajumi/PiedavajumsDetail.tsx:767` | K4,K5 | P3 | `inputMode=numeric` mileageKm bez lokāla parse (atkarīgs no API) |

**Pozitīvs paraugs:** `lib/unified-mileage.ts:301-306` (`parseOdometerKm`).

### Tālrunis

| ID | Vieta | K | P | Apraksts |
|----|-------|---|---|----------|
| DEBT-013 | `lib/order-field-validation.ts:164-167` vs `lib/iriss-phone-normalize.ts:15-54` | K4 | P1 | Pasūtījums: tikai ciparu garums 8–15; IRISS: `+371` prefikss. Tas pats numurs var iziet checkout, bet brīdināt IRISS |
| DEBT-014 | `lib/admin-whatsapp-phone.ts:6-23` | K4 | P2 | Trešā līdzīga LV loģika (WhatsApp) |
| DEBT-015 | `lib/meta-capi.ts:125-136` | K4 | P3 | Servera E.164 hash; atšķiras no checkout glabāšanas |

### Reģ. nr. / PVN

| ID | Vieta | K | P | Apraksts |
|----|-------|---|---|----------|
| DEBT-016 | `components/business-link/BusinessLinkForm.tsx:185`, `lib/business-link.ts:258` | K4,K5 | P2 | `companyReg.trim()`; nav `digitsOnlyReg` / LV formāta |
| DEBT-017 | `lib/invoice-buyer.ts:22-36` | K4 | P2 | Rēķina pircējs: clip + trim, bez validācijas |
| DEBT-018 | `components/b2b/B2bPartnerQuoteDialog.tsx:118` | K4 | P2 | `vatNumber` brīva forma; verify tikai `b2b-company-verify` plūsmā |

**Pozitīvs paraugs:** `lib/b2b-company-verify.ts:259-274`, `lib/b2b-partner-lead.ts:51-53`.

### IBAN

| ID | Vieta | K | P | Apraksts |
|----|-------|---|---|----------|
| DEBT-019 | (nav lietotāja lauka) `lib/iriss-contract-party.ts:27` | K5 | P3 | Statisks IBAN tekstā; MOD-97 / ievades validācija repozitorijā nav |

### Numurzīme / VIN

| ID | Vieta | K | P | Apraksts |
|----|-------|---|---|----------|
| DEBT-020 | `lib/order-field-validation.ts:16-30` | K6 | - | **Labs:** NBSP, FEFF, atstarpes; I/O/Q validācija |
| DEBT-021 | `app/api/checkout/route.ts:103,117` vs daži admin lauki | K4 | P2 | Daļa admin VIN tikai `normalizeVin`, ne `sanitizeVinInput` |

### E-pasts

| ID | Vieta | K | P | Apraksts |
|----|-------|---|---|----------|
| DEBT-022 | `lib/order-field-validation.ts:152-161` vs `lib/admin-customer-identity.ts:16-17` | K4 | P1 | Checkout: tikai `trim`; admin/B2B salīdzināšanai `toLowerCase()` - iespējami dublikāti/atslēgu šķēlumi |
| DEBT-023 | `lib/order-field-validation.ts:152` | K6 | P2 | Atstarpe `@` apkārtnē noraida; NBSP lokālajā daļā noraida; nav `toLowerCase` |

**Pozitīvs paraugs:** `components/OrderForm.tsx` + `app/api/checkout/route.ts` lieto kopīgu `getOrderContactFieldErrors`.

---

## Kopsavilkuma tabula (īsā)

| Lauks | Galvenais kanons | Bīstamākās vietas | P |
|-------|------------------|-------------------|---|
| Datums DD.MM | `clean-date-str` | `parseDateLoose`, nederīgu dienu nobīde | P1 |
| EUR | `parseEurInput` / `currency-eur-convert` | Logistika jauns pirkums, admin izmaksas | P1–P2 |
| km | `parseOdometerKm` | Logistika `parseInt`, AP2 dažādi lauki | P2 |
| Tālrunis | order + IRISS atsevišķi | 4 moduļi, atšķirīgs `+371` | P1 |
| Reģ./PVN | `b2b-company-verify` | Business link, rēķins | P2 |
| IBAN | - | Nav ievades | P3 |
| Numurzīme/VIN | `order-field-validation` | Admin paste bez sanitize | P2 |
| E-pasts | `order-field-validation` | Reģistrs vs lowercase citur | P1 |

---

## Ieteikumi (2. solim, bez šī PR kodā)

1. **Vienots `lib/user-input-normalize.ts` (vai paplašināt `order-field-validation`)** ar eksportiem: `parseLvDecimal`, `parseLvDateStrict`, `normalizeOrderEmail`, `normalizeOrderPhone` - un migrācijas saraksts pa failiem no tabulas.
2. **Datumi:** pēc `Date.UTC` pārbaudīt, vai `(d,m,y)` atgriež to pašu dienu; nederīgam atgriezt `0` / kļūdu, ne rollover. `parseDateLoose` aizvietot ar kanonu vai delegēt uz `parseDotOrIsoDateToMs`.
3. **EUR admin:** visur, kur ir `parseFloat(x.replace(",", "."))`, aizvietot ar `parseEurInput` vai `parseNumberToken`.
4. **E-pasts:** viena politika: vai nu glabāt `trim().toLowerCase()` visur checkout + Stripe, vai dokumentēt, ka reģistrs ir case-sensitive.
5. **Tālrunis:** vienots `normalizePhoneForOrder` (minimālais) + opcionāls `normalizePhoneForIriss` dokumentācijā; WhatsApp/Meta importē to pašu kodu.
6. **Reģ./PVN:** Business link un invoice buyer - vismaz `digitsOnlyReg` + garuma pārbaude pirms saglabāšanas.
7. **IBAN:** ja parādās B2B/partnera formā, MOD-97 + LV prefikss; līdz tam - nav jaunu lauku bez spec.
8. **Testi:** paplašināt `lib/user-input-parsing-audit.test.ts` - katram DEBT-* aktīvs regresijas tests pēc labojuma; `USER_INPUT_KNOWN_DEBT_COUNT` (sākotnēji 22) samazināt.

---

## Produkta lēmumi (Claude / Nils)

Skatīt `lib/user-input-parsing-audit.test.ts` sadaļu `describe("lēmumi")` - `it.todo` bez implementācijas šajā PR.

---

*Audits: 2026-12-04. Saistīts ar MK 255 lauku validāciju checkout (`lib/order-field-validation.ts`).*