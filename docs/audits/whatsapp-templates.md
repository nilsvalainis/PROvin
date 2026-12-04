# WhatsApp un īsziņu šablonu audits (1. solis)

Datums: 2026-12-04. **2. solis (2026-12-04):** kanons `lib/whatsapp-wa-me-url.ts` (`buildWaMeUrl`, `sanitizeWhatsAppOutText`, garuma aizsargs). Salabots: WA-001, WA-002, WA-003, WA-008, WA-012, WA-013. Atvērti parādi: **11** (sk. `WHATSAPP_TEMPLATES_KNOWN_DEBT_COUNT`). Nav mainīts ziņu saturs (WA-004, WA-007 u.c. tonalitātes lēmumi).

## Apjoms

- WhatsApp iepriekšēji aizpildītie teksti un `wa.me` / `web.whatsapp.com` saišu ģenerēšana.
- Admin «Sūtīt klientam», dīlera dati, PROVIN pasūtījumi, upsell, klienta apmaksas saites, ātrais vērtējums, IRISS piedāvājumi / autoparka saites, publiskie CTA.
- **Ārpus apjoma:** CSDD e.csdd «Sagatavot īsziņu» (SMS saturs, ne WhatsApp) - `app/api/admin/ecsdd/paid/sms-link/route.ts`; skatīt atsevišķi, ja vajag SMS auditu.

## Inventārs (galvenie moduļi)

| Joma | Teksti | URL |
|------|--------|-----|
| PROVIN admin pasūtījums | `lib/admin-whatsapp-messages.ts`, Blob šabloni `wa.*` | `lib/admin-whatsapp-phone.ts`, `AdminWhatsAppOpenButton` |
| Dīlera «Sūtīt» | `lib/dealer-send-message.ts`, `wa.dealer_send.*` | `dealerSendWhatsappUrl` |
| Audits «Sūtīt» | `AdminAuditSendDialog`, šabloni `audits-send-template-defs` | `dealerSendWhatsappUrl` |
| Upsell / manuālā apmaksa | `lib/order-upsell.ts`, `wa.upsell.*` | `openWhatsAppChat` (API jau normalizē tālruni) |
| Klienta apmaksas saite | `lib/client-link.ts` | `buildClientLinkWhatsAppUrl` |
| Ātrais vērtējums | `wa.listing_peek` | `AdminWhatsAppOpenButton` + API prefill |
| IRISS PD piedāvājums | `lib/iriss-piedavajumi.ts` | `irissPdClientWhatsAppHref` |
| IRISS pasūtījuma piedāvājums | `lib/iriss-offer-client-link.ts` | `buildIrissOfferClientLinkWhatsAppUrl` |
| IRISS autoparka / loģistikas saite | `lib/iriss-car-share.ts` | `buildIrissCarShareWhatsAppUrl` |
| IRISS pasūtījumu redaktors | offer / share teksti | `IrissPasutijumsEditor.openWhatsappText` |
| Vietne | hero WA teksts, kājene | `lib/contact.ts`, `HeroOrderCardV6`, `WhatsAppFab` |

## Atradumi

### WA-001 · Fragmentēta `wa.me` implementācija

- **Vieta:** `lib/dealer-send-message.ts:136-139`, `lib/admin-whatsapp-phone.ts:40-44`, `lib/client-link.ts:330-337`, `lib/iriss-car-share.ts:172-176`, `lib/iriss-offer-client-link.ts:640-644`, `lib/iriss-piedavajumi.ts:494-496`, `components/admin/OrderDetailWorkspace.tsx:7104-7107`, `components/admin/IrissPasutijumsEditor.tsx:1625-1633`
- **Piemērs:** viens un tas pats klienta numurs `29 100 200` un teksts `Sveiki, Anna!` var dot `wa.me/37129100200` (PROVIN) un `wa.me/29100200` (IRISS car-share, ja numurs saglabāts bez valsts koda).
- **Risks:** dažāda tālruņa un URL loģika; grūti garantēt vienādu uzvedību visās admin pogās.
- **Ieteikums:** viens kanons `buildWaMeUrl(phoneRaw, text)` ar `normalizeWhatsAppPhoneDigits` un `encodeURIComponent`; pārējie importē.
- **2. solis:** ✅ `lib/whatsapp-wa-me-url.ts`; migrēti `dealer-send-message`, `client-link`, IRISS builderi, `admin-whatsapp-phone`, `OrderDetailWorkspace`, `IrissPasutijumsEditor`.

### WA-002 · Klienta apmaksas saite: ārzemju numurs kļūdaini saņem prefiksu `371`

- **Vieta:** `lib/client-link.ts:330-337`
- **Piemērs:** tālrunis `+370 612 34567` -> `buildClientLinkWhatsAppUrl` -> `https://wa.me/37137061234567?text=...` (nederīgs numurs).
- **Risks:** B2B / ārzemju klientam WhatsApp atver nepareizu kontaktu vai kļūdu.
- **Ieteikums:** lietot `normalizeWhatsAppPhoneDigits`; ja `null`, tikai `wa.me/?text=`.
- **2. solis:** ✅ caur `buildWaMeUrl`.

### WA-003 · IRISS `wa.me` bez LV prefiksa normalizācijas

- **Vieta:** `lib/iriss-car-share.ts:172-176`, `lib/iriss-offer-client-link.ts:640-644`, `lib/iriss-piedavajumi.ts:488-496`
- **Piemērs:** klienta tālrunis saglabāts kā `29100200` -> `https://wa.me/29100200?text=...` (bez `371`).
- **Risks:** WhatsApp neatver pareizo latviešu numuru; operators domā, ka poga ir salūzusi.
- **Ieteikums:** visur `normalizeWhatsAppPhoneDigits` (kā `irissPhoneWhatsAppDigits` pasūtījumu sarakstā).
- **2. solis:** ✅ `iriss-car-share`, `iriss-offer-client-link`, `iriss-piedavajumi` (`irissPdClientWhatsAppPhone` / `Href`).

### WA-004 · Pasūtījuma «ping» pēc e-pasta sūtīšanas: atsevišķs, hardkodēts WhatsApp teksts

- **Vieta:** `components/admin/OrderDetailWorkspace.tsx:7104-7108`, `7304`, `7388`
- **Piemērs:** `Labdien! PROVIN atskaite (ZZ999ZZ999ZZZZZZZ) ir nosūtīta uz Jūsu e-pastu.` neatkarīgi no tā, vai produkts ir MINI, AUDITS vai oficiālie dīlera dati.
- **Risks:** nepareizs produkta nosaukums; VIN ievietots tieši no pasūtījuma bez tā paša `reportReadyVinVar` filtra; nav saskaņots ar `whatsappPrefillReportReady`.
- **Ieteikums:** ģenerēt no `whatsappPrefillReportReady` / īsāka šablona ar `resolveReportReadyProductKind`; VIN tikai derīgam 17 zīmju VIN.
- **Lēmums Claude/Nils:** vai «ping» pēc sūtīšanas vispār vajag, vai pietiek ar galveno «gatavs» šablonu.

### WA-005 · IRISS PD WhatsApp viss vienā rindā

- **Vieta:** `lib/iriss-piedavajumi.ts:482-484`
- **Piemērs:** e-pasta melnrakstā ir rindkopas; WhatsApp iznāk `Sveiki! Nosūtu izskatīšanai Škoda Kodiaq, ja ir jautājumi... https://www.provin.lv/p/d/AbCd...` bez pārtraukuma pirms saites.
- **Risks:** garš teksts grūtāk lasāms; saite mazāk pamanāma.
- **Ieteikums:** nelietot `.replace(/\s+/g, " ")` uz visa teksta vai atstāt `\n` pirms `{saite}`.
- **Lēmums Claude/Nils:** īsā vienas rindas stils bija apzināts (P4 audits) - apstiprināt vai atļaut 2 rindas.

### WA-006 · IRISS PD: tikai latviešu WhatsApp, bez klienta valodas

- **Vieta:** `lib/iriss-piedavajumi.ts:475-485`, `buildIrissPdClientEmail` blakus (garāks LV e-pasts)
- **Piemērs:** klients ar telefonu `+49 ...` joprojām saņem `Sveiki! Nosūtu izskatīšanai BMW X3...` (nevis DE/EN).
- **Risks:** neatbilst PROVIN daudzvalodu klientu saziņai; IRISS brends atsevišķi no PROVIN (pareizi), bet valoda nav definēta.
- **Ieteikums:** ja PD klientam ir valoda/metadata, pievienot minimālus šablonus vai manuālu operatora rediģējumu pirms sūtīšanas.
- **Lēmums Claude/Nils:** vai IRISS PD paliek tikai LV.

### WA-007 · `wa.listing_peek` API prefill bez operatora komentāra

- **Vieta:** `lib/messages/whatsapp-prefill-server.ts:40-48`, `components/admin/AdminListingPeekPhoneField.tsx:26`
- **Piemērs:** poga «WhatsApp» uzreiz atver čatu ar tukšu `{{komentars}}` (serveris sūta `komentars: ""`), kamēr īsto tekstu komponē `AdminListingPeekCommentComposer` citā plūsmā.
- **Risks:** operators nospiež WA pirms komentāra sagatavošanas un nosūta tukšu / vispārīgu ziņu.
- **Ieteikums:** WA poga tikai pēc komentāra salikšanas, vai API pieņem `komentars` query parametru no UI.

### WA-008 · Garie dīlera «Sūtīt» WhatsApp šabloni un URL garums

- **Vieta:** `lib/messages/dealer-send-template-defs.ts:93-118`, patērētājs `dealerSendWhatsappUrl`
- **Piemērs:** «Dati gatavi» ar ieslēgtu AUDITS piedāvājumu + atsauksmi var pārsniegt ~1500-2500 rakstzīmes pēc `encodeURIComponent` (atkarībā no Stripe saites garuma).
- **Risks:** daži mobilie pārlūki / WhatsApp saīsina vai apgriež `?text=`; operators redz nepilnu ziņu.
- **Ieteikums:** īsāks WA variants (kā jau atsevišķi PDF nosūtīšanai); garo bloku atstāt e-pastam; mērīt encoded garumu testā.
- **Lēmums Claude/Nils:** cik daudz upsell teksta drīkst iet WA, ne tikai e-pastā.
- **2. solis:** ✅ `prepareWhatsAppTextForUrl` saīsina ar `(Teksts saīsināts.)` pirms `encodeURIComponent` (teksta saturs nemainīts, kamēr zem griesta).

### WA-009 · Statiska `wa.me` tālrunis publiskā HTML maketā

- **Vieta:** `public/p/k8n2qm4w.html:630-644`
- **Piemērs:** `waBase = "https://wa.me/37129502039?text="` + `encodeURIComponent(choiceText(v))` ar fiksētu PROVIN numuru.
- **Risks:** neatbilst `NEXT_PUBLIC_WHATSAPP_URL`; deploy vidē ar citu numuru makets maldina.
- **Ieteikums:** vai nu ģenerēt no env build laikā, vai dokumentēt kā vienreizēju demo (ne production ceļš).

### WA-010 · Vietnes peldošā WhatsApp bez konteksta teksta

- **Vieta:** `components/WhatsAppFab.tsx:45-46`, `105-108`, `lib/contact.ts:34-36`
- **Piemērs:** apmeklētājs spiež ikonu -> atver tukšu čatu ar PROVIN.LV numuru; salīdzināt ar `HeroOrderCardV6.tsx:206` (`?text=` ar `copy.waText`).
- **Risks:** zemāka konversija; nav auditējams produkta/VIN konteksts (pēc dizaina).
- **Ieteikums:** ne obligāti labot; ja vajag, vienots īss LV prefill no `messages`.
- **Lēmums Claude/Nils:** vai FAB paliek bez teksta.

### WA-011 · Brendings: PROVIN vs IRISS / Dzintarzeme

- **Vieta:** `lib/iriss-offer-client-link.ts:623-636` (`IRISS_OFFER_PUBLIC_BRAND`), `lib/admin-whatsapp-messages.ts` (`PROVIN`, «oficiālā dīlera dati»), `lib/dealer-data-source-note.ts` (īsais avota teksts)
- **Piemērs:** PROVIN WA: «Jūsu pasūtītie oficiālā dīlera dati...» + paraksts `PROVIN.LV`; IRISS: «Dzintarzeme Auto piedāvājums: Volvo XC90...»
- **Risks:** jau šobrīd šķirts pareizi; jauns kods var sajaukt parakstus vai «oficiālā dīlera dati» IRISS ziņā.
- **Ieteikums:** kodā saglabāt atsevišķus builderus; šablonu reģistrā `channel: "iriss"` neprovin šabloniem.
- **Lēmums Claude/Nils:** nav - fiksēts kā atbilstošs; uzraudzīt jaunos šablonus.

### WA-012 · URL kodēšana: jaunas rindas, `&`, `#`, emoji, latviešu burti

- **Vieta:** kanons `encodeURIComponent` gandrīz visur; izņēmums: `buildWhatsAppWebSendUrl` izmanto `URLSearchParams` (`lib/admin-whatsapp-phone.ts:32-36`)
- **Piemērs:** teksts `Rūsa & korozija?\nVIN: ZZ999ZZ999ZZZZZZZ\n😊` -> `wa.me/...?text=R%C5%ABsa%20%26%20...` (pareizi ar `encodeURIComponent`).
- **Risks:** zems, ja visi ceļi izmanto to pašu helperi; `URLSearchParams` arī kodē atbilstoši.
- **Ieteikums:** regression tests helperī ar LV, `&`, `#`, `%`, jaunām rindām un emoji.
- **2. solis:** ✅ `lib/whatsapp-wa-me-url.test.ts` un audita tests WA-012.

### WA-013 · Neaizpildīti šablona vietturi pēc renderēšanas

- **Vieta:** `lib/iriss-piedavajumi.ts:482-484` (`{auto}`, `{saite}`), vispārīgi `renderTemplateById` izvade admin pārrakstos
- **Piemērs:** ja `url` tukšs, teksts var saturēt `{saite}`; ja admin Blob atstāj `{{summa}}`, klients redz neaizvietotu mainīgo.
- **Risks:** uzticības zudums; reti, bet iespējams pie kļūdaina PD nosūtīšanas soļa.
- **Ieteikums:** pēc render validēt ar regex `\{\{?[a-z_]+\}?\}?` un bloķēt atvēršanu; PD builder fallback uz tukšu saiti neļaut sūtīt.
- **2. solis:** ✅ `sanitizeWhatsAppOutText` URL sagatavošanā (neatkarīgi no teksta redaktora).

### WA-014 · Summu formāts un valūta klienta tekstos

- **Vieta:** `lib/order-upsell.ts` (fallback `formatEurFromCents` -> `69,99 €`), `lib/admin-whatsapp-messages.ts:21-24` (noklusējums `24,99 €`), šabloni ar `{{summa}}`
- **Piemērs:** upsell WA satur `Jau samaksāts: 24,99 €`, `Papildu apmaksa: 75,00 €` - atbilst formātam.
- **Risks:** zems; operators manuāli var ierakstīt `$` vai `EUR` redaktorā.
- **Ieteikums:** turēt šablonu `sample` laukus ar komatu; upsell panelī hint par `NN,NN €`.

### WA-015 · Garie svītras simboli klienta tekstā

- **Vieta:** šabloni `lib/messages/*.ts`, `lib/admin-whatsapp-messages.ts`; testi `lib/admin-whatsapp-messages.test.ts`, `lib/order-upsell.test.ts`
- **Piemērs:** noklusējuma tekstos nav Unicode em dash; admin pārraksts var to ielikt.
- **Risks:** stila / eval kļūda (`unicode_dash`).
- **Ieteikums:** turpināt `applyProvinHumanDashes` servera renderī, ja vēl nav visur WA ceļā.

### WA-016 · Lietotāja / operatora ievades ievietošana tekstā

- **Vieta:** `AdminListingPeekCommentComposer` -> e-pasts; WA caur tukšu prefill (sk. WA-007); `AdminOrderUpsellPanel` / `AdminManualOrderPaymentPanel` - brīvi rediģējams `whatsappText`; `IrissPasutijumsEditor` - offer share teksts
- **Piemērs:** operators ieliek sludinājuma URL ar `&utm=...` vai klienta vārdu ar emocijzīmēm - nonāk `encodeURIComponent` (droši URL ziņā, bet saturs jāpārbauda acīm).
- **Risks:** nejauša PII supersēta; ļaunprātīgs saturs reti, bet iespējams iekšējā adminā.
- **Ieteikums:** neglabāt automātiski; atgādinājums UI «pārbaudi tekstu» jau ir; listing peek savienot ar komentāra lauku.

### WA-017 · Valoda: PROVIN plūsmas vs IRISS

- **Vieta:** `buildDealerSendMessage` + `lang: pdfLang` (`AdminDealerSendDialog.tsx`), `buildUpsellDraft` ar `lang` (`app/api/admin/order-upsell/route.ts:68-69`), `buildClientLinkWhatsAppText` ar `clientLinkCopy(opts.lang)`; IRISS - sk. WA-006
- **Piemērs:** Vācu B2B klients saņem dealer send WhatsApp no `localized-templates` DE, ja PDF valoda DE.
- **Risks:** IRISS daļa paliek LV; jauktās komandas jāsaprot, kur valoda tiek ņemta.
- **Ieteikums:** dokumentācija operatoriem; IRISS lēmums atsevišķi.

## Ko jau dara labi

- `normalizeWhatsAppPhoneDigits` ar `+`, `00`, 8 ciparu LV un ārzemju numuriem (`lib/admin-whatsapp-phone.ts`) un testi.
- `dealerSendWhatsappUrl` un admin «Sūtīt» lielākoties kodē ar `encodeURIComponent`.
- Dīlera produkts tekstā «oficiālā dīlera dati» atsevišķi no PROVIN AUDITS / MINI (`admin-whatsapp-messages`, `wa.report_ready.*`).
- Upsell un manuālās apmaksas API atdod jau normalizētu `phone` (`order-upsell`, `manual-orders/checkout`).
- WhatsApp pogas pēc noklusējuma **neko automātiski nesūta** - tikai atver melnrakstu (sk. `PiedavajumsDetail.tsx` komentārus).

## Nākamie soļi (3. solis, īsi)

1. WA-004 un WA-007 pēc Claude/Nils lēmuma (teksts / UX).
2. WA-005, WA-006, WA-009, WA-010 pēc prioritātes.
3. Atlikušos `it.todo` no `lib/whatsapp-templates-audit.test.ts` (11 parādi).