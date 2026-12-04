# Augsta riska PR neatkarīgais otrā skatījuma koda audits (2026-12-04)

- **Datums:** 2026-12-04
- **Bāze (`origin/main`):** `32fe88d46`
- **Koordinators:** Claude «galvenais»
- **Pārbaudītie PR (8):** `#1721`, `#1574`, `#1618`, `#1604`, `#1584`, `#1642`, `#1726`, `#1770`
- **Automatizētie krītošie/todo testi:** `lib/risk-review-2026-12-04.test.ts`

## Kopējais kopsavilkums

Neviens no 8 pārbaudītajiem PR pašreizējā stāvoklī nav gatavs bez nosacījumiem tūlītējam merge uz `main`:

- **4 PR ir «nē» (bloķējoši P0/P1 defekti):** `#1721` (3x P0 datu pārrakstīšanas / vienlaicīguma defekti + 6x P1), `#1604` (latviešu `jūdzes` drukas kļūda `jūdž`, 10x decimālo skaitļu kļūda, bez CI), `#1726` (`localhost:3000` klienta CTA bez `NEXT_PUBLIC_SITE_URL`, React hidrācijas kļūda `/b/[token]`), `#1770` (salauzta mobilā «Atpakaļ» poga SPA sesijās un dubulta ne-kešota I/O / rakstīšana `generateMetadata`).
- **4 PR ir «ar nosacījumu» (konkrēti P1 labojumi un/vai CI pārbāze pirms merge):** `#1574`, `#1618`, `#1584`, `#1642`.

### Starp-PR riski un CI stāvoklis

1. **Stacked PR bez GitHub Actions CI (`test`):** `.github/workflows/ci.yml` palaižas tikai pret `branches: [main]`. PR `#1618` (bāze `#1617`), `#1604` (bāze `#1602`) un `#1642` (bāze `#1639`) ir atvērti pret ne-`main` zariem, kuru vecākie PR joprojām ir atvērti, tāpēc `test` CI tiem **nav palaists ne reizi**. Pirms merge visi trīs jāpārbāzē uz `main` (vai jāsapludina pēc vecāka PR ar pilnu CI).
2. **Failu konflikti starp atvērtiem PR:**
   - `app/api/listing-peek/route.ts`: maina gan `#1584`, gan `#1642` (pārklājas `POST` imports un 78.-96. rinda).
   - `app/api/partner/orders/bulk/route.ts`: maina gan `#1574`, gan `#1584`.
3. **Svaigie merge ar `main` (`#1726` commit `6cc1b93fa`, `#1770` commit `62c6f629a`):** abi merge ar `origin/main` ir tīri, `main` izmaiņas nav pazaudētas, taču pašu PR loģikā ir P1 defekti.
4. **Publiskā repo higiēna:** reāli personas dati vai noslēpumi nevienā no 8 PR netika atrasti; nelieli stila pārkāpumi testos (`a@b.lv` PR `#1584`, `AB-1234` PR `#1770` un Unicode domuzīmes U+2013/U+2014 PR `#1721`, `#1617` un `#1639`).

---

## Kopsavilkuma tabula pa PR

| PR | Augstākais risks | Galvenie `fails:rinda` | Īss atradumu apraksts | Galvenais ieteikums pirms merge | Drošs merge |
|----|------------------|------------------------|------------------------|---------------------------------|-------------|
| `#1721` | **P0** | `lib/pkd-commission-invoice-store.ts:303-304`, `lib/blob-json-cas.ts:53,95-110`, `lib/blob-if-match-put.ts:43`, `app/api/admin/order-draft/seed-from-stripe/route.ts:92-104`, `app/api/admin/*-photo/route.ts`, `lib/cron-run-lock.ts:66-70`, `lib/listing-peek-store.ts:441-465` | 3x P0: (1) PKD skaitītājs bez migrācijas atiestata numerāciju uz `PKD-2026-001` un pārraksta esošos rēķinus (`allowOverwrite: true`); (2) duālā rakstīšana (Blob+FS) padod Blob ETag uz `writeFsConditional`, izraisot 6x Blob mutācijas un kļūdu; (3) pirmajā rakstīšanā `seen: false` kļūst par `allowOverwrite: true` (nav create-if-absent). Plus 6x P1 (CC-011 miris `expectedWorkspaceRevision`, CC-019 norītas `del` kļūdas, CC-004/CC-009 nenomigrēti izsaucēji, `.tmp` ms sadursme, `index.json` pirms JPEG, klusinātas cron lock kļūdas). | Sadalīt un salabot visus 3 P0 un 6 P1: inicializēt PKD skaitītāju no esošajiem rēķiniem + `allowOverwrite: false`; atdalīt Blob/FS ETag; labot `seen: false` uz `allowOverwrite: false`; migrēt CC-004/CC-009/CC-011/CC-019 izsaucējus un pievienot integrācijas testus. | **nē** |
| `#1574` | **P1** | `lib/unified-mileage.ts:1719-1722` (main `:1680`), `lib/dealer-data-job-merge.ts:148`, `lib/iriss-waybill-warm.test.ts` | Funkcionāla regresija `parseCitiAvotiMileageFromComments`: `if (date && odometer && country)` klusām izmet tabulas rindas ar tukšu valsts kolonnu (`"15.04.2024 \| 142 000 km \| "`), kuras iepriekš tika saglabātas ar `country: ""`. Testi nepārklāj `parseCitiAvotiMileageFromComments` un `collectUnifiedMileageRows`. Konflikts ar `#1584` failā `app/api/partner/orders/bulk/route.ts`. | Mainīt nosacījumu uz `if (date && odometer && country !== undefined)` (vai `country: cols[2] ?? ""`), pievienot testu tukšai valsts kolonnai un noņemt 4 jaunos `!` no `lib/iriss-waybill-warm.test.ts`. | **ar nosacījumu** |
| `#1618` | **P1** | `lib/iriss-autoparks-registry.ts:352-359`, `lib/iriss-autoparks-trade-accepted.test.ts` | Stacked uz atvērtā `#1617` bez CI izpildes. `PROPERTY_CERTIFICATE_ISSUED_NORM` meklē tikai vienu fiksētu frāzi `"ipasuma aplieciba izsniegta"`, izlaižot `"Izsniegta īpašuma apliecība"`, `"Īpašuma apliecība - izsniegta"`, `"Īpašuma tiesību apliecība izsniegta"`. `norm.replace(/\s/g, "")` pirms `TRADE_REMOVED_STATUS_NORM` var radīt viltus pozitīvus pāri vārdu robežām. Vecākā PR `#1617` testā ir 3x U+2013. | Atpazīt īpašuma apliecības izsniegšanu neatkarīgi no vārdu secības/pieturzīmēm, noņemt atstarpju sapludināšanu, pievienot vienību testus un pārbāzēt uz `main` ar zaļu CI (pēc `#1617` vai patstāvīgi). | **ar nosacījumu** |
| `#1604` | **P1** | `lib/carvertical-pdf-parse.ts:237-255,365-387`, `lib/carvertical-report-extract.ts:154-158` | Stacked uz atvērtā `#1602` bez CI izpildes. Drukas kļūda `jūdž(?:es)?` (pareizi `jūdzes`/`jūdze`/`jūdžu` ar `z`), plus ASCII `\b` sabojā LV burtus un pieņem `120 km/h`. `CV_ODOMETER_UNIT_RE` atļauj `.` un `,`, bet `normalizeAutoRecordsOdometer` tos izdzēš (`"12.5 km"` -> `"125"`). `n <= 0` izmet `0 km`; netiek noņemts atdalītājs pēc valsts (`"Latvija - 210 500 km"` -> `null`); `[---]` satur 3 ASCII defises, ne U+2013/U+2014; `fullDateRe` bez valsts aizēno `dateOptionalCountryRe`. | Izlabot `jūdzes`/`jūdžu`/`jūdze` un LV robežas lookahead, pareizi apstrādāt decimālos skaitļus (neslēpt komatu kā tūkstošus) un `0 km`, noņemt atdalītājus starp valsti un km, pielikt vienību testus, pārbāzēt uz `main` ar zaļu CI. | **nē** |
| `#1584` | **P1** | `app/api/listing-peek/route.ts:22-25,79-95`, `lib/b2b-partner-order-rate-limit.ts:3-4`, `app/api/partner/orders/bulk/route.ts:85`, `app/api/b2b-demo/orders/[id]/route.ts:50-64`, `lib/rate-limit-memory.ts:12-16` | (1) `BURST_MAX = 5 > DAY_MAX = 3` uz tā paša IP joprojām padara burst limitu par mirušu kodu; jaunais `listing-peek-email-day` sadedzina 24 h kvotu pie `503 queue_paused` un nelieto `normalizeCustomerEmail`. (2) `bulk` patērē 1 vienību 20 VIN vietā (faktiski 1600 VIN/10 min, ne 80). (3) `DELETE /api/b2b-demo/orders/[id]` izlaists bez RL. (4) `rate-limit-memory` `pruneStale` ar 60 s logu var izdzēst 24 h atslēgas. Konflikti ar `#1574` un `#1642`. | Saskaņot `BURST_MAX` pret `DAY_MAX`, skaitīt `email-day` tikai pēc `queue_paused` vai izmantot `normalizeCustomerEmail`, pievienot RL `DELETE /api/b2b-demo/orders/[id]`, skaitīt bulk svaru pēc `items.length` (vai labot komentāru/limitu), saglabāt `windowMs` katrā `rate-limit-memory` ierakstā, aizstāt `a@b.lv` ar `@example.com`. | **ar nosacījumu** |
| `#1642` | **P1** | `lib/http-cache-security-audit.ts:703-704,851-858,973-986`, `lib/http-cache-security-audit.test.ts:457-463`, `next.config.ts:319-334` | Stacked uz atvērtā `#1639` bez CI izpildes. `extractNextConfigPublicCacheRules` regex pārkāpj objektu robežas (saista `/admin/pkd-rekins` ar `s-maxage=60` un pilnībā izlaiž `/lv`, `/en`, tāpēc tests ir tukšs). `PRIVATE_CACHE_RE` beidzas ar neierobežotu `\|no-store` (viltus pozitīvi). `publicApiPathsWithNextConfigCache` dara pretējo savam JSDoc un satur U+2014. Konflikts ar `#1584` failā `app/api/listing-peek/route.ts`. (Pārbaudīts: Route Handler `Cache-Control` uz Next.js 15/Vercel pārklāj `next.config.ts`, tāpēc 21 admin foto/badge maršruts saglabā savu `max-age`.) | Salabot `extractNextConfigPublicCacheRules` (lasīt `await nextConfig.headers()`, nevis regex), sašaurināt `PRIVATE_CACHE_RE`, pievienot reālus maršrutu atbilžu testus (ne tikai `readFileSync`), noņemt U+2014 un pārbāzēt uz `main` ar zaļu CI. | **ar nosacījumu** |
| `#1726` | **P1** | `lib/public-audits-cta-url.ts:5-7`, `lib/site-url.ts:8`, `lib/messages/shared-blocks.ts:5`, `lib/dealer-send-message.ts:20`, `components/business-link/BusinessLinkForm.tsx:52`, `components/business-link/BusinessPartnerLinkPage.tsx:111`, `lib/business-link-legal.ts:14-25` | (1) `publicAuditsPlanCtaUrl()` balstās uz `getPublicSiteOrigin()`, kas bez `NEXT_PUBLIC_SITE_URL` (vai dev vidē) atgriež `http://localhost:3000` - klientu e-pasti/WA un moduļa ielādes konstantes var saturēt `http://localhost:3000/lv?plan=audits`. (2) `useMemo(() => businessLinkLegalHrefsFromDocument(), [])` SSR laikā renderē `/lv/...`, bet hidrācijā ar `provin-b2b-locale=en\|de\|ru` renderē `/en/...`, izraisot React 19 Hydration Mismatch uz `/b/[token]`. | `publicAuditsPlanCtaUrl()` nekad neatgriezt `localhost`/`127.0.0.1` (fallback vienmēr `https://www.provin.lv`) un neiesaldēt moduļa importā; `/b/[token]` locale nolasīt serverī `app/b/[token]/page.tsx` un padot kā prop; sinhronizēt `docs/audits/internal-links.md` (datums 2026-12-04, parāds 8). | **nē** |
| `#1770` | **P1** | `components/admin/mobile/AdminMobileChrome.tsx:161-171`, `lib/admin-mobile-back.ts:1-22`, `app/admin/(dashboard)/orders/[sessionId]/page.tsx:78-85`, `app/admin/iriss/piedavajumi/[id]/page.tsx:203-210`, `app/admin/iriss/autoparks-v2/[id]/page.tsx:107-115`, `app/admin/iriss/pasutijumi/[id]/page.tsx:132-139`, `app/admin/iriss/scan/[id]/page.tsx:227-235` | (1) `adminMobileCanUseHistoryBack` balstās uz `document.referrer`, ko Next.js SPA `<Link>`/`router.push` nekad neatjaunina: iOS PWA/grāmatzīmēs vai pēc Google login «Atpakaļ» vienmēr ignorē vēsturi un lec uz `fallbackHref`, bet pēc `/admin/login` (referrer `/admin/login`) ved atpakaļ uz login lapu. (2) `generateMetadata` 5 detaļu lapās bez `React.cache()` dubulto smago I/O (Stripe/Blob), un `piedavajumi/[id]` izsauc mutējošo `readIrissPdFresh` divreiz. (3) 8 `readFileSync` testi pārkāpj `tests-behavior-first.mdc`. | Aizstāt `document.referrer` pārbaudi ar SPA sesijas navigācijas stāvokli (`sessionStorage` vai `window.history.state` + login filtra aizsardzība); ietīt koplietotos lasītājus `React.cache()`, `piedavajumi/[id]` `generateMetadata` izmantot `readIrissPd`; labot testus un datumu `2026-12-04` + `ZZ999-9`. | **nē** |

---

## Detalizēts pārskats pa PR

### 1. PR `#1721` - Vienlaicīgums / CAS (`cursor/concurrency-audit-67a6`, +1234/-425, 27 faili) - Drošs merge: **nē**

#### P0 - Bloķējoši defekti

1. **PKD komisijas rēķinu numerācijas atiestatīšana un klusa pārrakstīšana (`lib/pkd-commission-invoice-store.ts:303-304`, CC-002)**
   - Vecā loģika (`listPkdCommissionInvoiceDrafts()` + `seededLastSeq = year === 2026 ? 4 : 0`) tika aizstāta ar `nextInvoiceSequenceForYear(year, "pkd-commission-invoice-year-sequence.json")`.
   - Produkcijas Vercel Blob krātuvē `pkd-commission-invoice-year-sequence.json` neeksistē. Pirmais izsaukums pēc deploy atgriezīs `nextSeq = 1` (`PKD-2026-001`), un `writeDraftToBlob` (`lib/pkd-commission-invoice-store.ts:144`) raksta ar `allowOverwrite: true`, tāpēc esošie produkcijas rēķini `PKD-2026-001`..`004+` tiks klusām pārrakstīti.
   - Papildus `nextInvoiceSequenceForYear` lieto `getOrderDraftBlobConfig()` / `getOrderDraftStorageDir()`, nevis PKD rēķinu krātuves konfigurāciju (`ADMIN_PKD_INVOICE_DIR`), tāpēc lokālās vai atdalītas konfigurācijas gadījumā metīs `invoice_counter_no_storage`.
   - **Ieteikums:** pie pirmās skaitītāja inicializācijas nolasīt esošo maksimumu no `listPkdCommissionInvoiceDrafts()` (ar `Math.max(..., seededLastSeq)`), rakstīt pašu rēķina failu ar `allowOverwrite: false` un atbalstīt PKD krātuves sakni.

2. **Duālās rakstīšanas (Blob + FS) ETag nesakritība 6x mutē produkcijas Blob (`lib/blob-json-cas.ts:95-110`)**
   - Kad ārpus `VERCEL=1` ir pieejams gan `BLOB_READ_WRITE_TOKEN`, gan `filesystemPath` (lokālā izstrāde, Hetzner skripti, integrācijas testi), `read()` lasa **tikai** Blob un atgriež Vercel Blob ETag.
   - `write()` vispirms veiksmīgi ieraksta jaunās izmaiņas Blob (`putBlobBodyIfMatch`), un pēc tam padod **Blob ETag** funkcijai `writeFsConditional(opts.filesystemPath, body, etag)`, kas to salīdzina ar lokālā faila SHA-256 (vai izmanto `flag: "wx"`, ja `etag === null` un lokālais fails jau pastāv).
   - `writeFsConditional` vienmēr met `ConditionalWriteConflict`, `compareAndSwap` atkārto līdz 6 reizēm un **6 reizes pēc kārtas mutē produkcijas Blob** (sadedzina 6 rēķinu numurus vai pievieno 6 manuālo pasūtījumu dublikātus) pirms kļūdas izmešanas.
   - **Ieteikums:** neatkārtot Blob CAS, kad krīt sekundārā FS spoguļrakstīšana, vai sekot līdzi neatkarīgam FS ETag / atomiskam FS spogulim bez CAS atkārtojuma pēc veiksmīga Blob PUT.

3. **Pirmās rakstīšanas race condition: `seen: false` kļūst par `allowOverwrite: true` (`lib/blob-json-cas.ts:99-105`, `lib/blob-if-match-put.ts:43`)**
   - Kad Blob objekts vēl neeksistē (`snap.state === "missing"`), `read()` atgriež `{ value: null, etag: null }`.
   - `write()` padod `seen: etag != null` (t.i., `false`) funkcijai `putBlobBodyIfMatch`.
   - `lib/blob-if-match-put.ts:43` izpilda `const fields = opts.seen ? blobIfMatchPutFields(opts.etag) : { allowOverwrite: true };`. Līdz ar to pirmā rakstīšana saņem `allowOverwrite: true` nevis `allowOverwrite: false` (`blobIfMatchPutFields(null)`).
   - Divi vienlaicīgi pirmie izsaukumi uz jaunu atslēgu abi izdodas bez konflikta: divi `beginCronRunLock` vienlaicīgi saņem `acquired: true`, divi rēķini var dabūt vienu numuru, pirmais manuālais pasūtījums var pazust.
   - **Ieteikums:** kad lasīšana apstiprināja `state === "missing"`, padot `seen: true, etag: null` (vai `blobIfMatchPutFields(null)` -> `{ allowOverwrite: false }`), un izlabot to pašu kļūdu arī `lib/blob-if-match-put.ts:80` (`writeBlobBodyWithConflictRetry`).

#### P1 - Būtiski defekti

4. **CC-011 `expectedWorkspaceRevision` ir neaktīvs (`app/api/admin/order-draft/seed-from-stripe/route.ts:92-104`)**
   - Maršruts izsauc `patchOrderDraft(sessionId, { orderEdits }, { expectedWorkspaceRevision: prev?.workspaceRevision })` bez `workspace` lauka.
   - `lib/admin-order-draft-store.ts:835-839` pārbauda `expectedWorkspaceRevision` **tikai** tad, ja `patch.workspace !== undefined`. Priekš `orderEdits` tiek pārbaudīti `expectedOrderEditsEtag` / `orderEditsBase` (853.-866. rinda), kas netiek padoti -> `stale_revision` nekad neiestājas.

5. **CC-019 foto dzēšanas kļūdu norīšana padara `allSettled` bezjēdzīgu (`app/api/admin/{asv,auto-records,cc-vin,incident,listing-analysis,source-block}-photo/route.ts`)**
   - Visas 6 veikalu funkcijas (`deleteAsvPhoto`, `deleteAutoRecordsPhoto`, `deleteCcVinPhoto`, `deleteIncidentPhoto`, `deleteListingAnalysisPhoto`, `deleteSourceBlockPhoto`) ietin `await del(...)` ar `try { ... } catch { /* ignore */ }` un atgriež `undefined`.
   - Tāpēc `deleteAdminPhotosBatch` (`Promise.allSettled`) vienmēr redz `fulfilled` un atgriež `{ ok: true, failedIds: [] }` arī pie reālas Blob dzēšanas kļūdas. Turklāt pie `failedIds.length > 0` visi 6 maršruti atgriež HTTP `200`, nevis 207/500.

6. **CC-009 un CC-004 izsaucēji joprojām pārraksta ar novecojušu stāvokli (`lib/cron-notify-dedupe-store.ts:104-106`, `lib/admin-stripe-paid-index.ts:152-158`, `lib/admin-orders.ts:261-264`)**
   - Neviens no 3 `writeCronNotifyEntries` izsaucējiem (`lib/admin-unpaid-remind-cron.ts:29,37`, `lib/iriss-waybill-reminders.ts:19,36,56`, `lib/termini/run.ts:14,25`) netika pārcelts uz `updateCronNotifyEntries`, un `refreshStripePaidIndexFromStripe` joprojām dara `readStripePaidIndex()` -> `merge` -> `writeStripePaidIndex(merged)` (kur mutators ignorē `prev`).
   - Turklāt `mutateStripePaidIndex` noņēma iepriekšējo `try/catch`, bet `resolvePaidCheckoutSessions` (`lib/admin-orders.ts:287`) kļūdas neķer, tāpēc īslaicīgs Blob konflikts vai `BlobReadFailedError` tagad var salauzt `/admin/orders` sinhronizāciju.

7. **`writeFsConditional` vienas milisekundes pagaidu faila sadursme (`lib/blob-json-cas.ts:53`)**
   - `const tmp = ${fp}.${process.pid}.${Date.now()}.tmp` bez nejaušas daļas (piem. `randomUUID()`) saduras diviem vienlaicīgiem izsaukumiem tajā pašā procesā un milisekundē, kad fails jau eksistē (`etag !== null`). Vienību tests `lib/blob-json-cas.test.ts` to nepamanīja, jo sākotnēji fails neeksistēja (`wx` zars).

8. **`addListingPeekPhoto` ieraksta metadatus `index.json` pirms JPEG saglabāšanas (`lib/listing-peek-store.ts:441-465`)**
   - Ja `writeListingPeekPhotoJpeg` neizdodas, `index.json` paliek salauzts `{ id: photoId }` ieraksts, kas neatgriezeniski patērē `LISTING_PEEK_MAX_PHOTOS` limitu un lasītājiem dod 404.

9. **`beginCronRunLock` klusām maskē Blob/tīkla atteices kā `"overlap"` (`lib/cron-run-lock.ts:66-70`, CC-015)**
   - `catch { return { acquired: false, reason: "overlap" }; }` neizdrukā kļūdu žurnālā un liek cron maršrutiem atgriezt HTTP `200 { ok: true, skipped: true, reason: "overlap" }` pat pie tokena/Blob atteices.

#### P2 - Mazāki defekti un parāds

- `docs/audits/concurrency.md`: nepareizs datums (`2025-12-04`) un aizliegta en-dash U+2013 pie `CC-006..CC-008`.
- `lib/invoice-counter.ts`: `ensureInvoiceSequenceRepairedOnce` joprojām raksta bez CAS.
- Neapsargāts `JSON.parse` CAS `parse` atzvanos (`admin-manual-orders`, `admin-stripe-paid-index`, `cron-notify-dedupe-store`, `marketplace/store`).

---

### 2. PR `#1574` - Nobraukuma loģika / TS tipu drošība (`cursor/ts-tipu-drosiba-2026-12-e24c`, +571/-133, 26 faili) - Drošs merge: **ar nosacījumu**

#### P1 - Regresija

1. **`parseCitiAvotiMileageFromComments` izmet rindas ar tukšu valsts kolonnu (`lib/unified-mileage.ts:1719-1722` PR diff; `main:1680`)**
   - Iepriekš: `out.push({ date: cols[0]!, odometer: cols[1]!, country: cols[2]! })`.
   - PR nomainīja uz: `if (date && odometer && country) out.push({ date, odometer, country })`.
   - Rinda `"15.04.2024 | 142 000 km | "` pēc `split` dod `["15.04.2024", "142 000 km", ""]` (`cols.length === 3`). Tukšs `country` (`""`) tagad ir falsy, tāpēc derīgs nobraukuma ieraksts tiek klusām zaudēts.
   - **Ieteikums:** `if (date && odometer && country !== undefined) out.push({ date, odometer, country })` un pievienot regresijas testu.

#### P2 un pārējais

- `lib/unified-mileage-nonnull-safety.test.ts`: nepārklāj `parseCitiAvotiMileageFromComments` un `collectUnifiedMileageRows`.
- `lib/dealer-data-job-merge.ts:148`: `!` nomainīts pret `as NonNullable<DealerDataJob["refund"]>` (joprojām tipa apgalvojums, lai gan ārējais `if` to sargā).
- `lib/iriss-waybill-warm.test.ts`: pievienoti 4 jauni `!` apgalvojumi (`helpers!`, `stopWaybill!`), lai gan `docs/atskaites/ts-tipu-drosiba-2026-12.md` norāda nemainīgu skaitu `653`.
- Pārējie `lib/unified-mileage.ts`, `comment-contradiction-check.ts` un API maršrutu tipu labojumi ir korekti. Konflikts ar `#1584` failā `app/api/partner/orders/bulk/route.ts`.

---

### 3. PR `#1618` - `registryStatusInTrade` (`cursor/registry-status-ipasuma-aplieciba-9a95`, bāze `#1617`) - Drošs merge: **ar nosacījumu**

#### P1 - Būtiski defekti un CI trūkums

1. **Nav CI izpildes (stacked uz atvērtā PR `#1617`)**
   - Bāzes zars ir `cursor/iriss-autoparks-routes-integration-e6b4` (PR `#1617`, joprojām `OPEN`). GitHub Actions `test` CI palaists tikai uz `main`, tāpēc `#1618` nav izgājis CI pārbaudi.
2. **Šaura frāzes atbilstība un riskanta atstarpju noņemšana (`lib/iriss-autoparks-registry.ts:352-359`)**
   - `PROPERTY_CERTIFICATE_ISSUED_NORM = "ipasuma aplieciba izsniegta"` atpazīst tikai vienu precīzu vārdu secību bez pieturzīmēm.
   - Dabiski LV/CSDD varianti `"Izsniegta īpašuma apliecība"`, `"Īpašuma apliecība - izsniegta"`, `"Īpašuma apliecība: izsniegta"`, `"Īpašuma tiesību apliecība izsniegta"` atgriež `true` (auto kļūdaini paliek tirdzniecībā pieņemto / pavadzīmju sarakstā).
   - `TRADE_REMOVED_STATUS_NORM.test(norm.replace(/\s/g, ""))` izdzēš visas atstarpes, tāpēc divi blakus vārdi var saplūst aizliegtā apakšvirknē un radīt viltus pozitīvu (piem., vārdu salaidums, kas veido `anul` vai `sold`).
   - **Ieteikums:** atpazīt īpašuma apliecības izsniegšanu ar vārdu kopumu (piem., `/\bipasum\w*\b[\s\S]*\bapliecib\w*\b/` kopā ar `/\bizsniegt\w*\b/`), neizdzēst atstarpes pirms `TRADE_REMOVED_STATUS_NORM`, un pievienot plašākus vienību testus.

#### P2

- `lib/iriss-autoparks-trade-accepted.test.ts`: pievienots tikai 1 tests; nav diakritikas, pieturzīmju, vārdu secības un negatīvo testu.
- Vecākā PR `#1617` failā `lib/iriss-autoparks-v2-routes-integration.test.ts` (91., 296., 306. rinda diffā) ir 3 aizliegtas en-dash U+2013 rakstzīmes.

---

### 4. PR `#1604` - CarVertical odometra parsēšana (`cursor/carvertical-odometer-country-parse-199e`, bāze `#1602`) - Drošs merge: **nē**

#### P1 - Būtiski defekti un CI trūkums

1. **Drukas kļūda latviešu mērvienībā `jūdž` (`ž` nevis `z`) un ASCII `\b` kļūda (`lib/carvertical-pdf-parse.ts:237, 244, 379`)**
   - Abos regexos (`CV_ODOMETER_UNIT_RE`, `dateOptionalCountryRe`) un `odometerDigitsToKm` uzrakstīts `jūdž(?:es)?` ar burtu `ž`, lai gan pareizi latviski ir **`jūdzes` / `jūdze` / `jūdžu` (`z`)**. Neviena latviska CarVertical jūdžu rinda netiek parsēta vai konvertēta uz km.
   - JavaScript `\b` pazīst tikai ASCII `[A-Za-z0-9_]`: tāpēc `jūdž\b` aiz `ž` nekad nesakrīt, un `km\b` atšķirībā no iepriekšējā `carvertical-report-extract.ts` (`km(?![a-zāčēģīķļņšūž])`) tagad pieņem `120 km/h` (jo `/` nav `\w`) un salūzt pirms LV diakritikas burtiem.

2. **Decimālo skaitļu 10x kļūda, pazaudēti `0 km` un atdalītājs starp valsti un km (`lib/carvertical-pdf-parse.ts:237-260`)**
   - `CV_ODOMETER_UNIT_RE` atļauj `.` un `,` (`[\d\s\u00a0,.]+`), bet `odometerDigitsToKm` izsauc `normalizeAutoRecordsOdometer`, kas vienkārši izdzēš visus `,` un `.` ar `.replace(/\D/g, "")`: `"12.5 km"` un `"12,5 km"` klusām kļūst par **`"125"`** (`"12.50 km"` -> `"1250"`).
   - `if (!Number.isFinite(n) || n <= 0) return "";` izmet `0 km` ierakstus (jauna auto pirmsreģistrācijas rinda).
   - `parseCarverticalOdometerTail` nenoņem atdalītājus (`-`, `:`, `,`, `|`, `·`) starp valsts nosaukumu un nobraukumu (`"03.2024. Latvija - 210 500 km"` atgriež `null`).

3. **Nav CI izpildes (stacked uz atvērtā PR `#1602`)**
   - Bāzes zars ir `cursor/lib-parser-unit-tests-efb4` (PR `#1602`, joprojām `OPEN`), tāpēc GitHub Actions `test` CI nav palaists.

#### P2

- `lib/carvertical-pdf-parse.ts:250`: `tail.replace(/^[---]\s*/, "")` satur 3 ASCII defises (diapazons `-` līdz `-`), tāpēc nenovāc CarVertical PDF reālās U+2013/U+2014 domuzīmes (jālieto `[-\u2013\u2014]`).
- `lib/carvertical-pdf-parse.ts:365-387`: `parseCarverticalOdometerFromText` izpilda `fullDateRe`/`mmYyyyRe` (ar `country: ""`) pirms `dateOptionalCountryRe`; ja tas pats datums+km tekstā parādās gan bez valsts, gan ar valsti, `seen.has(rowKey(date, km))` bloķē valsts pievienošanu.
- `lib/carvertical-odometer-paste-parse.test.ts`: trūkst testu latviešu `jūdzes`/`jūdžu`, `km/h` noraidīšanai, decimāliem skaitļiem, `0 km` un atdalītājiem aiz valsts.

---

### 5. PR `#1584` - Rate limit audits un labojumi (`cursor/rate-limit-audit-2026-12-a26b`, +564/-9, 23 faili) - Drošs merge: **ar nosacījumu**

#### P1 - Būtiski defekti

1. **`BURST_MAX = 5 > DAY_MAX = 3` miris kods + `listing-peek-email-day` kvotas sadedzināšana (`app/api/listing-peek/route.ts:22-25, 79-95`)**
   - Esoša loģikas kļūda, kas palika nesalabotā kodā blakus PR izmaiņām: `BURST_MAX = 5` (15 min) ir lielāks nekā `DAY_MAX = 3` (24 h) uz tā paša IP. Līdz ar to 4. pieprasījums 15 minūtēs vienmēr krīt uz `day` (`ip_rate_limited`), bet `burst` (`rate_limited`) nekad nevar nostrādāt.
   - Jaunais `listing-peek-email-day:${emailKey}` (`DAY_MAX = 3`) tiek izpildīts **pirms** `createListingPeek`, tāpēc rindas pauzes laikā (`503 queue_paused`) 3 klienta atkārtojumi bloķē viņa e-pastu uz 24 h (`429 contact_rate_limited`). Turklāt izmantots `email.trim().toLowerCase()`, nevis `normalizeCustomerEmail` (kas tiek izmantots `lib/listing-peek-store.ts`).

2. **B2B bulk pasūtījumu limits ir 20x lielāks par deklarēto (`lib/b2b-partner-order-rate-limit.ts:3-4`, `app/api/partner/orders/bulk/route.ts:85`)**
   - Komentārs paredz `B2B_PARTNER_ORDER_RATE_MAX = 80` kā `"~4 pilni bulk (20 VIN)"`, taču `bulk/route.ts` izsauc `checkB2bPartnerOrderRateLimit(partner.id)` tikai **vienu reizi** uz pieprasījumu (nevis `items.length` reizes). Faktiski partneris var izveidot līdz **1600 VIN pasūtījumiem 10 minūtēs**.

3. **Izlaists `DELETE /api/b2b-demo/orders/[id]` (`app/api/b2b-demo/orders/[id]/route.ts:50-64`)**
   - PR pielika `checkB2bDemoWriteRateLimit` metodēm `POST /api/b2b-demo/orders` un `PATCH /api/b2b-demo/orders/[id]`, bet pilnībā izlaida `DELETE` tajā pašā failā (kā arī rakstīšanas metodes `b2b-demo/settings` un `b2b-demo/users`).

4. **`lib/rate-limit-memory.ts:12-16` jaukto logu priekšlaicīga dzēšana (`pruneStale`)**
   - `store` nesaglabā katras atslēgas `windowMs`. PR `#1584` pievieno 60 s loga maršrutu (`iriss-aivars-api:bearer`) tajā pašā kartē, kur glabājas 24 h `listing-peek-day` / `listing-peek-email-day` atslēgas. Pie `store.size >= 3000` viens 60 s izsaukums fallback režīmā izdzēš visas 24 h atslēgas, kas vecākas par 60 s.

#### P2 un pārējais

- `app/api/ecsdd/paid-sms/route.ts:44-63`: IP limits pirms Bearer pārbaudes (risks mobilā operatora CGNAT), kamēr `ctr/ingest` un `ecsdd/pdf-inbox` liek RL tikai pēc Bearer (tātad brute-force pret nederīgu Bearer tokenu nav ierobežots).
- `app/api/invoice/download/route.ts:38-48`: atgriež 429 JSON bez `Cache-Control: no-store` maršrutā, ko lietotāji atver pārlūka cilnē (citās kļūdās tiek atgriezts HTML).
- `app/api/checkout/mini-csdd/route.ts:48-55`: 429 atbilde UI `ProvinPricingHero.tsx` droši degradē uz `"normal"` caur `parseMiniCsddVariantResponse`, bet rada sarkanu 429 tīkla kļūdu pārlūka konsolē; CSDD jau iepriekš netika izsaukts pārsniegšanā.
- `lib/rate-limit-audit-routes.test.ts`: pārklāj tikai 2 no 14 mainītajiem maršrutiem un lieto `a@b.lv` (`@example.com` vietā); `docs/atskaites/rate-limit-audits-2026-12.md` satur novecojušu piezīmi «tikai atskaite, kods nemainīts».
- Konflikti ar `#1574` (`app/api/partner/orders/bulk/route.ts`) un `#1642` (`app/api/listing-peek/route.ts`).

---

### 6. PR `#1642` - `no-store` / `Cache-Control` (`cursor/fix-p2-cache-headers-be0a`, bāze `#1639`) - Drošs merge: **ar nosacījumu**

#### P1 - Būtiski defekti un CI trūkums

1. **Nav CI izpildes (stacked uz atvērtā PR `#1639`)**
   - Bāzes zars ir `cursor/http-cache-security-tests-6052` (PR `#1639`, joprojām `OPEN`), tāpēc GitHub Actions `test` CI nav palaists.

2. **Salauzts statiskais audits un tukšs zaļš tests (`lib/http-cache-security-audit.ts:703-704, 851-858`, `lib/http-cache-security-audit.test.ts:457-463`)**
   - `extractNextConfigPublicCacheRules` izpilda regex `/source:\s*"([^"]+)"[\s\S]*?key:\s*"Cache-Control"[\s\S]*?value:\s*"([^"]+)"/g` pāri visam `next.config.ts` (ieskaitot `redirects()`). Regex pārlec objektu robežām un faktiskajā `next.config.ts` atgriež `/admin/pkd-rekins => public, max-age=0, s-maxage=60...` un `/:path* => public, max-age=86400...`, pilnībā **izlaižot `/lv`, `/en`, `/de`, `/ru`**. Līdz ar to testa `if (rule.source === "/lv" || rule.source === "/en")` bloks nekad neizpildās!
   - `PRIVATE_CACHE_RE` beidzas ar neierobežotu `|no-store`, tāpēc jebkurš komentārs, `fetch(..., { cache: "no-store" })` vai `noStoreJson` vienā zarā dod viltus pozitīvu apstiprinājumu visam maršrutam.
   - Visi testi `lib/http-cache-security-audit.test.ts` skenē avota tekstu (`readFileSync`), nevis pārbauda reālas maršrutu atbilžu HTTP galvenes (pārkāpj `.cursor/rules/tests-behavior-first.mdc`).

#### P2 un pārbaudītā platformas uzvedība

- **`next.config.ts:319-334` pret 21 admin foto/polling maršrutu ar `private, max-age=30|60|300|3600`:** pārbaudīts gan `node_modules/next/dist/server/lib/router-server.js:327` (Next.js 15.5.28), gan Vercel oficiālajā CDN/Cache-Control dokumentācijā - `next.config.ts` `headers()` tiek iestatīti pirms Route Handler, un Route Handler atbildes `Cache-Control` tos pārklāj. Tātad 21 foto/badge maršruts saglabā privāto pārlūka kešu (un to kļūdu atbildes bez `Cache-Control` droši saņem `private, no-store`), taču tas jāapliecina ar uzvedības testu.
- `lib/http-cache-security-audit.ts:973-986`: neizmantotā funkcija `publicApiPathsWithNextConfigCache` dara pretējo savam JSDoc (atgriež `no-store` ceļus) un satur aizliegtu em-dash U+2014.
- `CRITICAL_PRIVATE_API_SUFFIXES` izlaiž `app/api/partner/login/route.ts`, `app/api/b2b-demo/login/route.ts`, `app/api/partner/me/email/route.ts`, `app/api/partner/me/password/route.ts` un `app/api/admin/logout/route.ts`.
- `lib/content-disposition.ts:8`: `encodeURIComponent` neekranē `'`, `(`, `)`, `*` pēc RFC 5987 `attr-char` (nav drošības ievainojamība; `filename="..."` droši filtrē `\r`/`\n`/`"`).
- Konflikts ar `#1584` failā `app/api/listing-peek/route.ts`.

---

### 7. PR `#1726` - Iekšējo saišu audits (`cursor/internal-links-audit-8be7`, +545/-40, 26 faili, svaigs merge ar `main`) - Drošs merge: **nē**

#### P1 - Būtiski defekti

1. **`http://localhost:3000/lv?plan=audits` noplūde klientu e-pastos un WhatsApp ziņās (`lib/public-audits-cta-url.ts:5-7`, `lib/site-url.ts:8`, `lib/messages/shared-blocks.ts:5`, `lib/dealer-send-message.ts:20`, `lib/email/send-transactional.ts:840`)**
   - `publicAuditsPlanCtaUrl()` tieši izmanto `getPublicSiteOrigin()`, kas bez `NEXT_PUBLIC_SITE_URL` (vai lokālā vidē) atgriež `"http://localhost:3000"`.
   - Iepriekš visi klientu CTA šabloni (un `listingPeekOfferCta` ar eksplicītu `localhost`/`127.0.0.1` filtru) garantēja publisku `provin.lv` saiti. Tagad arī moduļa ielādes konstantes `DEALER_NO_DATA_AUDIT_CTA_URL` un `DEALER_SEND_AUDITS_URL` iesaldē `http://localhost:3000/lv?plan=audits`, ja env nav iestatīts importa brīdī (tieši tāpēc PR bija spiests pievienot `vi.stubEnv("NEXT_PUBLIC_SITE_URL", ...)` visos 4 esošajos testu failos).
   - **Ieteikums:** `publicAuditsPlanCtaUrl()` vienmēr atgriezt `https://www.provin.lv` kad `origin` ir tukšs vai `localhost`/`127.0.0.1`, un neiesaldēt konstantes moduļa ielādē.

2. **React 19 Hydration Mismatch `/b/[token]` lapās ne-LV lietotājiem (`components/business-link/BusinessLinkForm.tsx:52`, `components/business-link/BusinessPartnerLinkPage.tsx:111`, `lib/business-link-legal.ts:14-25`)**
   - `useMemo(() => businessLinkLegalHrefsFromDocument(), [])` SSR laikā (`typeof document === "undefined"`) atgriež `/lv/lietosanas-noteikumi`, bet pirmajā klienta renderī (hidrācijā) nolasa `document.cookie` (`provin-b2b-locale=en|de|ru`) un sinhroni renderē `/en/lietosanas-noteikumi`.
   - Sekas: React hidrācijas kļūda katram ne-LV apmeklētājam, turklāt pārējais juridiskais teksts abās komponentēs paliek latviski.
   - **Ieteikums:** nolasīt `provin-b2b-locale` servera komponentē `app/b/[token]/page.tsx` (`headers()`/`cookies()`) un padot kā prop, vai lasīt tikai `useEffect`.

#### P2

- `lib/internal-links-audit.ts:742, 825`: `/\/page\./` izlaiž saknes `app/page.tsx`, bet `pathname.includes("/izvele/")` var viltus pozitīvi apstiprināt bojātus ceļus.
- `lib/email/send-transactional.ts:840`: `offer === "dealer"` joprojām atstāj apex `https://provin.lv/?plan=dealer#home-hero`, kamēr `offer === "audits"` cieti kodē `"lv"`.
- `docs/audits/internal-links.md`: nepareizs datums (`2025-12-04`), novecojis `INTERNAL_LINKS_KNOWN_DEBT_COUNT` (`9` nevis `8`, jo LNK-014 salabots 3. commitā `89bff9c53`).
- `lib/internal-links-audit.test.ts:680`: `readFileSync` + regex pārbaude (pārkāpj `tests-behavior-first.mdc`).

---

### 8. PR `#1770` - Admin navigācija un cilņu virsraksti (`cursor/admin-nav-audit-df21`, +613/-68, 28 faili, svaigs merge ar `main`) - Drošs merge: **nē**

#### P1 - Būtiski defekti

1. **Salauzta mobilā «Atpakaļ» poga SPA sesijās + atgriešanās uz `/admin/login` (`components/admin/mobile/AdminMobileChrome.tsx:161-171`, `lib/admin-mobile-back.ts:1-22`)**
   - `adminMobileCanUseHistoryBack` balstās uz `document.referrer`, bet Next.js App Router SPA navigācija (`<Link>` / `router.push` / `history.pushState`) **nekad neatjaunina `document.referrer`**.
   - Atverot admin paneli no iOS PWA ikonas, grāmatzīmes vai push paziņojuma (`document.referrer === ""`), vai pēc Google OAuth (`https://accounts.google.com/...`), `canBack` ir **pastāvīgi `false`** visu sesiju -> klikšķis vienmēr lec uz `fallbackHref` (`/admin/dashboard`), ignorējot iepriekšējo lapu.
   - Pretējais bug: pēc paroles ielogošanās (`/admin/login` -> `/admin/dashboard`) `document.referrer` ir `https://www.provin.lv/admin/login` (sākas ar `/admin`), tāpēc `canBack` ir `true` un «Atpakaļ» ved **atpakaļ uz `/admin/login`**. Parametrs `pathname` ir miris (netiek izmantots).
   - **Ieteikums:** izsekot iekšējo admin SPA navigācijas dziļumu (`sessionStorage` / `window.history.state` vai navigācijas konteksts), vienmēr izslēdzot `/admin/login`.

2. **Dubulta ne-kešota I/O (un mutējoša Blob rakstīšana) `generateMetadata` 5 detaļu lapās**
   - `app/admin/(dashboard)/orders/[sessionId]/page.tsx:78-85`: `getCheckoutSessionDetail(id)` izsaukts gan `generateMetadata`, gan `loadAdminOrderDetailPageData` bez `React.cache()` (dubulta `withPaymentAdjustments` Blob lasīšana, aukstā startā dubults Stripe izsaukums, bloķē `<head>` straumēšanu).
   - `app/admin/iriss/piedavajumi/[id]/page.tsx:203-210`: `generateMetadata` izsauc **`readIrissPdFresh(id, Date.now())`**, kas pie beigušās derīguma termiņa **raksta Vercel Blob** (`writeIrissPd`), un uzreiz pēc tam `IrissPiedavajumsPage` to izsauc otru reizi (dubulta lasīšana + potenciāla paralēla dubulta rakstīšana).
   - `app/admin/iriss/autoparks-v2/[id]/page.tsx:107-115` (`readAutoparksV2Car`), `app/admin/iriss/pasutijumi/[id]/page.tsx:132-139` (`readIrissPasutijums`), `app/admin/iriss/scan/[id]/page.tsx:227-235` (`readIrissScanWithRetry`): visās trīs lapās bez `React.cache()` tiek dubultotas Vercel Blob lasīšanas katrā atvēršanā.
   - **Ieteikums:** koplietotos pieprasījuma lasītājus ietīt `React.cache()`, bet `piedavajumi/[id]` `generateMetadata` lietot tikai lasīšanas `readIrissPd`.

#### P2 un pārbaudītās pozitīvās lietas

- `lib/admin-navigation-audit.test.ts`: 8 `readFileSync` + `toContain` avota teksta testi (ieskaitot `OrderDetailWorkspace.tsx`, `AdminSidebar.tsx`, `AdminMobileChrome.tsx`) pārkāpj `.cursor/rules/tests-behavior-first.mdc`.
- `docs/audits/admin-navigacija.md:3`: nepareizs gads (`2025-12-04`); `lib/admin-page-titles.test.ts:36`: izmantota numurzīme `AB-1234` (`ZZ999-9` vietā).
- `app/admin/(dashboard)/orders/[sessionId]/page.tsx:83`: cilnes virsraksts ņem tikai sākotnējo Stripe `order?.vin`, ne operatora laboto `orderDraft.orderEdits.vin`.
- **Pozitīvi:** `IrissAdminSidebarNav.tsx` tiešām ir neizmantots (droši dzēšams); commit `bc8cdf8d3` korekti pielika auth pārbaudes pirms `generateMetadata` IRISS lapās; `irissAdminParentBackHref` kartējas uz reāli eksistējošām `app/admin/iriss/**/page.tsx` lapām.

---

## Ieteicamā labošanas un sapludināšanas secība

1. **Pirmais vilnis (ātri izlabojami P1, bez liela apjoma pārstrādes):**
   - `#1574` (1 rindas labojums `parseCitiAvotiMileageFromComments` + tests).
   - `#1618` (paplašināt īpašuma apliecības statusa saskaņošanu + pārbāzēt uz `main` pēc `#1617` vai patstāvīgi ar zaļu CI).
   - `#1604` (izlabot `jūdzes`, LV robežas, decimālos skaitļus, `0 km`, atdalītājus + pārbāzēt uz `main` ar zaļu CI).
   - `#1726` (`localhost` fallback aizsardzība `publicAuditsPlanCtaUrl()` + servera locale `/b/[token]`).
   - `#1770` (`React.cache()` + `readIrissPd` iekš `generateMetadata` + SPA droša mobilā «Atpakaļ» loģika).
2. **Otrais vilnis (konfliktējošie API drošības PR):**
   - `#1584` (salabot `BURST_MAX`, `email-day` pret `queue_paused`, `bulk` svaru, `DELETE b2b-demo`, `rate-limit-memory` `windowMs`) -> pēc merge pārbāzēt `#1642` (salabot `extractNextConfigPublicCacheRules`, `PRIVATE_CACHE_RE`, palaist zaļu CI pret `main`).
3. **Trešais vilnis (augstākais datu integritātes risks):**
   - `#1721` sadalīt mazākos PR vai salabot visus 3 P0 (PKD skaitītāja migrācija + `allowOverwrite: false`, Blob+FS duālās rakstīšanas ETag, pirmās rakstīšanas `seen: false`) un 6 P1 pirms jebkādas sapludināšanas.
