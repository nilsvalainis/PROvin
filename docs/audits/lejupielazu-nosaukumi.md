# Lejupielāžu failu nosaukumi un Content-Disposition audits

Datums: 2026-12-04. Apjoms: PROVIN un IRISS HTTP lejupielādes, e-pasta pielikumu nosaukumi, CSV/ZIP eksportu ārējie nosaukumi, pavadzīmju/piedāvājumu PDF **tikai** `Content-Disposition` un `filename` / `a.download`. **Nav** skarts PDF HTML/ģenerēšanas saturs.

Apzināti **neatkārtoti** citi auditi: CSV/injekcija (`csvinj`), ceļu traversācija ZIP (`pathtrav`), augšupielādes nosaukumi (`upload`), kešēšanas galvenes (`cachehdr`).

**2. solis (2026-12-04):** labots **DLN-005, DLN-006, DLN-009, DLN-011** ar `contentDispositionHeader`, `partnerB2bReportDownloadFilename`, `safeReportPdfFilename`. Atlikušais parāds: **DLN-001…004, 007, 008, 010** (`DOWNLOAD_FILENAME_KNOWN_DEBT_COUNT = 7`).

---

## DLN-001

| | |
|---|---|
| **Vieta** | `app/api/admin/iriss-pasutijumi/[id]/offer/[offerId]/print/route.ts:46-48`, `app/api/b2b-demo/orders/[id]/offer/[offerId]/pdf/route.ts:44`, `app/api/b2b-demo/orders/[id]/pdf/route.ts:39`, `app/api/admin/iriss-pasutijumi/[id]/print/route.ts` (caur `irissPasutijumsPdfContentDisposition` tikai pasūtījuma PDF, piedāvājums atsevišķi) |
| **Problēma** | Vienots nosaukums `piedavajums.pdf` / `pasutijums.pdf` bez pasūtījuma id, piedāvājuma id, VIN vai numurzīmes. |
| **Ietekme** | Vairākas lejupielādes mapē Lejupielādēs pārraksta vienu otru; B2B demo un IRISS operatori neatšķir failus. |
| **Ieteikums** | Vienots šablons, piem. `IRISS_piedavajums_<orderId>_<offerId>.pdf` vai `IRISS_<brand-model>_<date>.pdf` (ASCII). |
| **Risinājums** | **lēmums Claude/Nils** |

---

## DLN-002

| | |
|---|---|
| **Vieta** | `lib/iriss-pasutijumi-list-overview.ts:45-55` (`irissPasutijumsPdfFilename`); izmanto `app/api/admin/iriss-pasutijumi/[id]/print/route.ts:54-65`, `generated-document` saglabāšana |
| **Problēma** | Faila nosaukumā ir klienta vārds (`clientFirstName`), kā arī atstarpes un latviešu burti virsraksta daļā. |
| **Ietekme** | Personas dati lejupielādēs un Dropbox ģenerēto dokumentu mapēs; GDPR/ziņošanas risks; `Content-Disposition` vajag ASCII + `filename*`, bet vārds paliek redzams no `filename*`. |
| **Ieteikums** | Tikai auto/order: marka-modelis, `irissOrderRoomRef(id)`, datums; bez klienta vārda. |
| **Risinājums** | **lēmums Claude/Nils** |

---

## DLN-003

| | |
|---|---|
| **Vieta** | `app/api/admin/iriss-pasutijumi/[id]/dzintarzeme-tame/route.ts:44-63` |
| **Problēma** | `dzintarzeme-auto-tame-${date}.pdf` - tikai datums, bez pasūtījuma atsauces vai VIN. |
| **Ietekme** | Vairākas tāmes vienā dienā lejupielādēs sakrīt; zīmols «dzintarzeme» IRISS kontekstā (jaukti zīmoli). |
| **Ieteikums** | `DZA_tame_<roomRef>_<date>.pdf` vai līdzīgi bez juridiska nosaukuma. |
| **Risinājums** | **lēmums Claude/Nils** |

---

## DLN-004

| | |
|---|---|
| **Vieta** | `lib/admin-iriss-pasutijumi-backup-payload.ts:34-36`, `lib/iriss-pasutijumi-list-overview.ts:35-37` |
| **Problēma** | IRISS admin eksporti: `provin-iriss-pasutijumi-backup-*.zip/json`, saraksta PDF `provin-pasutijumu-saraksts-*.pdf`. |
| **Ietekme** | PROVIN zīmols IRISS operatora lejupielādēs (jaukti zīmoli ar ĪRISS/Dzintarzeme). |
| **Ieteikums** | Prefikss `iriss-` / `IRISS_` vai bez zīmola, tikai datums. |
| **Risinājums** | **lēmums Claude/Nils** |

---

## DLN-005

| | |
|---|---|
| **Vieta** | `app/api/admin/carvertical/pdf/route.ts:35-39`, `app/api/admin/autodna/fona/pdf/route.ts`, `app/api/admin/traficom/pdf/route.ts:31-35`, `app/api/admin/ltab/pdf/route.ts`, `app/api/admin/iriss-logistics/documents/[id]/route.ts:32-37` |
| **Problēma** | `content-disposition: inline; filename="${name}"` kur `name` no Dropbox/virsraksta ar `replace(/[^\w .-]+/g, "_")` (vai līdzīgi). **Nav** `filename*=UTF-8''`; diakritika kļūst par `_`, atstarpes paliek nosaukumā. |
| **Ietekme** | Outlook/Safari bieži nogriež vai saglabā ar nepareizu nosaukumu; latviešu virsraksts nav atjaunots RFC 5987 veidā. |
| **Ieteikums** | Lietot `contentDispositionHeader()` vai līdzvērtīgu: ASCII `filename=` + RFC 5987 `filename*`. |
| **Risinājums** | **labots 2. solis** – avota PDF un loģistikas skapītis lieto `contentDispositionHeader()` |

---

## DLN-006

| | |
|---|---|
| **Vieta** | `app/api/admin/iriss/waybill-requests/[id]/pdf/route.ts:17-19`, `lib/iriss-pasutijumi-list-overview.ts:58-67`, `app/api/admin/iriss-logistics/autoparks/files/[fileId]/route.ts:50`, `app/api/admin/iriss-logistics/autoparks/[id]/bundle/route.ts:40` |
| **Problēma** | Trīs atšķirīgas `Content-Disposition` implementācijas (lokāla `contentDisposition`, `irissPasutijumsPdfContentDisposition`, `contentDispositionHeader`, atsevišķi loģistikas route ar `filename="${name}"` bez ASCII normalizācijas pirms cite). |
| **Ietekme** | Neprognozējama ASCII/`filename*` uzvedība; grūti uzturēt vienādus noteikumus. |
| **Ieteikums** | Viena eksporta funkcija `lib/content-disposition.ts`; route tikai nodod pilno nosaukumu. |
| **Risinājums** | **labots 2. solis** – viens `contentDispositionHeader()` (arī waybill, IRISS print, generated-document, autoparks, autoparks-v2) |

---

## DLN-007

| | |
|---|---|
| **Vieta** | `lib/dealer-send-extra-files.ts:58-65`, `lib/email/notify-attachments-parse.ts:28-35` |
| **Problēma** | Divas politikas e-pasta pielikumiem: `dealerAttachmentFilename` saglabā atstarpes un latviešu burtus; `sanitizeAttachmentFilename` aizvieto ar `_` un ASCII. |
| **Ietekme** | Tieši augšupielādētie faili (`dealer-send-extra`) Outlook/Safari var rādīt citādi nekā servera ģenerētie PROVIN PDF; atstarpes/semikoli nosaukumā. |
| **Ieteikums** | Viena sanitizācija visiem sūtījumu pielikumiem; latviešu burti tikai caur `filename*`, ja vajag saglabāt oriģinālu. |
| **Risinājums** | **lēmums Claude/Nils** (vai saglabāt cilvēcīgos nosaukumus ar dokumentētu risku) |

---

## DLN-008

| | |
|---|---|
| **Vieta** | `lib/report-pdf-standards.ts:187-193` (`sanitizeAttachmentFileNameForReport`) |
| **Problēma** | Avota PDF sarakstā un iespējamā e-pasta nosaukumā nonāk «vēstures atskaite» ar latviešu burtiem. |
| **Ietekme** | Nav centrālā `filename*` HTTP slāņa; atkarīgs no pasta klienta; neatbilst PROVIN ASCII+VIN shēmai citur. |
| **Ieteikums** | ASCII variants, piem. `VESTURES_ATSKAITE_<VIN>.pdf` vai izmantot `buildReportPdfFilename`. |
| **Risinājums** | **lēmums Claude/Nils** |

---

## DLN-009

| | |
|---|---|
| **Vieta** | `app/api/partner/report/[sessionId]/route.ts:54-62` |
| **Problēma** | Ja nav `clientReportFilename`, fallback `PROVIN_atskaite.pdf` bez VIN. |
| **Ietekme** | B2B partneris ar vairākiem failiem var sajaukt lejupielādes (zīmols «PROVIN» ir pareizi B2B, bet trūkst atšķirības). |
| **Ieteikums** | Fallback `PROVIN_BUSINESS_<VIN>.pdf` no pasūtījuma VIN. |
| **Risinājums** | **labots 2. solis** – `partnerB2bReportDownloadFilename()` + `buildProvinBusinessPdfFilename(vin)` |

---

## DLN-010

| | |
|---|---|
| **Vieta** | `components/admin/IrissPasutijumsEditor.tsx:209-212`, `components/admin/IrissListDrawer.tsx:208`, `components/admin/DzintarzemeTameSection.tsx:78-81` |
| **Problēma** | Klienta pusē `a.download = ...` no UI virsraksta vai fiksēta virkne, ne vienmēr no `Content-Disposition` (atšķirībā no `AdminOrdersExportButton`, kas lasa galveni). |
| **Ietekme** | Ja servera nosaukums labots, pārlūka «Saglabāt kā» nosaukums var atšķirties; IRISS bildes ZIP `year-bildes.zip` bez sludinājuma slug. |
| **Ieteikums** | Vienmēr parsēt `Content-Disposition` vai kopīgs `lib/download-filename.ts` helper frontendam. |
| **Risinājums** | **lēmums Claude/Nils** |

---

## DLN-011

| | |
|---|---|
| **Vieta** | `app/api/admin/report-pdf/route.ts:60-64` (GET PDF no Blob) |
| **Problēma** | `filename` = Blob ceļa mape bez laika prefiksa (`replace(/^\d+-/, "")`), bet forma nav garantēta `buildReportPdfFilename`; var būt pagaidu izmēģinājumu nosaukumi. |
| **Ietekme** | Neatbilstoši vai dubulti nosaukumi admin lejupielādēs. |
| **Ieteikums** | GET pielietot `safeReportPdfFilename` pirms galvenes. |
| **Risinājums** | **labots 2. solis** – GET `safeReportPdfFilename` + `contentDispositionHeader` |

---

## DLN-OK

| Apgabals | Kāpēc OK |
|---|---|
| `lib/audit-report-pdf-filename.ts` | Viena shēma PROVIN PDF: `PRODUKTS_VIN[_VALODA].pdf`, ASCII, VIN; B2B `PROVIN_BUSINESS` bez `.LV`. |
| `lib/client-report-link-store.ts` + `/api/atskaite/[token]` | `safeClientReportPdfFilename` pirms klienta saites; `inline` / `attachment` ar `?dl=1`. |
| `lib/content-disposition.ts` + `app/api/admin/iriss-pavadzimes/[id]/pdf/route.ts` | ASCII `filename=` + `filename*` latviešu nosaukumiem (pavadzīmes indekss). |
| `lib/iriss-waybill-pdf.ts` (`waybillDropboxFileName`) | `P<numurs>_<marka>_<numurzīme>.pdf`, atšķirams; waybill PDF route ar `filename*`. |
| `lib/admin-orders-backup.ts` (`ordersBackupFilename`) | ASCII `provin-orders-backup-YYYY-MM-DD.zip`; ZIP iekšā `meta.json`, `drafts/`, `invoices/` ar drošiem segmentiem (pathtrav atsevišķi). |
| `lib/iriss-listings-photos-zip.ts` | ZIP iekšā `foto-01.jpg` u.c.; ārējais nosaukums caur `listingOfferSlug` (ASCII). |
| `app/api/invoice/download/route.ts` | `invoice-<numurs>.pdf`, `attachment`, sanitizēts. |
| `lib/report-pdf-constants.ts` (`safeReportPdfFilename`) | Ķeksējas ID rakstzīmes POST ģenerēšanai. |
| `lib/iriss-autoparks.ts` (`autoparksDownloadName` / `autoparksBundleName`) | Diakritika noņemta, atdalītājs `-`, VIN pēdējie 6; loģistikas route jau lieto `filename*` (DLN-006 konsolidācija). |
| E-pasta PROVIN atskaites | `notify-report-ready-*.test.ts`, `buildProvinAuditPdfFilename` - VIN, bez `.LV` B2B Business failos. |
| B2B zīmols failu nosaukumos | Nav atrasts `PROVIN.LV` vai `.LV` pielikumu/HTTP nosaukumos (tikai `PROVIN_*`). |

---

## Pārskats pa kanāliem (inventārs)

| Kanāls | Galvenie faili |
|---|---|
| Klienta atskaite | `/api/atskaite/[token]`, `lib/client-report-link.ts` |
| B2B partneris | `/api/partner/report`, `/api/partner/invoice`, `b2b-demo` PDF |
| Admin PROVIN | `/api/admin/report-pdf`, avotu PDF (CarVertical u.c.), eksporti `orders/export`, `dealer-check`, `auction-archive-offer` |
| E-pasts | `lib/email/notify-attachments-parse.ts`, `dealer-send-extra-files.ts`, `buildReportPdfFilename` |
| IRISS pasūtījumi | `print`, `offer/print`, `dzintarzeme-tame`, `export`, `generated-document` |
| IRISS pavadzīmes | `iriss-pavadzimes/pdf`, `iriss/waybill-requests/pdf` |
| IRISS loģistika / autoparks | `iriss-logistics/autoparks/*`, `iriss-autoparks-v2/.../faili` |
| IRISS sludinājumi | `iriss-listings/photos-zip` |

---

## Nākamais solis (3. fāze)

Saskaņot ar Nila/Claude lēmumu jaunos nosaukumu šablonus un implementēt **DLN-001…004, 007, 008, 010**. Pēc izmaiņām: atjaunināt `DOWNLOAD_FILENAME_KNOWN_DEBT_COUNT` un noņemt atbilstošos `it.todo`.