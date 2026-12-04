# Formu lauku ievades audits (FIN)

**1. solis** - tikai dokumentācija un parādu tests; produkta UI/kods nemainīts.  
**2. solis (2026-12-04)** - drošie HTML atribūti un `parseEurInput` / `sanitizeVinInput` bez izskata, `type=number` pārejām (izņemot sludinājumu izmaksas: `text` + tā pati klase), datetime un maxLength.  
**Datums:** 2026-12-04. **Apjoms:** PROVIN checkout un publiskās formas, B2B partneru zona, admin PRO, IRISS piedāvājumi, Autoparks v2, Serviss, pavadzīmju pieprasījums.

### 2. solis kopsavilkums

| ID | Statuss |
| --- | --- |
| FIN-001 .. FIN-008 | Salabots (atribūti) |
| FIN-009 | Atlicis (lēmums Nils) |
| FIN-010 .. FIN-016 | Salabots |
| FIN-017 | Atlicis (lēmums Claude/Nils, TZ) |
| FIN-018 | Atlicis (kopīgs helper) |
| FIN-019, FIN-026 | Atsauce |
| FIN-020, FIN-023 .. FIN-025, FIN-027 .. FIN-029 | Salabots |
| FIN-021, FIN-022 | Atlicis (maxLength / iOS date, Nils) |
| FIN-028 | Atlicis (pattern noteikums) |
| FIN-030 | Atlicis (lēmums Nils) |
| FIN-031, FIN-032 | Atlicis (number→text / refactor) |

`FORM_INPUTS_KNOWN_DEBT_COUNT` = **9** (`lib/form-inputs-audit.test.ts`).

## Kā lasīt ierakstus

| Lauks | Nozīme |
| --- | --- |
| **Fails:rinda** | Orientieris kodā (skatīt pirms labojuma). |
| **Scenārijs** | Kur lietotājs raksta un ar ko tastatūru atver. |
| **Risks** | UX, validācija vai iOS Safari / paroļu pārvaldnieks. |
| **Ieteikums** | Konkrēts atribūts vai mazs koda solis (2. solī). |
| **UX lēmums** | `Claude` = droša noklusējuma labošana; `Nils` = produkta vai juridiska izvēle. |

ID diapazons: **FIN-001** līdz **FIN-032** (parādi); atsevišķi **FIN-019** un **FIN-026** ir atsauces (nav jālabo). Labās atsauces arī: `B2bPartnerHome.tsx` (VIN), `AdminGlobalSearch.tsx`, `LoginForm.tsx` (2FA), `vin-decoder/VinDecoderTool.tsx`.

---

## PROVIN checkout un galvenā pasūtījuma forma

### FIN-001

- **Fails:rinda:** `components/OrderForm.tsx:344-408`
- **Scenārijs:** Checkout `OrderForm` VIN (hero un default), iPhone Safari.
- **Risks:** Nav `autoComplete="off"` un `autoCapitalize="characters"`. iOS var piedāvāt kontaktu/autokorekciju un paslēptās lielos burtos; VIN alfabēts (bez I/O/Q) kļūst uzmanīgāks.
- **Ieteikums:** VIN laukiem tāpat kā `B2bPartnerHome`: `autoComplete="off"`, `autoCapitalize="characters"`, `spellCheck={false}` (daļa jau ir).
- **UX lēmums:** Claude.

### FIN-002

- **Fails:rinda:** `components/OrderForm.tsx:591-632`
- **Scenārijs:** Obligātais tālrunis 2. solī (hero un default).
- **Risks:** Nav `inputMode="tel"`. Mobilajā bieži paliek pilnā QWERTY, ne ciparu blokam optimizēta tastatūra.
- **Ieteikums:** `type="tel"` + `inputMode="tel"`; opcijā `enterKeyHint="next"` pirms e-pasta / `done` pirms submit.
- **UX lēmums:** Claude.

### FIN-003

- **Fails:rinda:** `components/OrderForm.tsx:469-477`
- **Scenārijs:** Sludinājuma URL default variantā (ne hero), 2. solis.
- **Risks:** Nav `inputMode="url"` un `autoComplete="url"` (hero variantā `type="url"` ir, bet bez `inputMode` hero blokā `429-450`).
- **Ieteikums:** Vienot ar `HeroOrderCardV6` / `Tp5MobilePricingCard`: `inputMode="url"`, `autoComplete="url"`.
- **UX lēmums:** Claude.

### FIN-004

- **Fails:rinda:** `components/OrderForm.tsx:388-409`, `464-477`
- **Scenārijs:** Default `OrderForm` 1. solis - tikai placeholder, bez redzama `<label>`.
- **Risks:** VoiceOver / automātiskā aizpilde sliktāk sasaista lauku; placeholder pazūd ievades laikā.
- **Ieteikums:** Vismaz `aria-label` no `t("vinLabel")` / `t("listingLabel")` vai redzams label 1. solī (bez izskata maiņas 2. solī var izmantot `sr-only`).
- **UX lēmums:** Nils (vai redzams label, vai tikai a11y).

---

## Mājas lapa, TP5, konsultācijas

### FIN-005

- **Fails:rinda:** `components/home/v6/HeroOrderCardV6.tsx:341-356`
- **Scenārijs:** Hero kartes VIN pirms checkout.
- **Risks:** Ir `autoComplete="off"` un `spellCheck={false}`, bet nav `autoCapitalize="characters"`.
- **Ieteikums:** Pievienot `autoCapitalize="characters"`.
- **UX lēmums:** Claude.

### FIN-006

- **Fails:rinda:** `components/test-pricing-5/Tp5MobilePricingCard.tsx:191-208`
- **Scenārijs:** Mobilā TP5 inline VIN.
- **Risks:** `inputMode="text"` un nav `autoCapitalize="characters"` (pretēji B2B mājas VIN labajai praksei).
- **Ieteikums:** `autoCapitalize="characters"`; `inputMode` var atstāt `text` (VIN + numurzīme).
- **UX lēmums:** Claude.

### FIN-007

- **Fails:rinda:** `components/home/HomeRiskAuditGuide.tsx:332-347`
- **Scenārijs:** Bezmaksas riska ceļvedis - VIN aiz URL.
- **Risks:** Nav `autoCapitalize="characters"` / `autoCorrect="off"`; `aria-label` ir, bet iOS autocorrect var sabojāt VIN fragmentus.
- **Ieteikums:** Kā FIN-001 atribūtu komplekts.
- **UX lēmums:** Claude.

### FIN-008

- **Fails:rinda:** `components/home/ProvinSelectSection.tsx:324-335`
- **Scenārijs:** PROVIN Select - max nobraukums km.
- **Risks:** Brīvs `type="text"` bez `inputMode="numeric"`. Lietotājs ievada km ar atstarpēm, bet tastatūra nav ciparu režīmā.
- **Ieteikums:** `inputMode="numeric"` (vai `decimal` ja atļaujam `120 000` ar atstarpi - tad tikai `text` + dokumentēts parse 2. solī).
- **UX lēmums:** Claude.

### FIN-009

- **Fails:rinda:** `components/home/ProvinSelectSection.tsx:310-322`
- **Scenārijs:** Plānotais budžets EUR ar `inputMode="decimal"`.
- **Risks:** Vērtība tiek nosūtīta kā teksts (`selectPlannedBudget`); nav klienta puses normalizācijas `12,5` vs `12.5`. Operators redzēs tieši to, ko klients rakstījis.
- **Ieteikums:** 2. solī - vieglā formatēšana onBlur vai kopīgs `parseEurInput` pirms saglabāšanas; UI atribūti OK.
- **UX lēmums:** Nils (vai normalizēt uz `12,50 €` displejā).

---

## Klienta / partnera saites

### FIN-010

- **Fails:rinda:** `components/client-link/ClientLinkForm.tsx:125-137`
- **Scenārijs:** `/client-link` VIN pēc maksājuma.
- **Risks:** Nav `autoCapitalize="characters"`; ir `sanitizeVinInput` un paste - labi.
- **Ieteikums:** `autoCapitalize="characters"`.
- **UX lēmums:** Claude.

### FIN-011

- **Fails:rinda:** `components/client-link/ClientLinkForm.tsx:111-119`
- **Scenārijs:** E-pasts client-link formā.
- **Risks:** Nav `lang` / `localizedEmailInputProps` - native `type=email` kļūdas angļu valodā LV lapā (`OrderForm` to dara).
- **Ieteikums:** `localizedEmailInputProps(view.lang, message)` kā publiskajā checkout.
- **UX lēmums:** Claude.

### FIN-012

- **Fails:rinda:** `components/business-link/BusinessLinkForm.tsx` (VIN bloks, līdzīgi ClientLink)
- **Scenārijs:** Business link VIN.
- **Risks:** Tāds pats kā FIN-010 (VIN bez `autoCapitalize`).
- **Ieteikums:** Vienot ar ClientLink pēc FIN-010.
- **UX lēmums:** Claude.

---

## B2B partneru zona

### FIN-013

- **Fails:rinda:** `components/b2b/B2bPartnerHome.tsx:465-481`
- **Scenārijs:** B2B jauns audits - sludinājuma URL.
- **Risks:** `type="url"`, bet nav `inputMode="url"`; dažās iOS versijās URL tastatūra neaktivizējas.
- **Ieteikums:** `inputMode="url"`; `autoComplete` - `Nils`: atstāt `off` (dīlera URL nav jāsaglabā) vai `url`.
- **UX lēmums:** Claude (inputMode); Nils (autoComplete).

### FIN-014

- **Fails:rinda:** `components/b2b/B2bPartnerWalletHome.tsx` (VIN + listing lauki)
- **Scenārijs:** Audita pasūtījums no maciņa.
- **Risks:** VIN ir `autoCapitalize="characters"`; listing laukā trūkst `inputMode="url"` (pārbaudīt blakus VIN ~560-575).
- **Ieteikums:** Salāgot ar `B2bPartnerHome`.
- **UX lēmums:** Claude.

### FIN-015

- **Fails:rinda:** `components/b2b/B2bPartnerTopupDialog.tsx:131-143`
- **Scenārijs:** Pielikuma summa EUR (`parseB2bEuroInput`).
- **Risks:** `inputMode="decimal"` un komats atbalstīts lib - **labi**. Nav `autoComplete="off"` - reti, bet iOS var ieteikt iepriekšēju summu.
- **Ieteikums:** `autoComplete="off"` maksājuma laukam.
- **UX lēmums:** Claude.

### FIN-016

- **Fails:rinda:** `components/b2b/B2bPartnerQuoteDialog.tsx:160`
- **Scenārijs:** Reģ. nr. ar `inputMode="numeric"`.
- **Risks:** LV uzņēmuma reģ. nr. satur burtus (`40003…`) - ciparu tastatūra mulsina.
- **Ieteikums:** `inputMode="text"` vai bez inputMode; `autoComplete="off"` paliek.
- **UX lēmums:** Nils (vai turēt ciparus tikai PVN formai).

---

## Admin PRO (pasūtījumi, meklēšana)

### FIN-017

- **Fails:rinda:** `components/admin/AdminOrdersTable.tsx:294-363`
- **Scenārijs:** Manuālā pasūtījuma laiks - rediģēšana ar `datetime-local`.
- **Risks:** `unixToDatetimeLocalValue` lieto `Date` **pārlūka lokālo** laika joslu; attēlošana - `Intl` ar `Europe/Riga`. Adminam ārpus LV vai iOS ceļojumā redzamais `<input>` un formatētais teksts var neatbilst Rīgas laikam.
- **Ieteikums:** Konvertēt uz/no Rīgas offset eksplicīti (vai `datetime-local` + slēptā laika joslas piezīme); pārbaude iOS Safari.
- **UX lēmums:** Nils (vai vienmēr forçēt Europe/Riga).

### FIN-018

- **Fails:rinda:** `components/admin/AdminOrdersTable.tsx:300-306` (summa / `parseAmountInputToCents`)
- **Scenārijs:** Manuāla cena ar komatu `79,99`.
- **Risks:** **Labā prakse** - `replace(",", ".")` pirms `parseFloat`. Dokumentēt kā standartu citiem admin EUR laukiem.
- **Ieteikums:** 2. solī - kopīgs `parseAdminEurInput` importēt tur, kur vēl ir tikai `Number()` (sk. FIN-024).
- **UX lēmums:** Claude (refactor).

### FIN-019

- **Fails:rinda:** `components/admin/AdminOrdersSearchBar.tsx:42-54`
- **Scenārijs:** VIN meklēšana admin pasūtījumos.
- **Risks:** **Atsauce:** `type="search"`, `autoComplete="off"`, `spellCheck={false}`, `aria-label` - pareizi VIN fragmentiem.
- **Ieteikums:** Nemainīt; izmantot kā šablonu citiem admin VIN laukiem.
- **UX lēmums:** - (nav parāda)

---

## IRISS piedāvājumi (PD)

### FIN-020

- **Fails:rinda:** `components/admin/iriss-piedavajumi/PiedavajumsDetail.tsx:762-770`
- **Scenārijs:** PD redaktors - VIN.
- **Risks:** Tikai `toUpperCase()`, ne `sanitizeVinInput`; nav `spellCheck={false}`, `autoComplete="off"`, `autoCapitalize="characters"`. Paste var ienest atstarpes / `VIN:` prefiksu.
- **Ieteikums:** `sanitizeVinInput` + paste handler; VIN atribūtu komplekts.
- **UX lēmums:** Claude.

### FIN-021

- **Fails:rinda:** `components/admin/iriss-piedavajumi/PiedavajumsDetail.tsx:767`, `775-783`
- **Scenārijs:** Nobraukums km un cena klientam.
- **Risks:** `inputMode="numeric"` bez `maxLength` - paste var ielikt ļoti garu virkni pirms `irissPdEditorInput` filtra. Gads / km - tastatūra OK.
- **Ieteikums:** `maxLength` atbilstoši servera validācijai; paste trim.
- **UX lēmums:** Claude.

### FIN-022

- **Fails:rinda:** `components/admin/iriss-piedavajumi/PiedavajumsDetail.tsx:797-806`
- **Scenārijs:** `type="date"` termiņš `pd-valid`.
- **Risks:** iOS Safari rāda vietējo datuma picker; vērtība `YYYY-MM-DD` (bez TZ) - parasti OK, bet jāsaskaņo ar PDF un `formatYmdLv`.
- **Ieteikums:** Manuāla pārbaude iOS: izvēle, saglabāšana, atkārtota atvēršana; dokumentēt kā zināmo iOS UX (nav servera kļūda).
- **UX lēmums:** Nils (vai pietiek ar `type="date"`).

### FIN-023

- **Fails:rinda:** `components/admin/iriss-piedavajumi/PdImportPanel.tsx:69`
- **Scenārijs:** Importa URL.
- **Risks:** Tikai `inputMode="url"`; nav `type="url"` / `autoComplete="off"`.
- **Ieteikums:** `type="url"` + `autoComplete="off"`.
- **UX lēmums:** Claude.

### FIN-024

- **Fails:rinda:** `components/admin/iriss-sludinajumi/IrissSludinajumiCostsPanel.tsx:40-43`
- **Scenārijs:** Sludinājumu izmaksu EUR lauki.
- **Risks:** `onChange={(e) => onChange(f.key, Number(e.target.value) || 0)}` ar `inputMode="numeric"` - `Number("12,5")` → `NaN` → `0` (klusīga kļūda LV komatam).
- **Ieteikums:** `parseEurInput` vai `parseNumberFieldInput` pirms saglabāšanas; `type="text"` + `inputMode="decimal"`.
- **UX lēmums:** Claude.

---

## IRISS Autoparks v2 un Serviss

### FIN-025

- **Fails:rinda:** `components/admin/iriss-autoparks-v2/AutoparksV2List.tsx:370-376`
- **Scenārijs:** «Jauns auto» apakšējā forma - VIN.
- **Risks:** Ir `autoCapitalize` / `spellCheck`; nav `autoComplete="off"`, nav `sanitizeVinInput` / paste, nav `maxLength={17}`.
- **Ieteikums:** Kā publiskais VIN (+ paste prevent).
- **UX lēmums:** Claude.

### FIN-026

- **Fails:rinda:** `components/admin/iriss-autoparks-v2/AutoparksV2Pamatdati.tsx:130-141`
- **Scenārijs:** Nobraukums / jauda inline rediģēšana.
- **Risks:** **Labā prakse:** `type="text"` + `inputMode` + `parseNumberFieldInput` (atbalsta `171 048`, `1,9`). Komentārs kodā skaidro, kāpēc ne `type="number"`.
- **Ieteikums:** Nemainīt; pārņemt modeli FIN-024 un `IrissListDrawer`.
- **UX lēmums:** - (atsauce)

### FIN-027

- **Fails:rinda:** `components/admin/iriss-autoparks-v2/AutoparksV2Serviss.tsx:258`, `488`
- **Scenārijs:** Servisa manuālā summa `placeholder="0,00"`, `inputMode="decimal"`.
- **Risks:** Pārliecināties, ka saglabāšana izmanto `parseEurInput` (ne tukšu `Number()`).
- **Ieteikums:** Koda pārbaude 2. solī; ja jau `parseEurInput` - slēgt kā «pārbaudīts».
- **UX lēmums:** Claude.

---

## IRISS pavadzīmes

### FIN-028

- **Fails:rinda:** `components/admin/IrissWaybillMobileForm.tsx:426-436`
- **Scenārijs:** «Cits» stundu skaits 1-48.
- **Risks:** `pattern="[0-9]*"` bez `onInvalid` / `setCustomValidity` - iOS rāda ģenerisku anglisku ziņu, ja pattern kadreiz tiks piesaistīts submit validācijai. Šobrīd vērtība filtrēta ar `replace(/\D/g)` - pattern lieks.
- **Ieteikums:** Noņemt `pattern` vai pievienot LV `setCustomValidity`; atstāt `inputMode="numeric"`.
- **UX lēmums:** Claude.

### FIN-029

- **Fails:rinda:** `components/admin/IrissWaybillMobileForm.tsx:1018-1027`
- **Scenārijs:** Marka/modelis «Cits» (bez VIN).
- **Risks:** `autoComplete="off"` ir; nav `spellCheck={false}` - iOS autocorrect markām (piem. «VOLVO»).
- **Ieteikums:** `spellCheck={false}` transportlīdzekļa nosaukumiem.
- **UX lēmums:** Claude.

### FIN-030

- **Fails:rinda:** `components/admin/IrissWaybillDesktopCreateForm.tsx` + `IrissWaybillMobileForm.tsx` (kopīgais `IrissWaybillAutoEntry`)
- **Scenārijs:** Desktop vs mobile auto ievade (bez atsevišķa VIN lauka).
- **Risks:** Nav atsevišķa numura zīmes/VIN ievades - tikai saraksts vai marka. Tas ir arhitektūra, ne tastatūra; atzīmēts, lai neko neskaidrotu ar FIN-025.
- **Ieteikums:** Ja kadreiz pievienos VIN ar roku - ņemt FIN-001 komplektu.
- **UX lēmums:** Nils.

---

## IRISS pasūtījumi un loģistika

### FIN-031

- **Fails:rinda:** `components/admin/IrissListDrawer.tsx:515-532`
- **Scenārijs:** Tāmes nodoklis % un izmaksas EUR.
- **Risks:** `type="number"` - iOS bieži nerāda komatu; `Number("")` → lauki «tukši» kļūst par 0.
- **Ieteikums:** Kā Autoparks: `type="text"`, `inputMode="decimal"`, `parseEurInput`.
- **UX lēmums:** Claude.

### FIN-032

- **Fails:rinda:** `components/admin/iriss-logistika/IrissLogistikaNewPurchase.tsx:166`
- **Scenārijs:** Iepirkuma cena EUR.
- **Risks:** **Labā prakse:** `Number.parseFloat(price.replace(",", "."))` - komats atbalstīts. Dokumentēt kā standartu.
- **Ieteikums:** Izvilkt kopīgu helperi, lietot FIN-024 vietās.
- **UX lēmums:** Claude.

---

## Pārējie publiskie / demo (atsauces)

- `components/vin-decoder/VinDecoderTool.tsx` - VIN: `autoCapitalize="characters"`, `autoComplete="off"`, `spellCheck={false}`.
- `components/demo/azvin/AzvinPricingCard.tsx` - VIN kā TP5 (sk. FIN-006).

---

## Kopsavilkums 2. solim

| Prioritāte | ID | Tēma |
| --- | --- | --- |
| Augsta | FIN-001, 002, 003, 017, 020, 024, 031 | Checkout VIN/tālrunis, admin laiks, PD VIN, EUR komats |
| Vidēja | FIN-005-008, 010-014, 021, 025, 028, 029 | Hero/TP5/Select, saites, B2B URL, Autoparks jauns auto |
| Zema / lēmums | FIN-004, 009, 016, 022, 030 | Labels, budžeta teksts, reģ. nr. tastatūra, date picker UX |

**Nav šajā auditā:** PDF formu lauki, Stripe iframe lauki, ārējo widget ievades (pēc prasības).

**Testa saite:** `lib/form-inputs-audit.test.ts` - reāli testi par `parseListingCostEuroInput` un VIN sanitize; `it.todo` tikai atlikušajiem 9 FIN.