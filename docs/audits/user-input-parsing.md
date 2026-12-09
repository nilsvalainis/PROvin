# Lietotāja ievades parsēšana un normalizācija (PROVIN / IRISS)

**1. solis:** inventārs un risku reģistrs.  
**2. solis (PR #1716):** droši labojumi bez PDF koda un bez produkta izskata.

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

**Parādu skaits:** `USER_INPUT_KNOWN_DEBT_COUNT` = **15** (`lib/user-input-parsing-audit.test.ts`).

---

## Esošie labie palīgi (turpināt lietot)

| Modulis | Lauki | Piezīmes |
|---------|-------|----------|
| `lib/order-field-validation.ts` | VIN, numurzīme, e-pasts, tālrunis | `USER_INPUT_INVISIBLE_SEP_RE`; `stripOrderPhoneFormatting` (tikai tīrīšana) |
| `lib/clean-date-str.ts` | `DD.MM.YYYY`, `YYYY-MM-DD`, `00.` → `01.` | `isValidCalendarYmd`, `rigaCalendarDayToMs`, `parseDotOrIsoDateToMs` |
| `lib/unified-mileage.ts` | `parseMileageDateForSort`, `parseOdometerKm` | km: 100–2 000 000; mēneša datumi Rīgā |
| `lib/iriss-autoparks-v2-format.ts` | `parseEurInput`, `parseNumberFieldInput` | LV tūkstoši, `€`, NBSP/`\\u202f` |
| `lib/currency-eur-convert.ts` | `parseAmountBounds` | Teksta summas ārpus EUR formām |
| `lib/iriss-phone-normalize.ts` | `inspectIrissPhone` | IRISS `+371`; paste tīrīšana |
| `lib/b2b-company-verify.ts` | `digitsOnlyReg`, `parseVatHint` | UR/VIES |
| `lib/quick-eval-cards.ts` | `parseDateLoose` | Delegē uz `parseDotOrIsoDateToMs` |

---

## 2. solī salabots (2026-12-04)

| ID | Kas |
|----|-----|
| DEBT-001 | `parseDotOrIsoDateToMs` noraida nederīgu kalendāru (`31.02.`, `29.02.` negarajā gadā) |
| DEBT-002 | `parseDateLoose` delegē uz `clean-date-str` |
| DEBT-005 | `IrissLogistikaNewPurchase` EUR → `parseEurInput` |
| DEBT-006 | `AdminOrdersTable` EUR → centi caur `parseEurInput` |
| DEBT-007 | `dealer-data-job` `centsFromEur` → `parseEurInput` |
| DEBT-009 | `app/api/admin/izmaksas` → `parseEurInput` |
| DEBT-010 | Logistika km → `parseOdometerKm` |
| DEBT-020 | VIN/numurzīme: zero-width + NBSP (`USER_INPUT_INVISIBLE_SEP_RE`) |
| K2 | Nederīgs kalendārs noraidīts; `parseDotOrIsoDateToMs` validē pirms UTC pusnakts (bez rollover) |

**Datumi:** vairs nav `Date.parse` fallback. `rigaCalendarDayToMs` jauniem `type="date"` laukiem (DEBT-003).

**Tālrunis:** checkout un IRISS loģika **nav apvienota**; pievienota tikai formatējuma/atstarpju tīrīšana.

**E-pasts:** reģistra politika **nav mainīta** (joprojām `lēmums Claude/Nils`).

---

## Atlikušie atradumi

### Datums

| ID | Vieta | K | P | Apraksts |
|----|-------|---|---|----------|
| DEBT-003 | `type="date"` admin/B2B | K3 | P2 | Native `YYYY-MM-DD` saglabāšana/attēlojums bez kopīga helper |
| DEBT-004 | `B2bPartnerArchive.tsx` | K3 | P3 | Arhīva filtri |

### Summa / cena (EUR)

| ID | Vieta | K | P | Apraksts |
|----|-------|---|---|----------|
| DEBT-008 | `pkd-commission-invoice-pdf.ts` | K1 | P3 | PDF kods - nav skarts šajā PR |

### Nobraukums (km)

| ID | Vieta | K | P | Apraksts |
|----|-------|---|---|----------|
| DEBT-011 | `dealer-check-store.ts` | K7 | P3 | Teksts bez robežām |
| DEBT-012 | `PiedavajumsDetail.tsx` | K4 | P3 | `inputMode=numeric` |

### Tālrunis

| ID | Vieta | K | P | Apraksts |
|----|-------|---|---|----------|
| DEBT-013 | order vs IRISS | K4 | P1 | Politika atšķirīga (apzināti) - `lēmums Claude/Nils` |
| DEBT-014 | `admin-whatsapp-phone.ts` | K4 | P2 | Dublēts kods |
| DEBT-015 | `meta-capi.ts` | K4 | P3 | Servera hash |

### Reģ. nr. / PVN / IBAN

| ID | Vieta | P |
|----|-------|---|
| DEBT-016 | Business link | P2 |
| DEBT-017 | `invoice-buyer.ts` | P2 |
| DEBT-018 | B2B quote PVN | P2 |
| DEBT-019 | IBAN ievade | P3 |

### VIN / e-pasts

| ID | Vieta | P |
|----|-------|---|
| DEBT-021 | Admin VIN `sanitizeVinInput` | P2 |
| DEBT-022 | E-pasta lowercase | P1 - `lēmums Claude/Nils` |
| DEBT-023 | E-pasta NBSP | P2 |

---

## Kopsavilkuma tabula (atjaunināta)

| Lauks | Kanons | Atlikušais risks |
|-------|--------|------------------|
| Datums DD.MM | `clean-date-str` + Rīga | `type="date"` UI |
| EUR lietotāja ievade | `parseEurInput` | PDF izmaksu rindas |
| km | `parseOdometerKm` | Daži admin lauki |
| Tālrunis | atsevišķi moduļi | Politikas lēmums |
| E-pasts | `trim` checkout | Lowercase |
| VIN/plate | `order-field-validation` | Admin sanitize |

---

## Ieteikumi (3. solis)

1. `type="date"` → kopīgs `parseYmdInput` / `formatYmdLv` ar Rīgu.
2. Atlikušie `parseFloat` admin skrāpēšanā (ne lietotāja forma) - `parseNumberToken`.
3. Reģ./PVN/IBAN pēc B2B lēmuma.
4. `USER_INPUT_KNOWN_DEBT_COUNT` samazināt līdz ar katru DEBT labojumu.

---

## Produkta lēmumi (Claude / Nils)

`lib/user-input-parsing-audit.test.ts` → `describe("lēmumi")`.

---

*Audits: 2026-12-04. Saistīts ar MK 255 (`lib/order-field-validation.ts`).*