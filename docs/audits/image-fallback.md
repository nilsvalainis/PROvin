# Attēlu fallback audits (PROVIN + IRISS)

Datums: 2026-12-04. Apjoms: admin + publiskā vietne (desktop un mobilais). **Nav** PDF ģenerēšanas/koda, nav e-pasta HTML izkārtojuma pārstrādes šajā solī.

Šis dokuments ir **tikai audits**. 2. solī (PR #1769) implementēti **drošie** punkti; publiskā galerija un politikas lēmumi paliek atvērti.

## Statuss pēc 2. solīša (PR #1769)

| ID | Statuss |
| --- | --- |
| IMG-001 … IMG-003 | atvērts (vienots publiskais placeholder, Dizaineris) |
| IMG-004 … IMG-020 | salabots (`onError`, esošs pelēks/tukšums/teksts) |
| IMG-021 | atvērts (`remotePatterns` / hostu politika) |
| IMG-022 | atvērts (publiskā `/a/` lapa) |
| IMG-023 | atvērts (e-pasta URL politika) |
| IMG-024 | atvērts (kešs + saistība ar IMG-001) |
| IMG-025 | salabots |
| IMG-026 | atvērts (rich editor lēmums; skeneris) |

Helperi: `lib/img-on-error-once.ts`, `components/admin/AdminFallbackImg.tsx`.

## Saistītie auditi (nedublē)

| Temats | Kur skatīties | Šī audita robeža |
| --- | --- | --- |
| CLS / hero SSR | `docs/audits-2026-10/darba-uzdevums.md` (P3), `docs/audits-2026-10/nakts-atskaite-2026-10-28.md` | Neatkārtojam mērījumus; attēlu fallback ir atsevišķi no layout CLS. |
| Admin / IRISS perf, `IrissLazyImage`, CDN width | `docs/perf-audit.md` (§ uzlabojumi IRISS LIST) | Nedublējam `listingDisplayImageUrl` / `unoptimized` next/image pamatnostādnes. |
| mobile.de Akamai / `yams-proxy` | `docs/mobile-de-akamai.md`, `lib/marketplace/image-url.ts` | URL pārveidošana jau ir; šeit tikai UI fallback, ja CDN atbilde tomēr ir 404. |
| Pieejamība (aria, kontrasts) | `docs/audits-2026-10/darba-uzdevums.md` (P5), dizaina skills | Šeit tikai `alt` / salauzta ikona kontekstā. |
| imgproxy | Nav atsevišķa repo audita | Next/Vercel attēlu ceļš un `remotePatterns` - zemāk IMG-021. |

## Metodika

- Statiska koda pārbaude: `<img>`, `next/image`, `background-image`, dokumentu sīktēli, avotu logo, operatora augšupielādes, e-pasta veidņu `<img>`.
- Bez reāla tīkla, bez maksas API, bez administrācijas sesijas. Izsoļu piemēros tikai hostu tips (`img-pa.auto1.com`, `images.openlane.eu`), ne īsti lotu URL.
- Meklēts: nav `onError` / vizuāla aizvietošana, fallback cilpa (nav atrasta), trūkst `width`/`height` (CLS risks), tukšs vai dekoratīvs `alt`, ārējs URL ārpus `remotePatterns`, galerija bez 0 bilžu aizsardzības, saraksta sīktēlis bez `sizes` (next/image).

Leģenda **darbībai**:

- **drošs** - tehnisks labojums bez jauna vizuāla dizaina (pelēks fons, esošs SVG, teksta fallback).
- **lēmums Claude/Nils** - ja vajag jaunu placeholder / zīmola vienotu „nav bildes” maketu (Dizaineris).

---

### IMG-001

- **Vieta:** `components/iriss-offer-public/IrissOfferPublicGallery.tsx:432-446`
- **Problēma:** Hero `full` `<img>` bez `onError`. Kļūda atstāj pelēku laukumu (thumb slānis paliek redzams tikai līdz `onLoad`).
- **Ietekme:** Publiskā piedāvājuma `/p/[token]` un `/p/d/[token]` lapa (mobilais + desktop).
- **Ieteikums:** `onError` + vienots placeholder (kā admin galerijas pelēkais fons) vai paslēpt hero un rādīt ziņu.
- **Darbība:** lēmums Claude/Nils (vienots publiskais „nav bildes” izskats).

### IMG-002

- **Vieta:** `components/iriss-offer-public/IrissOfferPublicGallery.tsx:491-499`
- **Problēma:** Sīktēlu josla bez `onError`.
- **Ietekme:** Klienta piedāvājums, sīktēli ar salauztu ikonu.
- **Ieteikums:** `onError` + `bg-[#f4f4f5]` jau ir; aizvietot ar tukšu šūnu vai ikonu.
- **Darbība:** drošs.

### IMG-003

- **Vieta:** `components/iriss-offer-public/IrissOfferPublicGallery.tsx:545-552`
- **Problēma:** Lightbox pilnā izmērā bez `onError`.
- **Ietekme:** Publiskā galerija pilnekrānā.
- **Ieteikums:** Kā IMG-001, lightbox teksts „Bilde nav pieejama”.
- **Darbība:** drošs (kopēt `PdPhotoSorter` `pd-ps-broken` semantiku).

### IMG-004

- **Vieta:** `components/admin/IrissListDrawer.tsx:308-314`
- **Problēma:** Izsoļu drawer hero (Auto1 / Openlane / Autobid CDN) bez `onError`; URL var novecot pēc izsoles.
- **Ietekme:** IRISS LIST admin, mobilais un desktop.
- **Ieteikums:** `onError` + tāds pats pelēks bloks kā `IrissListingCardPhotoGallery` hero tukšumā (`bg-slate-50`).
- **Darbība:** drošs.

### IMG-005

- **Vieta:** `components/admin/IrissListDrawer.tsx:350`
- **Problēma:** Sīktēlu strip bez `onError`.
- **Ietekme:** LIST drawer navigācija.
- **Ieteikums:** Kā IMG-004.
- **Darbība:** drošs.

### IMG-006

- **Vieta:** `components/admin/IrissBrandLogoSlot.tsx:45-63`
- **Problēma:** OEM logo `<img>` bez `onError`; ir tikai `!src` teksta fallback.
- **Ietekme:** IRISS saraksti, virsraksti (mobilais blīvs).
- **Ieteikums:** `onError` -> `irissBrandFallbackLabel(brandModel)`.
- **Darbība:** drošs.

### IMG-007

- **Vieta:** `components/admin/iriss-logistika/IrissAuctionLogo.tsx:17`
- **Problēma:** Nav `onError`, kamēr `components/admin/IrissAuctionLogo.tsx:53` jau ir `setBroken` + teksts.
- **Ietekme:** Loģistikas karte / popup (desktop + mobilais).
- **Ieteikums:** Vienot ar admin `IrissAuctionLogo` vai kopīgs `lib/` helpers.
- **Darbība:** drošs.

### IMG-008

- **Vieta:** `components/admin/AdminListingAnalysisPhotos.tsx:217-224`, `1004+`
- **Problēma:** Operatora sludinājuma / PDF foto režģis un lightbox bez `onError`.
- **Ietekme:** PRO pasūtījuma workspace.
- **Ieteikums:** `onError` + pelēks `li` fons (jau ir `bg-black/[0.06]`).
- **Darbība:** drošs.

### IMG-009

- **Vieta:** `components/admin/AdminListingCoverPhoto.tsx:150-154`
- **Problēma:** PDF augšas bildes priekšskats bez `onError`.
- **Ietekme:** Operators redz salauztu ikonu pēc Blob dzēšanas vai nepareiza ID.
- **Ieteikums:** `onError` -> atkal rādīt „Ievilc vai izvēlies bildi”.
- **Darbība:** drošs.

### IMG-010

- **Vieta:** `components/admin/AdminListingPeekPhotos.tsx:177-181`
- **Problēma:** Listing peek sīktēli (11x11) bez `onError`.
- **Ietekme:** PRO mini/galvenais workspace.
- **Ieteikums:** Kā IMG-009.
- **Darbība:** drošs.

### IMG-011

- **Vieta:** `components/admin/AdminDealerPhotos.tsx:155-161`, `308`
- **Problēma:** Dīlera foto sīktēli bez `onError`.
- **Ietekme:** Dīlera datu bloks admin.
- **Ieteikums:** `onError` + blur placeholder saglabāts.
- **Darbība:** drošs.

### IMG-012

- **Vieta:** `components/admin/AdminPhotoLightbox.tsx:271-281`, `311`
- **Problēma:** Universālā lightbox bez `onError` (izsole, dīleris, avoti).
- **Ietekme:** Visi admin lightbox (mobilais swipe).
- **Ieteikums:** `onError` + īss virsraksts „Bilde nav ielādējusies”.
- **Darbība:** drošs.

### IMG-013

- **Vieta:** `components/admin/AdminAuctionArchive.tsx:233`, `components/admin/AdminAuctionArchiveView.tsx:369-373`
- **Problēma:** Arhīva / TheCarAPI foto sīktēli bez `onError` (proxy API vai ārējs cache).
- **Ietekme:** Izsoļu arhīva piedāvājums admin.
- **Ieteikums:** `onError` + pelēks `figure`.
- **Darbība:** drošs.

### IMG-014

- **Vieta:** `components/admin/IrissOfferImageSorter.tsx:106`, `398`
- **Problēma:** Piedāvājuma foto kārtošana bez `onError`.
- **Ietekme:** IRISS piedāvājumu sagatavošana.
- **Ieteikums:** Kā `PdPhotoSorter` `onBroken`.
- **Darbība:** drošs.

### IMG-015

- **Vieta:** `components/admin/iriss-piedavajumi/PiedavajumiList.tsx:43`
- **Problēma:** Saraksta `pd-thumb` (`/api/admin/iriss-piedavajumi/.../foto/0`) bez `onError`.
- **Ietekme:** Piedāvājumu saraksts admin (mobilais).
- **Ieteikums:** `onError` -> CSS klases bez `<img>` (tukšs kvadrāts).
- **Darbība:** drošs.

### IMG-016

- **Vieta:** `components/admin/iriss-piedavajumi/PdPhotoSorter.tsx:344`, `391`
- **Problēma:** Drag overlay un lightbox `<img>` bez `onBroken` (režģa elements to lieto).
- **Ietekme:** Piedāvājumu foto admin.
- **Ieteikums:** Pieslēgt `onError={onBroken}` vai `broken.has(...)`.
- **Darbība:** drošs.

### IMG-017

- **Vieta:** `components/admin/iriss-autoparks-v2/DocThumb.tsx:80`
- **Problēma:** Attēla dokumentam nav `onError`; PDF zaru aizsargā pdf.js + `PdfIcon`, bet augšupielādēts JPEG/PNG nē.
- **Ietekme:** Autoparks v2 Dokumenti (admin, mobilais skeneris).
- **Ieteikums:** `onError` -> `setState("fail")` un kopīgs placeholder ar PDF.
- **Darbība:** drošs.

### IMG-018

- **Vieta:** `components/admin/iriss-autoparks-v2/ServissPhone.tsx:288`, `AutoparksV2PhotoPicker.tsx:106`, `AutoparksV2TitlePhoto.tsx:30`
- **Problēma:** STOCK / kandidātu `<img>` bez `onError` (atšķirībā no `ui.tsx` `CarImg`).
- **Ietekme:** Autoparks v2 serviss un titulbilde.
- **Ieteikums:** Kopīgs `CarImg` pattern vai `onError` + `CarPlaceholder`.
- **Darbība:** drošs (atkārtot esošo `CarPlaceholder`).

### IMG-019

- **Vieta:** `components/admin/IrissScanFinds.tsx:114`, `components/admin/AdminVinScanResultCards.tsx:113`, `132`, `components/admin/vin-scan-v4/AdminVinScanV4.tsx:330`
- **Problēma:** VIN SCAN / skenējuma kartīšu ārējie `photoUrl` bez `onError`.
- **Ietekme:** VIN SCAN admin (mobilais + desktop).
- **Ieteikums:** `onError` + fons `bg-[#e9e9ee]` (kā `AdminAtraParbaudeFacts`).
- **Darbība:** drošs.

### IMG-020

- **Vieta:** `components/business-link/BusinessPartnerLinkPage.tsx:156`, `184-189`
- **Problēma:** Partnera logo, auto `imageUrl` un `background-image` bez kļūdu apstrādes; `alt=""` auto bildē.
- **Ietekme:** B2B partnera publiskā saite (mobilais + desktop).
- **Ieteikums:** `onError` paslēpt `<img>`; fons tikai ja bilde ielādējās; `alt` no auto nosaukuma.
- **Darbība:** drošs (teksta bloks jau ir).

### IMG-021

- **Vieta:** `components/b2b/B2bPartnerCatalog.tsx:64` (un citi `next/image` ar **tikai** `/brand/*`, `/public/*`), partnera ārējie logo: `components/admin/AdminB2bPartnerEmbed.tsx:145`
- **Problēma:** `next/image` darbojas tikai ar `remotePatterns` (`next.config.ts:96-100` - izsoļu CDN). Partnera `/logo` URL ārpus saraksta jau iet caur parasto `<img>` bez fallback.
- **Ietekme:** B2B admin embed, ārēji logo hosti.
- **Ieteikums:** Centralizēts `SafeImage` vai `onError` visām ārējām `<img>`; `remotePatterns` paplašināšana tikai pēc whitelist lēmuma.
- **Darbība:** lēmums Claude/Nils (hostu politika).

### IMG-022

- **Vieta:** `components/iriss-car-share-public/IrissCarSharePublicView.tsx:50`
- **Problēma:** Publiskais `/a/[token]/foto` bez `onError` un bez viettura; `alt=""`.
- **Ietekme:** IRISS auto koplietošanas publiskā lapa (mobilais).
- **Ieteikums:** `onError` + pelēks `rounded-[22px]` bloks; īss `alt`.
- **Darbība:** lēmums Claude/Nils (vai rādīt auto karti bez bildes).

### IMG-023

- **Vieta:** `lib/email/auction-archive-email.ts:220`, `lib/email/html-templates.ts:353`
- **Problēma:** E-pastā iekļauti tieši `https://` izsoļu / arhīva attēlu URL (beidzas) un `cid:` inline bez fallback e-pasta klientā (nav `onError` HTML).
- **Ietekme:** Klienta iesūtne (ne web UI).
- **Ieteikums:** Turpināt kopēt uz Blob/PDF pielikumu (jau daļēji); e-pastā nelietot ārējos CDN URL - tikai hostētas miniatūras.
- **Darbība:** lēmums Claude/Nils (e-pasta produkta politika).

### IMG-024

- **Vieta:** `lib/iriss-offer-public-photo.ts:15` (`Cache-Control: immutable`), foto API maršruti `/p/.../photo/...`
- **Problēma:** Ilgs kešs + dzēsta Blob / novecojis fails -> pārlūks ilgi rāda 404 bez servera puses „gone” placeholder.
- **Ietekme:** Publiskais piedāvājums, atkārtoti apmeklējumi.
- **Ieteikums:** Īsāks `max-age` kļūdu atbildei vai versijas query pie dzēšanas; UI `onError` (IMG-001..003).
- **Darbība:** drošs (kešs) + UI lēmums kopā ar IMG-001.

### IMG-025

- **Vieta:** `components/IrissYoutubePreview.tsx:45-53`
- **Problēma:** YouTube `i.ytimg.com` thumbs bez `onError` (reti, bet iespējams).
- **Ietekme:** Admin / mārketinga embed.
- **Ieteikums:** `onError` -> vienkāršs pelēks fons ar play pogu.
- **Darbība:** drošs.

### IMG-026

- **Vieta:** `components/admin/AdminInternalRichCommentEditor.tsx:597` (`backgroundImage` no lietotāja HTML), `components/admin/iriss-autoparks-v2/Scanner.tsx:142` (`blob:` / `data:` URL miniatūrās)
- **Problēma:** `background-image` bez error notikuma; salauzts URL = tukšs rāmis. Rich editor saturs ir sanitizēts, bet attēla 404 netiek maskēts.
- **Ietekme:** Admin komentāri, dokumentu skeneris (mobilais).
- **Ieteikums:** Skenerim pietiek ar lokālo URL; editoram - pāriet uz `<img onError>` vai CSS fallback krāsu.
- **Darbība:** drošs (editor), lēmums Claude/Nils (vai mainīt renderēšanu).

---

## IMG-OK (esošā pareizā uzvedība)

| Vieta | Kas jau strādā |
| --- | --- |
| `components/admin/iriss-autoparks-v2/ui.tsx` `CarImg` | `CarPlaceholder` zem `<img>`, `onError`, hidratācijas aizsardzība pret 404 pirms React. |
| `components/admin/IrissAuctionLogo.tsx` | `onError` -> teksta zīme. |
| `components/admin/IrissLazyImage.tsx` + `IrissListingCardPhotoGallery.tsx` | `onError` tiek padots; tukšs hero -> `bg-slate-50`; `photos.length === 0` -> nav hero avārijas. |
| `components/admin/iriss-piedavajumi/PdPhotoSorter.tsx` (režģis) | `onBroken`, `pd-ps-broken` teksts. |
| `components/admin/iriss-autoparks-v2/FileModal.tsx` | `onError` -> `imgFailed`, PDF režīms. |
| `components/admin/AdminDealerSendExtraFiles.tsx` | `onError` -> `broken`, atgriežas pie ikonas. |
| `lib/iriss-listing-image.ts` | CDN width / `imagecache` samazināšana; `listingImageHostnameAllowed` saskaņots ar `next.config.ts` `remotePatterns`. |
| `lib/marketplace/image-url.ts` | `m.mobile.de/yams-proxy` -> `img.classistatic.de` (sk. `docs/mobile-de-akamai.md`). |
| `components/iriss-offer-public/IrissOfferPublicView.tsx:52` | `hasPhotos` -> galerija netiek montēta bez bilžu. |
| `components/iriss-piedavajumi/PdClientView.tsx` | Piedāvājuma klienta skats izmanto to pašu galeriju ar servera `urlMap`. |
| `lib/email/email-layout.ts` | Statiskās ikonas `provin.lv/email/*.png` ar `width`/`height`. |
| `components/admin/mobile/MenuIcons.tsx` | Lokāli `/admin/menu/*` SVG/PNG ar fiksētu izmēru. |
| `components/iriss-offer-public/DzintarzemeOfferBrandLogo.tsx` | Lokāls zīmols ar `width`/`height` (next/image). |

## Nākamais solis (ārpus šī PR)

1. Dizaina lēmums par vienotu „nav bildes” placeholder publiskajām lapām (IMG-001 … IMG-003, IMG-022).
2. B2B / partneru ārējo logo hostu politika un `remotePatterns` (IMG-021).
3. E-pasta ārējo URL samazināšana (IMG-023); kešs + UI (IMG-024).
4. Rich editor attēlu renderēšana (IMG-026).

Testu reģistrs: `lib/image-fallback-audit.test.ts` (`IMAGE_FALLBACK_KNOWN_DEBT_COUNT` = 26, `IMAGE_FALLBACK_OPEN_TODO_COUNT` = atvērtie `it.todo`, guard testi IMG-OK).