# UI stāvokļu audits (ielāde / tukšs / kļūda / daļēji dati)

**AUDITS 1. solis** (2025-12-04): tikai inventārs un tests ar `it.todo`; produkta UI kods nemainīts.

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
| `app/admin/` | Jā (`app/admin/loading.tsx`) | Nē | Nē |
| `app/admin/iriss/` | Jā (`app/admin/iriss/loading.tsx`) | Nē | Nē |
| `app/[locale]/` (publiska) | Nē | Nē | Jā (`app/[locale]/not-found.tsx`, i18n) |
| `app/admin/(dashboard)/orders/[sessionId]/` | Nē (manto admin) | Nē | Jā (`not-found.tsx`) |
| `app/klienta-atskaite/`, `app/b2b-demo/`, `app/[locale]/partneriem/` u.c. | Nē | Nē | Nē |

Secinājums (P2): gandrīz visam nav `error.tsx`; publiskajai daļai nav `loading.tsx` (tikai admin/iriss skelets).

## Labie paraugi (ņemt par etalonu)

| Paraugs | Vieta | Kāpēc labs |
|---------|-------|------------|
| Route skelets | `app/admin/loading.tsx`, `app/admin/iriss/loading.tsx` | Uzreiz pēc navigācijas; `aria-live`, skeleton |
| `StaffListPlaceholder` | `components/admin/IrissStaffUsersClient.tsx:724-771` | Skeleton ielādē; kļūda + «Mēģināt vēlreiz»; tukšs ar LV tekstu |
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
| U01 | `components/admin/AdminAuditKnowledgePanelV2.tsx:44-62,184-189` | Zināšanu panelis | Sākotnēji `aggregates=[]`; pirms pirmās atbildes var rādīt tukšās tabulas tekstu | 1 | P1 | `busy` / skeleton līdz pirmajam `loadList`; tukšs tikai pēc `ready` |
| U02 | `components/admin/AdminAuditKnowledgePanelV2.tsx:168-170` | Zināšanu panelis | Kļūdas josla bez atkārtotas ielādes | 4 | P1 | Poga «Mēģināt vēlreiz» vai saistīt ar «Atsvaidzināt» |
| U03 | `components/admin/AdminGlobalSearch.tsx:163-176,259-294` | Globālā meklēšana | Tīkla/HTTP kļūda → `groups=[]`; nav kļūdas teksta | 3,4 | P1 | Atsevišķs `error` stāvoklis; nerādīt «nav rezultātu» |
| U04 | `app/**` (projekts) | Maršruti | Nav neviena `error.tsx` | 6 | P1 | Segmenta `error.tsx` admin + publiskajai kritiskajām lapām |
| U05 | `components/b2b/B2bPartnerArchive.tsx:132-140,165-166` | B2B arhīvs | Fetch kļūda → pending/tukšs masīvs; var rādīt `archiveEmpty` | 3,4 | P1 | `error` stāvoklis + retry; neatdalīt no īsta tukšuma |
| U06 | `components/b2b-demo/B2bDemoOrdersClient.tsx:68-78,109-111` | B2B demo pasūtījumi | `load()` kļūda klusi; saraksts paliek vecais bez ziņas | 4,5 | P2 | Kļūdas baneris + «Mēģināt vēlreiz» |
| U07 | `components/b2b/B2bPartnerWalletLedger.tsx:22-46` | B2B maciņš | Kamēr `view===null`, sadaļa `null` (nav ielādes) | 1 | P2 | Īss «Ielādē…» vai skeleton |
| U08 | `components/b2b/B2bPartnerBusinessPoga.tsx:26-46` | B2B PROVIN poga | Kamēr `rows===null`, viss `null` | 1 | P2 | Loading placeholder vai skeleton |
| U09 | `components/b2b/B2bPartnerRawData.tsx:53-57,85-86` | B2B RAW dati | Ilga kļūda pēc poll beigām var palikt uz `pending` | 4,5 | P2 | Beigt poll ar `failed` + retry |
| U10 | `components/admin/AdminPersistenceHealthBanner.tsx:65` | PRO admin | `loading` → `return null` | 1 | P2 | Diskrēts «Pārbauda glabātuvi…» |
| U11 | `components/admin/AdminPushToggle.tsx:115` | PRO admin push | `loading` / `unsupported` → `null` | 1 | P2 | Nerādīt «izslēgts» pirms statusa zināms |
| U12 | `components/admin/IrissWaybillPdfSheet.tsx:58-59` | Pavadzīmes PDF | Kļūda «PDF neizdevās atvērt.» bez retry | 4 | P2 | «Mēģināt vēlreiz» (atkārtot fetch) |
| U13 | `components/admin/iriss-autoparks-v2/AutoparksV2PhotoPicker.tsx:38-44,90` | Autoparks v2 | Kļūda un ielāde lieto `ap2-empty` | 1,2 | P2 | Atšķirt skeleton no «Nav bilžu» |
| U14 | `components/admin/iriss-autoparks-v2/AutoparksV2Pamatdati.tsx` (+ CenuLapa, Iegade) | Autoparks v2 | Klienta fetch: tikai teksts «Neizdevās ielādēt» | 1 | P2 | Lapas līmeņa skeleton pirmajā ielādē |
| U15 | `components/admin/iriss-piedavajumi/PdImportPanel.tsx:56` | Piedāvājumi | `cars===null` → «Ielādē...» bez `aria-busy` | 1 | P3 | `role="status"` / skeleton sarakstam |
| U16 | `components/admin/IrissPasutijumiListClient.tsx:836` | IRISS pasūtījumi | Tukšs filtrs bez atdalīta loading (SSR saraksts) | 1 | P3 | Pārbaudīt klienta refetch gadījumus |
| U17 | `components/admin/iriss-logistika/IrissLogistikaClient.tsx:1365` | Loģistika | Tukšs arhīvs/aktīvie - OK; daļēji map load? | 5 | P3 | Dokumentēt map/kabinet fetch kļūdas (sk. Cabinet) |
| U18 | `components/admin/iriss-logistika/IrissLogistikaCabinet.tsx:411-413` | Loģistika kabinets | Labs: kļūda + «Mēģināt vēlreiz» | - | - | Saglabāt kā paraugu |
| U19 | `components/admin/AdminDealerCheckPage.tsx:110` | Dīlera dati | Teksts «Mēģini vēlreiz» (bez «t») | 8 | P3 | Vienot ar «Mēģināt vēlreiz» (lib konstante?) |
| U20 | `components/admin/AdminCsddPaidReportButton.tsx:221` | Pasūtījums CSDD | «Mēģini vēlreiz» bez pogas | 4 | P3 | Opcija: poga, ne tikai teksts |
| U21 | `components/admin/AdminGlobalSearch.tsx:263` | Meklēšana | Tikai `opacity-60`, nav «Meklē…» | 1 | P3 | Teksts vai spinner |
| U22 | `components/vin-decoder/VinDecoderTool.tsx:377-385` | Publiska VIN | Plate loading; VIN loading var būt neskaidrs | 1 | P3 | Vienots loading visiem `remote.kind` |
| U23 | `app/[locale]/**` | Publiska | Nav `loading.tsx` route līmenī | 6 | P3 | Apsvērt tikai smagajām lapām (`pasutit`, `view`) |
| U24 | `components/admin/vin-scan-v4/AdminVinScanV4.tsx` | VIN SCAN | «Nav dati» vs «lasa…» - apzināti; daļēji avoti | 5 | P3 | Pārskatīt tikai jaunus avotus |
| U25 | `lib/admin-orders.ts:357-358` | PRO pasūtījumi | Manuālo pasūtījumu kļūda → tukšs masīvs bez bannera | 5 | P2 | Ziņa dashboardā (atsevišķi no Stripe) |
| U26 | `components/admin/AdminOutvinDataSourcesCard.tsx` | Pasūtījums avoti | Daļēja ielāde - pārbaudīt vai `loadingTypes` redzams | 5 | P3 | QA vienā pasūtījumā ar 206 |
| U27 | `components/client-report-link/ClientReportLinkView.tsx:44-52` | Klienta atskaite | Nederīgs tokens - labs LV | - | - | Paraugs |
| U28 | `components/OrderForm.tsx` | Checkout | Loading disabled - labs | - | - | Paraugs |
| U29 | `messages/en/riskAuditGuide.json` | Publiska EN | Angļu tikai `en` locale - OK | 2 | - | Nav darba lv lapām |
| U30 | `components/admin/AdminOrderDetailPageFallback.tsx:19` | Pasūtījums | Teksts ar īso defisi `-` | 8 | - | Paraugs admin kļūdām |
| U31 | `components/admin/IrissWaybillSavePdfButton.tsx:99` | Pavadzīmes | Jaukts «mēģini» mazajos burtos pogā | 8 | P3 | Vienot ar `adminSaveLabel` |
| U32 | `components/blog/BlogComments.tsx` | Blogs | Komentāri - LV labels no `messages` | 2 | - | API 429 angļu - servera, ārpus UI |

**Parāda skaits testā:** `UI_STATES_KNOWN_DEBT_COUNT` = 27 (`it.todo` rindas `lib/ui-states-audit.test.tsx`, ieskaitot «lēmums Claude/Nils»; ID U18, U27-U28, U29, U30 nav atsevišķa todo).

## Ieteikumi nākamajam solim (bez koda šajā PR)

1. Kopīgs mini-API `lib/ui-async-state.ts`: tipi `idle | loading | ready | empty | error`, LV teksti, `retryLabel`.
2. Admin client fetch komponentēm: vismaz `error` + retry vai apzināts «Atsvaidzināt».
3. `error.tsx` vismaz `app/admin/(dashboard)/layout.tsx` un `app/[locale]/layout.tsx` līmenī.
4. Globālā meklēšana un zināšanu panelis - P1 labojumi pirmajā kārtā.
5. Retry frāze: standarts **«Mēģināt vēlreiz»** (poga), īsziņās **«mēģini vēlreiz»** - dokumentēt vienā vietā (lēmums Claude/Nils).

## Saistītie testi

- Aktīvi: `lib/ui-states-audit.test.tsx` (palīgfunkcijas un etalona komponentes).
- Esošie: `components/admin/IrissStaffUsersClient.test.tsx`, `components/admin/AdminDealerCheckPage.test.tsx`, `components/admin/iriss-logistika/IrissLogistikaPrintList.test.tsx`.