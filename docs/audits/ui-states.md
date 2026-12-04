# UI stāvokļu audits (ielāde / tukšs / kļūda / daļēji dati)

**AUDITS** (2025-12-04): 1. solis - inventārs; **2. solis** (PR #1714) - kopīgs retry komponents, P1 labojumi, daļa P2.

**Kopīgais mezgls:** `lib/ui-async-retry.ts` (LV virknes), `components/UiAsyncRetryAlert.tsx` (varianti `pro` | `iriss` | `b2b`, bez jauna vizuāla stila).

## Kritēriji

| # | Jautājums |
|---|-----------|
| 1 | Vai ir ielādes indikators? Vai nerāda tukšu sarakstu pirms datiem (mirgošana)? |
| 2 | Vai tukšajam stāvoklim ir latvisks teksts (nav angļu / bez teksta)? |
| 3 | Vai kļūda netiek maskēta kā «nav datu» / tukšs saraksts? |
| 4 | Vai kļūdas gadījumā ir atkārtotas mēģināšanas iespēja («Mēģini vēlreiz» / «Mēģināt vēlreiz»)? |
| 5 | Vai daļējs avota kļūmes (viens avots krīt) ir redzams lietotājam? |
| 6 | Vai maršrutam ir `loading.tsx` / `error.tsx` / `not-found.tsx`, kur tas ir jēdzīgi? |
| 7 | Vai pogas ir atslēgtas vai marķētas ielādes laikā? |
| 8 | Vai lietotāja redzamajos tekstos nav garo domuzīmju (`—`) vai en dash (`–`)? |

Prioritātes: **P1** - maldinoši vai bloķē darbu; **P2** - konsekvence / pieejamība; **P3** - polish, maršrutu pārklājums, frāžu vienādība.

## Maršrutu `loading` / `error` / `not-found` pārklājums

| Ceļš | loading.tsx | error.tsx | not-found.tsx |
|------|-------------|-----------|---------------|
| `app/admin/` | Jā (`app/admin/loading.tsx`) | Jā (`app/admin/error.tsx`) | Nē |
| `app/admin/iriss/` | Jā (`app/admin/iriss/loading.tsx`) | Jā (`app/admin/iriss/error.tsx`) | Nē |
| `app/[locale]/` (publiska) | Nē | Jā (`app/[locale]/error.tsx`) | Jā (`app/[locale]/not-found.tsx`, i18n) |
| `app/admin/(dashboard)/orders/[sessionId]/` | Nē (manto admin) | Nē | Jā (`not-found.tsx`) |
| `app/klienta-atskaite/`, `app/b2b-demo/`, `app/[locale]/partneriem/` u.c. | Nē | Nē | Nē |

Secinājums: admin, IRISS un publiskajam `[locale]` ir segmenta `error.tsx` (`reset()` + LV, bez stack). `loading.tsx` joprojām tikai admin/iriss.

## Labie paraugi (ņemt par etalonu)

| Paraugs | Vieta | Kāpēc labs |
|---------|-------|------------|
| Route skelets | `app/admin/loading.tsx`, `app/admin/iriss/loading.tsx` | Uzreiz pēc navigācijas; `aria-live`, skeleton |
| `UiAsyncRetryAlert` | `components/UiAsyncRetryAlert.tsx` | Kopīga kļūda + «Mēģināt vēlreiz» (PRO / IRISS / B2B) |
| `StaffListPlaceholder` | `components/admin/IrissStaffUsersClient.tsx` | Skeleton ielādē; kļūda caur `UiAsyncRetryAlert` |
| `adminSaveLabel` / `AdminSaveButton` | `lib/admin-save-state.ts`, `components/admin/AdminSaveButton.tsx` | Saglabāšanas stāvokļi + kļūdas poga |
| PRO pasūtījumu tukšs + Stripe daļēji | `app/admin/(dashboard)/dashboard/page.tsx:309-351` | Banneris, kad Stripe krīt, bet rinda paliek; atsevišķs tukšs stāvoklis |
| Dīlera dati tukšs | `lib/dealer-check.ts:501-503` | Skaidrs LV CTA, ne «nav datu» |
| Loģistikas druka tukša | `components/admin/iriss-logistika/IrissLogistikaPrintList.tsx` (tests) | «Kartē nav auto ar adresi.», bez tabulas |
| Pasūtījuma servera fallback | `components/admin/AdminOrderDetailPageFallback.tsx` | Kļūdas ziņa + «Mēģināt vēlreiz» |
| B2B arhīvs ielāde | `components/b2b/B2bPartnerArchive.tsx:163-166` | `archiveLoading` / `archiveEmpty` atdalīti |
| Checkout maksājuma poga | `components/OrderForm.tsx:775,881` | `disabled={loading}` |

## Inventārs (atrādumi)

| ID | Vieta | Apgabals | Diagnoze | Krit. | P | Ieteikums |
|----|-------|----------|----------|-------|---|-----------|
| U01 | Zināšanu panelis | - | **Labots:** `listReady`, «Ielādē zināšanas…», tukšs tikai pēc ielādes | 1 | P1 | - |
| U02 | Zināšanu panelis | - | **Labots:** `UiAsyncRetryAlert` + `refresh` | 4 | P1 | - |
| U03 | Globālā meklēšana | - | **Labots:** `searchError`, «Meklē…», «Nekas neatbilst…» atsevišķi | 3,4 | P1 | - |
| U04 | Maršruti | - | **Labots:** `error.tsx` admin / iriss / `[locale]` | 6 | P1 | - |
| U05 | B2B arhīvs | - | **Labots:** `loadError` / `archiveLoadPartial`, retry | 3,4 | P1 | - |
| U06 | B2B demo pasūtījumi | - | **Labots:** `loadError` + retry | 4,5 | P2 | - |
| U07 | B2B maciņš | - | **Labots:** `ledgerLoading` | 1 | P2 | - |
| U08 | B2B PROVIN poga | - | Daļēji (`ready`); ielādes teksts vēl `it.todo` | 1 | P2 | Skat. tests |
| U09 | `components/b2b/B2bPartnerRawData.tsx:53-57,85-86` | B2B RAW dati | Ilga kļūda pēc poll beigām var palikt uz `pending` | 4,5 | P2 | Beigt poll ar `failed` + retry |
| U10 | AdminPersistenceHealthBanner | - | **Labots:** «Pārbauda servera glabātuvi…» | 1 | P2 | - |
| U11 | `components/admin/AdminPushToggle.tsx:115` | PRO admin push | `loading` / `unsupported` → `null` | 1 | P2 | Nerādīt «izslēgts» pirms statusa zināms |
| U12 | IrissWaybillPdfSheet | - | **Labots:** retry saite PDF kļūdā | 4 | P2 | - |
| U13 | `components/admin/iriss-autoparks-v2/AutoparksV2PhotoPicker.tsx:38-44,90` | Autoparks v2 | Kļūda un ielāde lieto `ap2-empty` | 1,2 | P2 | Atšķirt skeleton no «Nav bilžu» |
| U14 | `components/admin/iriss-autoparks-v2/AutoparksV2Pamatdati.tsx` (+ CenuLapa, Iegade) | Autoparks v2 | Klienta fetch: tikai teksts «Neizdevās ielādēt» | 1 | P2 | Lapas līmeņa skeleton pirmajā ielādē |
| U15 | `components/admin/iriss-piedavajumi/PdImportPanel.tsx:56` | Piedāvājumi | `cars===null` → «Ielādē...» bez `aria-busy` | 1 | P3 | `role="status"` / skeleton sarakstam |
| U16 | `components/admin/IrissPasutijumiListClient.tsx:836` | IRISS pasūtījumi | Tukšs filtrs bez atdalīta loading (SSR saraksts) | 1 | P3 | Pārbaudīt klienta refetch gadījumus |
| U17 | `components/admin/iriss-logistika/IrissLogistikaClient.tsx:1365` | Loģistika | Tukšs arhīvs/aktīvie - OK; daļēji map load? | 5 | P3 | Dokumentēt map/kabinet fetch kļūdas (sk. Cabinet) |
| U18 | `components/admin/iriss-logistika/IrissLogistikaCabinet.tsx:411-413` | Loģistika kabinets | Labs: kļūda + «Mēģināt vēlreiz» | - | - | Saglabāt kā paraugu |
| U19 | `components/admin/AdminDealerCheckPage.tsx:110` | Dīlera dati | Teksts «Mēģini vēlreiz» (bez «t») | 8 | P3 | Vienot ar «Mēģināt vēlreiz» (lib konstante?) |
| U20 | `components/admin/AdminCsddPaidReportButton.tsx:221` | Pasūtījums CSDD | «Mēģini vēlreiz» bez pogas | 4 | P3 | Opcija: poga, ne tikai teksts |
| U21 | Globālā meklēšana | - | **Labots** (2. solis): teksts «Meklē…» | 1 | P3 | - |
| U22 | `components/vin-decoder/VinDecoderTool.tsx:377-385` | Publiska VIN | Plate loading; VIN loading var būt neskaidrs | 1 | P3 | Vienots loading visiem `remote.kind` |
| U23 | `app/[locale]/**` | Publiska | Nav `loading.tsx` route līmenī | 6 | P3 | Apsvērt tikai smagajām lapām (`pasutit`, `view`) |
| U24 | `components/admin/vin-scan-v4/AdminVinScanV4.tsx` | VIN SCAN | «Nav dati» vs «lasa…» - apzināti; daļēji avoti | 5 | P3 | Pārskatīt tikai jaunus avotus |
| U25 | PRO pasūtījumi | - | **Labots:** `manualLoadError` + dzēldens banneris dashboardā | 5 | P2 | - |
| U26 | `components/admin/AdminOutvinDataSourcesCard.tsx` | Pasūtījums avoti | Daļēja ielāde - pārbaudīt vai `loadingTypes` redzams | 5 | P3 | QA vienā pasūtījumā ar 206 |
| U27 | `components/client-report-link/ClientReportLinkView.tsx:44-52` | Klienta atskaite | Nederīgs tokens - labs LV | - | - | Paraugs |
| U28 | `components/OrderForm.tsx` | Checkout | Loading disabled - labs | - | - | Paraugs |
| U29 | `messages/en/riskAuditGuide.json` | Publiska EN | Angļu tikai `en` locale - OK | 2 | - | Nav darba lv lapām |
| U30 | `components/admin/AdminOrderDetailPageFallback.tsx:19` | Pasūtījums | Teksts ar īso defisi `-` | 8 | - | Paraugs admin kļūdām |
| U31 | `components/admin/IrissWaybillSavePdfButton.tsx:99` | Pavadzīmes | Jaukts «mēģini» mazajos burtos pogā | 8 | P3 | Vienot ar `adminSaveLabel` |
| U32 | `components/blog/BlogComments.tsx` | Blogs | Komentāri - LV labels no `messages` | 2 | - | API 429 angļu - servera, ārpus UI |

**Parāda skaits testā:** `UI_STATES_KNOWN_DEBT_COUNT` = **14** (`lib/ui-states-audit.test.tsx`).

## Nākamie soļi

1. U09 RAW polls, U11 push, U13-U14 Autoparks, U19-U20 frāžu vienādība ar `UI_ASYNC_RETRY_LABEL`.
2. `loading.tsx` smagajām publiskajām lapām (U23).
3. B2B BusinessPoga ielādes rinda (ja vajag redzamāku indikatoru).

## Testi

- `lib/ui-async-retry.test.tsx`, `lib/ui-states-audit.test.tsx`
- Esošie: `IrissStaffUsersClient.test.tsx`, `IrissLogistikaPrintList.test.tsx`