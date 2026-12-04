# Audits: attēlu un failu metadatu privātums un formātu apstrāde

Datums: 2026-12-04 (atjaunināts). Apjoms: PROVIN admin foto, IRISS piedāvājumi/STOCK, izsoļu arhīvs, serviss dokumenti, B2B dīlera sūtījumi, publiskās `/p/` bildes.

**2. solis (P2 labojumi):** `lib/image-meta-strip.ts` - Sharp `rotate()`, `keepIccProfile()`, bez EXIF; admin augšupielāde, IRISS Blob saglabāšana, e-pasta pielikumi, publiskais `v=full` lasīšanā.

Tests: `lib/image-meta-audit.test.ts`, `IMAGE_META_KNOWN_DEBT_COUNT = 1` (tikai migrācija vecajiem Blob).

## Kopsavilkums

| Joma | EXIF/GPS piemēram | Orientācija (HEIC/JPEG) | Piezīme |
|------|-------------------|-------------------------|---------|
| Admin foto POST (`jpegFromAdminPhotoUpload`) | PNG/WebP/HEIC/GIF pārākotējums noņem; **mazs JPEG paliek ar EXIF** | PNG/HEIC ceļš: `.rotate()`; **JPEG pass-through nerāda orientāciju**, pārlūki to lasa | P2 |
| Izsoļu lejupielāde (`auction-photo-fetch`) | Iet caur `jpegFromAdminPhotoUpload` | Kā admin | P2 ja saglabāts kā mazs JPEG |
| IRISS piedāvājums publiski `/p/.../photo/...` | `v=display`/`thumb` Sharp noņem; **`v=full` atdod Blob baitus** | Display/full ar EXIF Orientation atkarīgs no avota | P2 |
| STOCK no Dropbox | Dropbox thumbnail JPEG, kopējas uz Blob bez Sharp | Dropbox parasti normalizē | P3 |
| Klienta konsultācijas foto | Kompresija ar canvas noņem; **fallback passthrough** | Canvas ceļš pareizs | P2 |
| IRISS forma (pārlūks) | `createImageBitmap` + canvas noņem; **fallback dataUrl** | HEIC atkarīgs no pārlūka | P2 |
| Dīlera papildu faili e-pastā | **Neapstrādāti baiti** | Nav servera rotācijas | P2 |
| PROVIN atskaites PDF (HTML data URI) | Lieli attēli tiek pārākotēti; mazie paliek | `rotate()` lielajiem | P3 |
| GIF / pixel bomb | GIF -> viens JPEG kadrs; limits **12 MB** avotam, nav atsevišķa pikseļu griestā | Sharp noklusējuma limits | P3 |

## Atradumi

### P2 - Mazs JPEG admin ceļā saglabā EXIF (GPS, ierīce, laiks)

- **Kur:** `lib/admin-photo-normalize.ts` rindas 67-70 (`toJpegBuffer`: `if (kind === "jpeg") return raw`), izsauc visi admin POST maršruti, piem. `app/api/admin/cc-vin-photo/route.ts:120`, `listing-peek-photo/route.ts:60`, `consultation-slot-photo/route.ts:107`.
- **Pierādījums:** tests `mazs JPEG ar EXIF šobrīd paliek neapstrādāts` un `it.todo P2: admin JPEG...` failā `lib/image-meta-audit.test.ts`.
- **Ieteikums:** vienmēr pārbaudīt ar Sharp `.rotate().jpeg()` vai `withMetadata({})` bez EXIF, pat ja izmērs jau ietilpst; vai vismaz izņemt GPS/IFD0 sensitīvos tagus.

### P2 - Publiskā IRISS piedāvājuma `full` bilde bez metadatu tīrīšanas

- **Kur:** `lib/iriss-offer-client-link-load.ts` 112-125 (`readIrissOfferPublicPhoto` atgriež `file.bytes`); maršruts `app/p/[token]/photo/[attachmentId]/route.ts` (`Cache-Control: public, immutable`).
- **Konteksts:** `v=display` un `thumb` iet caur `renderIrissOfferDisplayImage` / `renderIrissOfferThumbJpeg` (`lib/iriss-offer-image-thumb.ts` 43-51) un parasti noņem EXIF. Hero noklusējums lieto `full` (`lib/iriss-offer-public-photo.ts` 44-49).
- **Ieteikums:** `full` nekad neservēt neapstrādātu Blob; vai obligāti tikai `display`/`webp` klientam.

### P2 - Klienta konsultācijas foto passthrough

- **Kur:** `lib/consultation-photo-client-compress.ts` 165-167 (`canPassthrough` atgriež oriģinālu failu, ja dekodēšana neizdodas).
- **Ieteikums:** serverī pirms glabāšanas vienmēr `jpegFromAdminPhotoUpload` (jau lieto consultation-slot-photo route), bet passthrough apiet kompresiju.

### P2 - IRISS piedāvājuma forma: neizdevusies kompresija

- **Kur:** `lib/iriss-offer-image-compress.ts` 114-122, 161-170 (`readFileAsDataUrl` bez pārākotēšanas).
- **Glabāšana:** `lib/iriss-pasutijumi-store.ts` 966-970 ieraksta `parsed.bytes` Blob kā ir.
- **Ieteikums:** servera pusē normalizēt visus `image/*` pielikumus saglabājot.

### P2 - Dīlera «papildu faili» e-pastā

- **Kur:** `lib/dealer-send-extra-files.ts` ~105 (kartē uz `{ bytes: a.content }` bez attēlu apstrādes); HEIC klientā var pārveidot (`components/admin/AdminDealerSendExtraFiles.tsx`), JPEG/PDF nē.
- **Ieteikums:** pirms SMTP pārveidot attēlus ar to pašu admin normalizāciju vai vismaz EXIF strip.

### P3 - Izsoļu PDF mazas JPEG kopijas bez re-encode

- **Kur:** `lib/auction-archive-offer-photos.ts` 211-212 (`shrinkAuctionArchivePdfPhoto` atgriež oriģinālu, ja ≤1600 px, ≤400 KB, orientation === 1).
- **Ieteikums:** EXIF noņemšana PDF iegulšanai pat “maziem” JPEG.

### P3 - Pikseļu “bumba” / animēts GIF

- **Kur:** `ADMIN_PHOTO_UPLOAD_MAX_SOURCE_BYTES` 12 MB (`lib/admin-photo-normalize.ts` 11); nav `limitInputPixels` konfigurācijas projektā (meklēts). GIF admin ceļā kļūst par vienu JPEG kadru (tests `GIF pārveido par JPEG`).
- **Ieteikums:** pirms Sharp skatīt `metadata().width/height` un noraidīt, piem. >25 MP; animētam GIF skaidri dokumentēt “tikai 1. kadrs”.

### P3 - Failu vārdi publiskos URL

- **Publiskās bildes:** `/p/<token>/photo/<uuid>` - bez klienta vārda failā (labs).
- **Pielikumu nosaukumi metadatos:** `IrissOfferAttachment.name` var būt `IMG_1234.jpg` (`lib/iriss-stock-photos.ts` 88-94); netiek rādīts publiskajā URL, bet var parādīties PDF/e-pastā.
- **Admin lejupielāde:** `Content-Disposition` ar faila nosaukumu, piem. `app/api/admin/iriss-autoparks-v2/serviss/.../faili/[fileId]/route.ts` - tikai autentificēts piekļuve.

### P3 - MIME pēc satura

- **Labs piemērs:** `lib/consultation-photo-client-compress.ts` 67-76 (`sniffImageKind`), `lib/admin-photo-magic.ts`.
- **Vājāks:** `lib/dealer-send-extra-files.ts` 37-41 (paplašinājums, ja deklarētais MIME nav allowlist).
- **Ieteikums:** B2B/dīlera ceļā pēc augšupielādes pārbaudīt baitu magic.

## PDF metadati (lasīts, PDF ģenerators nav mainīts)

- **IRISS pasūtījuma PDF:** tests pārbauda, ka `pdf-lib` `Author`/`Creator` nav ar personas vārdu; paraksts **Nils Valainis** ir **lapas saturs**, ne Info lauks (`lib/iriss-pasutijums-pdf.ts`, tests `lib/image-meta-audit.test.ts`).
- **Citi PDF:** `pdf-lib` `PDFDocument.create()` bez `setAuthor` - tipiski tukšs Creator vai bibliotēkas Producer; pilna kartēšana nākamajā solī, ja vajag CarVertical/AutoDNA vendor PDF.

## HEIC / orientācija

- **Serveris:** `heic-convert` + Sharp `.rotate()` (`lib/admin-photo-normalize.ts` 25-41, 58-59).
- **iPhone JPEG ar Orientation tag:** ja fails jau ir JPEG un mazs, **netiek rotēts** (`kind === "jpeg"` pass-through); pārlūki parasti attēlo pareizi, bet iegultie PDF/rīki var nē.
- **Pareiza uzvedība (tests):** PNG ar `orientation: 6` pēc `jpegFromAdminPhotoUpload` ir 120x240 un `orientation === 1`.

## Kur bildes tiek pārkodētas (EXIF parasti noņem)

1. `jpegFromAdminPhotoUpload` - viss, kas nav “mazs tīrs JPEG”.
2. `renderIrissOfferThumbJpeg` / `renderIrissOfferDisplayImage`.
3. `shrinkImageBytesForIrissPdf`, `shrinkAuctionArchivePdfPhoto` (daļa gadījumu), `report-pdf-image-downscale.ts`.
4. `blurDealerPhotoJpeg`, `checkcar-watermark-cover`, `iriss-autoparks-files.ts` servisa foto.
5. Klienta `consultation-photo-client-compress` un `iriss-offer-image-compress` (canvas).

## Kur bildes var palikt neapstrādātas

1. Mazs JPEG admin un izsoļu fetch ceļā.
2. Blob `putOfferBytes` no dataUrl/fetch/Dropbox (`iriss-pasutijumi-store.ts`).
3. `readIrissOfferPublicPhoto` `full` variants.
4. Dīlera e-pasta pielikumi.
5. Konsultācijas / IRISS formas fallback.

## Produkta lēmumi (it.todo testos)

- Vai obligāti pārākotēt visus publiski redzamos attēlus (EXIF/GPS).
- Vai `/p/` hero vienmēr tikai caur `display`, nevis `full` pass-through.

## Nākamais solis (ārpus šī PR)

- Labot P2 punktus pēc Nila/Claude lēmuma; palielināt `IMAGE_META_KNOWN_DEBT_COUNT` līdz it.todo izpildei; integrācijas tests ar fiksētām sintētiskām GPS EXIF baitiem bez īstām fotogrāfijām.