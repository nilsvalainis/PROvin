# Audits: latviešu daudzskaitlis un skaitļa locījums (UI, e-pasti, admin)

**Datums:** 2025-12-04  
**Apjoms:** publiskā UI (`messages/**`, B2B), admin komponentes un paziņojumi, `lib/email/**` teksti. **Nav** iekļauts PDF ģenerēšanas kods (`lib/pdf-*`, `lib/client-report-html.ts` u.c.).  
**Likums (LV):** skaitļi, kas beidzas ar 1, izņemot 11 (`1`, `21`, `31`, …), lieto vienskaitli (`21 diena`, `1 pasūtījums`); pārējie - daudzskaitli (`2 dienas`, `11 dienas`). Nulles un dažu konstrukciju locījums - skat. atsevišķos ierakstus.

**2. solis (vēl nav):** kopīgs `lib/lv-plural.ts` (vai `Intl.PluralRules('lv')` + locījumu kartes), `next-intl` ICU `plural` B2B virknēs, testu aktivizācija.

---

## Esošie helperi (labs paraugs)

| Vieta | Kas darbojas |
|-------|----------------|
| `lib/lv-day-plural.ts` | `formatLvDayCount` - `21 diena`, `11 dienas` |
| `lib/dealer-gap-format.ts` | `pluralForm` LV/RU mēnešiem un gadiem |
| `lib/csdd-bloki.ts` | `lvOne()` apskates/gadu tekstiem (ne visām virknēm) |
| `lib/dealer-review-score.ts` | lokāls `lvPlural()` |
| `lib/email/dealer-email-context.ts` | `lvPlural()` servisa/eļļas etiķetēm |
| `lib/email/html-templates.ts` | LV pielikumi ar `% 10 === 1 && % 100 !== 11` |
| `lib/iriss-autoparks-v2-servisa-lapa.ts` | `servisaLapaCounts` ar pareizo likumu |
| `lib/iriss-autoparks-registry-freshness.ts` | `dien` / `dienas` ģenitīvam |

**PL-ARCH-001:** Vairāki neatkarīgi `lvPlural` / `lvOne` / `lvSingular` bez vienotas importa vietas.  
**Ieteikums:** 2. solī vienot `lib/lv-plural.ts` (skaitlis + nominatīvs, opcijas ģenitīvam/datīvam).  
**PL-ARCH-002:** `Intl.PluralRules` ar `'lv'` repozitorijā netiek lietots; B2B `messages` neizmanto ICU `plural` (atšķirībā no `messages/ru/partner.json` `packQtyN`).  
**Ieteikums:** Lēmums Claude/Nils - vai centralizēt uz `Intl` + mazi locījumu helperi, vai `next-intl` plural visās `messages/lv/**` virknēs ar skaitli.

---

## Atradumi (parāds)

### Dienas (nominatīvs / “X dienas” bez locījuma)

| ID | Fails:rinda | Pašreizējais teksts / loģika | Kļūdas piemērs | Ieteikums |
|----|-------------|------------------------------|----------------|-----------|
| PL-001 | `lib/latvia-registration-tenure.ts:72-73` | `days === 1 ? "diena" : "dienas"` | `21 dienas` kartītē | Lietot `formatLvDayCount` vai kopīgu `lvPlural` |
| PL-002 | `lib/csdd-bloki.ts:272` | `octaShort.lv`: `Polise {n} dienas` | `Polise 21 dienas` | Dinamiska forma `{n}` vietā (kā `formatLvDayCount`) |
| PL-003 | `lib/csdd-bloki.ts:274` | `octaDaysLeft.lv`: `Atlikušas {n} dienas` | `Atlikušas 21 dienas` | `formatLvDayCount(n)` vai `Atlikušas` + pareizs locījums |
| PL-004 | `lib/csdd-registry-signals.ts:401` | `` `${termDays} dienas` `` | `21 dienas` | `formatLvDayCount(termDays)` |
| PL-005 | `lib/csdd-registry-signals.ts:404` | `` `atlikušas ${daysLeft} dienas` `` | `atlikušas 21 dienas` | Kā PL-003 |
| PL-006 | `lib/quick-eval-cards.ts:165` | `` `${days} dienas` `` | `21 dienas` MINI kartē | `formatLvDayCount(days)` |
| PL-007 | `lib/ltab-report-extract.ts:290` | `` `apdrošināts ${days} dienas` `` | `21 dienas` | `formatLvDayCount` |
| PL-008 | `components/admin/AdminLtabSourceBlock.tsx:344` | `` `apdrošināts ${cert.insuredDays} dienas` `` | `21 dienas` admin | Kā PL-007 |
| PL-009 | `components/admin/AdminClientReportLinkControl.tsx:95` | `` `derīgums ${s.ttlDays} dienas` `` | `21 dienas` | `formatLvDayCount` |
| PL-010 | `lib/iriss-offer-client-link.ts:552` | `` `${validRaw} dienas` `` | `21 dienas` | `formatLvDayCount` |

### Dienas (datīvs “pēc X dienām”)

| ID | Fails:rinda | Pašreizējais teksts | Kļūdas piemērs | Ieteikums |
|----|-------------|---------------------|----------------|-----------|
| PL-011 | `lib/termini/kalendars.ts:107` | `` `pēc ${r.daysLeft} dienām` `` (ja ≠1) | `pēc 21 dienām` (pareizi: `pēc 21 dienas`) | Atsevišķs helper datīvam: 1/21/31 → `dienas`, 11→`dienām`, citādi `dienām` (lēmums Claude/Nils par 0) |

### B2B / `messages/lv/partner.json` (Stripe konteksts - kopējas virknes)

| ID | Fails:rinda | Pašreizējais teksts | Kļūdas piemērs | Ieteikums |
|----|-------------|---------------------|----------------|-----------|
| PL-012 | `messages/lv/partner.json:77` | `bulkOrderCta`: `Pasūtīt {count} atskaites` | `Pasūtīt 21 atskaites` | ICU `plural` vai `packQty1` + `packQtyN` ar pareizu LV formu (`21 atskaite`) |
| PL-013 | `messages/lv/partner.json:80` | `bulkResultOk`: `{count} pasūtījumi pieņemti` | `1 pasūtījumi` / `21 pasūtījumi` | `plural` + 1. persona/vienskaitlis (`21 pasūtījums pieņemts`) - lēmums Claude/Nils par vārdu secību |
| PL-014 | `messages/lv/partner.json:76` | `bulkCreditsLine`: `Tiks izlietoti {used} kredīti` | `21 kredīti` → `21 kredīts` | LV skaitļa+s substantīvs |
| PL-015 | `messages/lv/partner.json:121` | `packQtyN`: `{count} atskaites` | `21 atskaites` | Kā PL-012; `packQty1` jau ok |
| PL-016 | `messages/lv/partner.json:75` | `bulkSummary`: `{invalid} nederīgs` | `5 nederīgs` | Vienmēr vienskaitlis - jāloca atkarībā no `{invalid}` (lēmums Claude/Nils) |
| PL-017 | `messages/lv/partner.json:79` | `bulkShortfall`: `Trūkst {count} kredītu` | `Trūkst 21 kredītu` → ģenitīvs `21 kredīta`? | Skaitļa+ģenitīva helper (lēmums Claude/Nils; `0 kredītu` bieži atstāj kā ir) |

### Admin / lib: `=== 1` trīnieris (LV teksts)

| ID | Fails:rinda | Vārds / konteksts | Kļūdas piemērs (n=21) | Ieteikums |
|----|-------------|-------------------|------------------------|-----------|
| PL-018 | `lib/carvertical-auto.ts:189` | kredīts / kredīti | `21 kredīti` | `lvPlural` + skaitlis |
| PL-019 | `lib/autodna-auto.ts:256` | kā PL-018 | kā PL-018 | Kā PL-018 |
| PL-020 | `lib/carfax-report.ts:486,500` | dīleris / dīleri | `21 dīleri` | Kopīgs helper |
| PL-021 | `lib/owner-count-synthesis.ts:209` | dīleris / dīleri | `21 dīleri` | Kā PL-020 |
| PL-022 | `lib/cc-vin-report-parse.ts:141-146` | problēma, bojājums, īpašnieks, ieraksts… | `21 ieraksti` | Viena funkcija ar `lvOne` |
| PL-023 | `lib/copilot-vendor-pdf-agent.ts:445` | ieraksts / ieraksti | `21 ieraksti` | Kā PL-022 |
| PL-024 | `lib/vendor-pdf-parse-core.ts:84` | ieraksts / ieraksti | `21 ieraksti` | Kā PL-022 |
| PL-025 | `lib/oil-change-intervals.ts:523-524` | intervāla / intervāliem | `21 intervāliem` | Pareizs locījums + skaitlis (lēmums Claude/Nils par datīvu) |
| PL-026 | `lib/ltab-auto.ts:309` | gadījums / gadījumi (push) | `21 gadījumi` | `lvPlural` |
| PL-027 | `lib/iriss-order-room.ts:613` | jaunu sludinājumu | `21 jaunus sludinājumus` → `21 jaunu sludinājumu`? | Akuzatīvs + skaitlis (lēmums Claude/Nils) |
| PL-028 | `lib/admin-customer-history.ts:104,107` | citi pasūtījumi / ātrais vērtējums | `21 citi pasūtījumi` | Nominatīvs: `21 cits pasūtījums` / `21 ātrais vērtējums` |
| PL-029 | `lib/iriss-offer-apraksti-seed.ts:75-77` | rēķins, problēma novērsta… | vairākas formas ar `=== 1` | Helper katram substantīvam |
| PL-030 | `lib/iriss-offer-blocks.ts:405` | bilde / bildes | `21 bildes` | `21 bilde` |
| PL-031 | `lib/iriss-logistics-cabinet.ts:239` | dokuments / dokumenti | `21 dokumenti` | `lvPlural` |
| PL-032 | `lib/vin-scan/ecsdd-facts.ts:141` | defekts / defekti | `21 defekti` | `lvPlural` |
| PL-033 | `lib/dealer-signals.ts:791` | signāls / signāli | `21 signāli` | `lvPlural` |
| PL-034 | `lib/dealer-shadow-types.ts:139` | iemesls / iemesli | `21 iemesli` | `lvPlural` |
| PL-035 | `lib/flash-max-final-review.ts:298` | ieteikums / ieteikumi | `21 ieteikumi` | `lvPlural` |
| PL-036 | `lib/iriss-autoparks-v2-format.ts:67,71` | lapa, rēķins | `21 lapas`, `21 rēķini` | `lvPlural` |
| PL-037 | `lib/iriss-autoparks-v2-serviss-ui.ts:43` | foto | `21 foto` | Parasti nemainās; pārbaudīt ar Nils (ok?) |
| PL-038 | `lib/iriss-scan-filter-table.ts:97` | saite / saites | `21 saites` | `21 saite` |
| PL-039 | `lib/order-client-marks.ts:246,326` | fails / faili | `21 faili` | `21 fails` |
| PL-040 | `components/admin/vin-scan-v4/AdminVinScanV4.tsx:723` | izsole / izsoles | `21 izsoles` | `lvPlural` vai kā `pdf-report-top` |
| PL-041 | `components/admin/mobile/MenuWidgetContent.tsx:104` | maksājums / maksājumi | `21 maksājumi` | `21 maksājums` |
| PL-042 | `components/admin/iriss-autoparks-v2/ServissPhone.tsx:428` | lapa / lapas | `21 lapas` | Kā PL-036 |
| PL-043 | `components/admin/OrderDetailWorkspace.tsx:6443,7439,8148` | fails / faili | `21 faili` | Kā PL-039 |
| PL-044 | `components/admin/IrissStaffAppShell.tsx:118` | sadaļa / sadaļas | `21 sadaļas` | `21 sadaļa` |
| PL-045 | `components/admin/IrissScanListClient.tsx:218,293` | avots, ieraksts | `21 avoti`, `21 ieraksti` | `lvPlural` |
| PL-046 | `components/admin/IrissOfferForm.tsx:668` | bilde ielādēta | `21 bildes vēl nav ielādētas` | Locīt visa frāze (lēmums Claude/Nils) |
| PL-047 | `components/admin/AdminThecarapiRecords.tsx:471` | izsole / izsoles | `21 izsoles` | Kā PL-040 |
| PL-048 | `components/admin/AdminOutvinDataSourcesCard.tsx:260` | `kredītu` + `s` | `21 kredīts` anglicisms | LV: `21 kredīts` bez `s`; helper |
| PL-049 | `components/admin/AdminOutvinDealerReportFields.tsx:312` | pozīcija / pozīcijas | `21 pozīcijas` | `21 pozīcija` |
| PL-050 | `components/admin/AdminOrderCopilotPanel.tsx:601,1021` | pielikumi, darbība | `21 pielikumi`, `21 darības` | `lvPlural` + locījums |
| PL-051 | `components/admin/AdminDealerSendDialog.tsx:750` | failu / failiem | `21 failu` (ģenitīvs) | Helper ģenitīvam/datīvam |
| PL-052 | `components/admin/AdminDealerExtraMenu.tsx:19` | izvēlēta / izvēlētas | `21 izvēlētas` | `21 izvēlēta` |
| PL-053 | `components/admin/AdminCostsView.tsx:221` | avots / avoti | `21 avoti` | Kā PL-045 |
| PL-054 | `components/admin/AdminAuditSendDialog.tsx:727` | fails / faili | `21 faili` | Kā PL-039 |
| PL-055 | `components/admin/AdminAtraParbaudeFacts.tsx:252` | `izsole` + `s` | `21 izsoles` | Kā PL-040 |
| PL-056 | `lib/auction-archive-facts.ts:868` | bojājums / bojājumi | `21 bojājumi` | `21 bojājums` |
| PL-057 | `lib/admin-costs.ts:466` | `unitLabelOne` / `unitLabel` tikai `n===1` | `21 API pieprasījumi` ja one=viensk. | Paplašināt ar `lvOne` definīcijās |
| PL-058 | `lib/admin-push-shared.ts:88-90` | `neapmaksāti pasūtījumi` | `21 neapmaksāti pasūtījumi` → `21 neapmaksāts pasūtījums`? | Saskordot ar PL-013 (lēmums Claude/Nils par adjektīvu) |

### Acīmredzama kļūda / jaukts valodu kods

| ID | Fails:rinda | Apraksts | Piemērs | Ieteikums |
|----|-------------|----------|---------|-----------|
| PL-059 | `lib/fact-check-extra-facts.ts:297` | Angļu galotne uz LV vārdu | `bojājums` + `s`/`i` | Pareizs LV: `1 bojājums` / `21 bojājums` / `5 bojājumi` |

### Angļu / vācu teksti (EN produkts - atsevišķs parāds)

| ID | Fails:rinda | Problēma | Piemērs (n=21) | Ieteikums |
|----|-------------|----------|----------------|-----------|
| PL-EN-001 | `lib/auction-archive-offer.ts:813-814` u.c. | `n === 1` | `21 days` / `21 auctions` | EN: `Intl.PluralRules('en')` vai `one/other` |
| PL-EN-002 | `lib/email/auction-archive-email-i18n.ts:112-114` | kā augšā | `21 photos` | Kā PL-EN-001 |
| PL-EN-003 | `lib/client-report-i18n.ts:1181` | owners | `21 owners` | EN plural rules |
| PL-EN-004 | `lib/latvia-registration-tenure.ts:87,89` | day/Tag | `21 days` | EN/DE helper |

### Stundas, decimāldaļas, km, gadi (stila / locījuma piezīmes)

| ID | Fails:rinda | Piezīme | Ieteikums |
|----|-------------|---------|-----------|
| PL-060 | `lib/email/html-templates.ts:614` u.c. | Fiksēts `24 stundas` (nav dinamisks skaitlis) | Ja kādreiz `{n} stundas`, lietot likumu (`21 stunda`) |
| PL-061 | `components/admin/AdminAuditSlaWarningBanner.tsx:51` | `atlikušas ${label}` - `label` ir `N h M min` | Gramatiski ok ar sieviešu dzimumu “stundas”; minūtes nav locītas (lēmums Claude/Nils) |
| PL-062 | `lib/dealer-review-score.ts:262` | `9,5 gadi` - decimāls vienmēr `gadi` | Lēmums Claude/Nils: atstāt `gadi` vai `gads` |
| PL-063 | `lib/admin-ai-mileage-forensics.ts:170` | `` `${x.days} dienas` `` statistikā | `formatLvDayCount` |

### Nulle (0)

| ID | Konteksts | Pašreizējā prakse | Ieteikums |
|----|-----------|-------------------|-----------|
| PL-064 | B2B, admin saraksti | Bieži `0` vispār nerāda vai kolektīvais daudzskaitlis | Lēmums Claude/Nils: `0 pasūtījumu` (ģenitīvs) vs `0 pasūtījumi` |

### Ārpus šī audita (PDF)

Līdzīgas `=== 1` / `lvOne` vietas: `lib/pdf-report-top.ts`, `lib/pdf-dealer-cover-mileage.ts`, `lib/auction-history-pdf-html.ts` u.c. - iekļaut 2. solī atsevišķā PDF auditā vai kopējā helperī.

---

## Kopsavilkums

| Kategorija | Skaits |
|------------|--------|
| PL-ARCH, PL-001 … PL-064, PL-EN-001 … PL-EN-004 | **70** reģistrēti ID |
| No tiem obligāti labojami (skaidra 21. forma) | ~55 |
| Lēmums Claude/Nils (locījums, 0, stils) | PL-011, PL-016, PL-017, PL-025, PL-027, PL-046, PL-058, PL-062, PL-064, PL-037 |

Testu fails: `lib/plural-forms-audit.test.ts` - `PLURAL_FORMS_KNOWN_DEBT_COUNT` un `it.todo` katram ID.