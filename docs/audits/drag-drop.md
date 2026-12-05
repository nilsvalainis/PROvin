# Drag and drop audits (PROVIN + IRISS admin)

Datums: 2026-12-04. 1. solis: tikai koda un UX audits, bez produkta labojumiem.

Metodika: statiska koda pārbaude (`@dnd-kit`, HTML5 drop, Framer Motion `Reorder`, pielasīšanas ceļi), esošie vitest paraugi, salīdzinājums ar autosaglabāšanu (`enqueueWorkspacePersist`, Piedāvājumu PATCH).

## Inventārs (kur ir vilkšana / secība)

| Vieta | Komponente / libs | Kas tiek kārtots vai nomests |
| --- | --- | --- |
| PRO pasūtījums, sludinājuma / avotu foto | `AdminListingAnalysisPhotos` (+ `AdminSourceBlockPhotos` ietīšana) | Grupu foto secība, iemešana augšupielādei, titulbilde pēc `coverPhoto.id` |
| PRO pasūtījums, negadījumu foto | Tas pats režģis, `api/admin/incident-photo` | Kā avotu foto |
| PRO pasūtījums, īsā konsultācija | `AdminConsultationSlotPhotos` | Slotu foto secība, drop zona |
| PRO pasūtījums, dīlera foto klientam | `AdminDealerPhotos` | Nav drag; tikai secība masīvā + titulbilde pēc `coverId` |
| PRO pasūtījums, portfelis | `OrderDetailWorkspace` HTML5 drop | Faili (ne foto kārtotājs) |
| PRO, PDF augšupielādes | `AdminCsddPdfUpload`, `AdminAutoRecordsPdfUpload`, `AdminHistoryVendorPdfUpload`, u.c. | Tikai iemešana, ne secība |
| IRISS piedāvājums (pasūtījuma dialogs) | `IrissOfferImageSorter` | Bilžu secība, vāks pēc `coverAttachmentId` |
| IRISS pasūtījuma foto albumi | `IrissOrderPhotoAlbumSection` | Tas pats kārtotājs |
| IRISS PD (jaunā piedāvājuma sadaļa) | `PdPhotoSorter` | Secība; vāks = pirmā pozīcija |
| IRISS piedāvājums, bloki | `IrissOfferBlocksSheet` | Tikai papildu bloki (Teksts / Tabula) |
| IRISS loģistika | `IrissLogistikaCargoPlan` | Auto kravās / maršrutos (`@dnd-kit`) |
| IRISS mobilais / PRO admin izvēlne | `MenuGrid` | Pielāgojams izkārtojums (pointer drag, ne dnd-kit) |
| IRISS pasūtījumu saraksts | `IrissPasutijumiListRow` | Pin/kārtība ar Framer `Reorder` (atsevišķi no foto) |
| Autoparks /STOCK | Nav admin drag; bildes no Dropbox/API | Secību adminā nepārkārto |

---

## Atradumi

### DND-001 · Kritisks · vāks mainās pēc pārkārtošanas (IRISS piedāvājums)

- **Fails:rinda:** `components/admin/IrissOfferImageSorter.tsx:276-287`
- **Scenārijs:** Operatoram vāks nav pirmajā bildē (vai pēc «Padarīt par vāku» vāks ir citā id). Velk bildi uz 0. pozīciju.
- **Risks:** `onDragEnd` izsauc `apply(next, next[0]?.id ?? null)`, nevis saglabā esošo `coverId`. Vāks pāriet uz pirmo saraksta elementu; PDF un klienta saite var rādīt nepareizu vāku.
- **Ieteikums:** Pēc `moveOfferImage` nodot `apply(next, cover)` (vai `resolveOfferCoverId(next, coverId)`). Atsevišķi «uz vāku» paliek `setOfferCoverPhoto`.
- **lēmums Claude/Nils:** labots 2. solī (PR #1742) · `resolveOfferCoverId` pēc drag.
- **Statuss:** Labots 2. solī.

### DND-002 · Augsts · PRO foto režģis bloķē lapas ritināšanu telefonā

- **Fails:rinda:** `components/admin/AdminListingAnalysisPhotos.tsx:193-206`
- **Scenārijs:** Šaurs ekrāns, operators ritina avotu bloku ar pirkstu pa foto sīktēliem.
- **Risks:** `touchAction: "none"` uz katras bildes vienmēr ieslēgts. Pirksts uz režģa nevelk lapu; vilkšana sākas ar 5 px slieksni (PointerSensor).
- **Ieteikums:** Atdarīt `IrissOfferImageSorter` paraugu: atsevišķs «Kārtot» režīms vai vilkšana tikai no roktura (kā konsultācijas slotos).
- **lēmums Claude/Nils:** lēmums Claude/Nils (touchAction / «Kārtot»).

### DND-003 · Augsts · optimistiska foto secība bez atgriešanas pie saglabāšanas kļūdas

- **Fails:rinda:** `components/admin/OrderDetailWorkspace.tsx:2787-2810`, `1666-1788`; `AdminListingAnalysisPhotos.tsx:384-393`, `717-731`
- **Scenārijs:** Pārkārtots galerijas foto; `persistFullWorkspaceRef` atgriež `false` (tīkls, `stale_revision`, Blob izslēgts).
- **Risks:** `flushSync` jau atjauninājis UI un localStorage. Kļūdas gadījumā stāvoklis netiek atspiests uz servera; pēc pilnas lapas pārlādes secība atkal no servera (mulsinoši).
- **Ieteikums:** Saglabāt snapshot pirms strukturālās izmaiņas; pie `!result.ok` atjaunot `photoGroups` vai rādīt «Secība nav saglabāta» ar pogām Atcelt / Mēģināt vēlreiz.
- **lēmums Claude/Nils:** labots 2. solī · `persistStructuralChangeWithRollback`, kļūdas teksts galerijā.
- **Statuss:** Labots 2. solī.

### DND-004 · Vidējs · dīlera «Foto klientam» nav secības vilkšanas

- **Fails:rinda:** `components/admin/AdminDealerPhotos.tsx:144-205`
- **Scenārijs:** Operators vēlas mainīt PDF galerijas secību atlasītajām atsaucēm.
- **Risks:** Secību var mainīt tikai pievienošanas/`items` masīva loģikā kodā; UI ir tikai Blur / Titulbilde / Sūtīt. Titulbilde ir pēc `coverId`, ne pēc indeksa (labi), bet galerijas secība paliek neērti nemaināma.
- **Ieteikums:** Vienota kārtotāja režģa ietvere (kā avotu foto) vai ‹ › pogas katram ierakstam.
- **lēmums Claude/Nils:** lēmums Claude/Nils.

### DND-005 · Vidējs · PD foto saīsinātajā režģī nevar vilkt aiz 12. bildes

- **Fails:rinda:** `components/admin/iriss-piedavajumi/PdPhotoSorter.tsx:218-222`, `299-335`
- **Scenārijs:** Vairāk nekā 12 foto, režīms «Saīsināt», operators vēlas vilkt 15. bildi uz sākumu.
- **Risks:** `SortableContext items={shownIds}` satur tikai pirmās `COLLAPSED` (12) pozīcijas. Pārējās nav sortable kontekstā līdz «Rādīt visas».
- **Ieteikums:** Brīdinājums pie saīsinājuma vai automātiska izvēršana, kad sākas vilkšana.
- **lēmums Claude/Nils:** lēmums Claude/Nils.

### DND-006 · Vidējs · IRISS papildu bloku secība bez tastatūras

- **Fails:rinda:** `components/admin/IrissOfferBlocksSheet.tsx:160-161`, `192-208`
- **Scenārijs:** Tikai `PointerSensor` (6 px); nav `KeyboardSensor`. Operators ar tastatūru / pārslēdzamu kontroli.
- **Risks:** Blokus nevar pārkārtot bez peles vai touch drag uz ≡.
- **Ieteikums:** Pievienot `KeyboardSensor` + `sortableKeyboardCoordinates` kā `PdPhotoSorter`.
- **lēmums Claude/Nils:** labots 2. solī · `KeyboardSensor` + aria, bez vizuālām izmaiņām.
- **Statuss:** Labots 2. solī.

### DND-007 · Vidējs · konsultācijas foto dzēšana vienmēr noņem no UI

- **Fails:rinda:** `components/admin/AdminConsultationSlotPhotos.tsx:253-265`
- **Scenārijs:** `DELETE` neizdodas (tīkls, 500), bet `onPhotosStructuralCommit` jau filtrē lokāli.
- **Risks:** Iekšējā pretruna ar `AdminListingAnalysisPhotos` K1b paraugu (serveris neapstiprina - UI nemaina).
- **Ieteikums:** Commit tikai ja `res.ok`; citādi kļūdas ziņa.
- **lēmums Claude/Nils:** lēmums Claude/Nils.

### DND-008 · Vidējs · vēstures PDF drop ņem tikai pirmo failu

- **Fails:rinda:** `components/admin/AdminHistoryVendorPdfUpload.tsx:299-303`, `354-359`
- **Scenārijs:** Operators nometa vairākus PDF uz AutoDNA / CarVertical drop zonu.
- **Risks:** Tiek augšupielādēts tikai `files[0]`; pārējie klusi ignorēti.
- **Ieteikums:** Rādīt paziņojumu vai secīgi augšupielādēt visus `.pdf` (ja produkts to atļauj).
- **lēmums Claude/Nils:** lēmums Claude/Nils.

### DND-009 · Vidējs · sacensība: ātras PD foto pārvietošanas un PATCH

- **Fails:rinda:** `components/admin/iriss-piedavajumi/PiedavajumsDetail.tsx:745-748`
- **Scenārijs:** Divas vilkšanas pēc kārtas; katra `setTimeout(..., 0)` izsauc `saveRef.current({ silent: true })`.
- **Risks:** Paralēli PATCH pie vienā piedāvājumā var izdoties «pēdējais uzvar», bet starpīgiem stāvokļiem iespējama īslaicīga servera secības neatbilstība (atkarīgs no API apvienošanas).
- **Ieteikums:** Secīga rinda (kā `enqueueWorkspacePersist`) vai debounce ar vienu PATCH pēc pauzes.
- **lēmums Claude/Nils:** labots 2. solī · `enqueueIrissPdSave`.
- **Statuss:** Labots 2. solī.

### DND-010 · Zemāks · PRO galerijā nav ↑↓ pogu (tikai drag un tastatūra uz fokusētu elementu)

- **Fails:rinda:** `components/admin/AdminListingAnalysisPhotos.tsx:207-208`; salīdz. `PdPhotoSorter.tsx:148-156`
- **Scenārijs:** Operators bez precīza peles / touch vilkšanas vēlas pabīdīt bildi par vienu vietu.
- **Risks:** `aria-label` min «atstarpi un bultas», bet pieejama tikai `@dnd-kit` tastatūras kārtotājs uz fokusētas kartītes; skaidru ‹ › nav.
- **Ieteikums:** Pogas kā PD vai atsevišķs rokturis ar dokumentētu tastatūras shortcuts.
- **lēmums Claude/Nils:** lēmums Claude/Nils.

### DND-011 · Zemāks · portfeļa iemešana ārpus zonas var atvērt failu pārlūkā

- **Fails:rinda:** `components/admin/OrderDetailWorkspace.tsx:6339-6362`
- **Scenārijs:** Operators nometa PDF/attēlu uz pasūtījuma lapas, bet ne uz portfeļa joslas.
- **Risks:** Nav globāla `preventDefault` kā `AdminListingAnalysisPhotos` (`useEffect` uz `window` dragover/drop). Pārlūks var atvērt failu jaunā cilnē; nesaglabāts cits darbs risks.
- **Ieteikums:** Tāds pats `window` blokētājs, kamēr atvērts pasūtījuma workspace.
- **lēmums Claude/Nils:** labots 2. solī · `attachWorkspaceFileDropGuard` uz workspace sakni.
- **Statuss:** Labots 2. solī.

### DND-012 · Zemāks · admin izvēlnes saglabāšana serverī klusi neizdodas

- **Fails:rinda:** `components/admin/mobile/MenuGrid.tsx:128-147`
- **Scenārijs:** Pēc kārtošanas `PUT /api/admin/menu-layout` neizdodas (bez tīkla).
- **Risks:** `localStorage` atjaunināts; servera dati vecāki; cita ierīce neatspoguļo izkārtojumu. Nav atgriešanas vai kļūdas bannera.
- **Ieteikums:** Rādīt «Nav saglabāts serverī» un atkārtot.
- **lēmums Claude/Nils:** lēmums Claude/Nils.

### DND-013 · Zemāks · konsultācijas augšupielāde: vairāki faili, par katru strukturāls commit

- **Fails:rinda:** `components/admin/AdminConsultationSlotPhotos.tsx:174-231`
- **Scenārijs:** Vienā drop pievieno 5 JPEG; cikls pēc katra veiksmīga POST izsauc `onPhotosStructuralCommit(rolling)`.
- **Risks:** Saistībā ar vecāka debounced saglabāšanu var raidīt vairākus PATCH / persist viļņus; reti - vidējs stāvoklis refresh laikā.
- **Ieteikums:** Viens commit pēc cikla vai batch API.
- **lēmums Claude/Nils:** -

### DND-014 · Zemāks · neatbalstīti faili drop zonā klusi ignorēti

- **Fails:rinda:** `components/admin/AdminListingAnalysisPhotos.tsx:447-462`, `562-570`; `AdminConsultationSlotPhotos.tsx:176-177`, `356-362`
- **Scenārijs:** Nomests `.pdf` vai `.zip` uz foto drop.
- **Risks:** `collectImageFiles` atgriež tukšu masīvu; nav statusa «tikai attēli». (PDF laukumi atsevišķi ar `accept=application/pdf`.)
- **Ieteikums:** Īss `setError` / «Šeit pieņemam tikai attēlus».
- **lēmums Claude/Nils:** -

### DND-015 · Informācija · labs paraugs: PRO sludinājuma titulbilde pēc id

- **Fails:rinda:** `components/admin/OrderDetailWorkspace.tsx:2816-2881`; `lib/listing-cover-photo.ts`
- **Scenārijs:** Pārkārtota galerija bez titulbildes pogas.
- **Risks:** Zems. `coverPhoto` atsevišķi no `photos[]` secības; PDF titulbilde nepāriet uz nejaušu indeksu.
- **Ieteikums:** Saglabāt modeli; IRISS piedāvājumam saskaņot ar DND-001.
- **lēmums Claude/Nils:** lēmums Nils · sludinājumā titulbilde ir id, ne indekss.

### DND-016 · Informācija · labs paraugs: PD foto vāks = indekss 0

- **Fails:rinda:** `components/admin/iriss-piedavajumi/PdPhotoSorter.tsx:138`, `331`; `PiedavajumsDetail.tsx:744`
- **Scenārijs:** Dokumentēts «pirmā ir vāks»; ★ / pārvietošana uz `ids[0]`.
- **Risks:** Apzināts dizains; atšķiras no pasūtījuma piedāvājuma `coverAttachmentId`.
- **Ieteikums:** Dokumentācijā skaidrot divus modeļus (PD indekss vs IRISS id).
- **lēmums Claude/Nils:** lēmums Nils · PD vāks pēc pozīcijas.

### DND-017 · Informācija · labs paraugs: IRISS bilde telefonā - «Kārtot» režīms

- **Fails:rinda:** `components/admin/IrissOfferImageSorter.tsx:46-56`, `91-92`, `184`
- **Scenārijs:** Telefons skatā; vilkšana tikai «Kārtot» vai datorā ar fine pointer.
- **Risks:** Zems konflikts ar ritināšanu skatā.
- **Ieteikums:** Izmantot kā etalonu PRO `AdminListingAnalysisPhotos` mobilajam (sk. DND-002).
- **lēmums Claude/Nils:** lēmums Claude · j61 mobilais paraugs.

### DND-018 · Informācija · labs paraugs: drop `dragleave` ar dziļuma skaitītāju

- **Fails:rinda:** `components/admin/AdminListingAnalysisPhotos.tsx:542-560`; `AdminHistoryVendorPdfUpload.tsx:339-352`
- **Scenārijs:** Kursors šķērso bērnu elementus drop zonā.
- **Risks:** `dropDepthRef` samazina mirgošanu; standarta HTML5 patterns.
- **Ieteikums:** Turpināt lietot visur, kur ir ligzdoti elementi.
- **lēmums Claude/Nils:** -

### DND-019 · Informācija · workspace foto persist rinda

- **Fails:rinda:** `lib/admin-workspace-persist-queue.ts:10-30`
- **Scenārijs:** Divas ātras pārkārtošanas PRO pasūtījumā.
- **Risks:** `enqueueWorkspacePersist` serializē darbus pa `sessionId`; otrajam persist jābūt jaunākam body. Atlikušais risks - lokālā UI jau optimistisks (DND-003).
- **Ieteikums:** Kombinēt ar rollback pie kļūdas.
- **lēmums Claude/Nils:** -

### DND-020 · Informācija · portfeļa `blob:` URL atsaukšana pie kļūdas

- **Fails:rinda:** `components/admin/OrderDetailWorkspace.tsx:4659-4692`, `4901-4904`
- **Scenārijs:** IndexedDB saglabāšana neizdodas pēc faila nomešanas.
- **Risks:** Jauns `createObjectURL` tiek `revoke` ja ieraksts nekad neienāca `portfolio` state.
- **Ieteikums:** Saglabāt; pārbaudīt citus preview ceļus (`AdminDealerSendExtraFiles` jau revoke lifecycle).
- **lēmums Claude/Nils:** -

### DND-021 · Informācija · Autoparks /STOCK bez admin kārtotāja

- **Fails:rinda:** `components/admin/iriss-autoparks-v2/ui.tsx` (attēlošana); `/STOCK` ceļš caur API
- **Scenārijs:** Operators grib mainīt STOCK bilžu secību admin UI.
- **Risks:** Nav `DndContext` autoparkā; secību nosaka Dropbox / importa avots, ne vilkšana.
- **Ieteikums:** Ja vajadzīgs, atsevišķs produkta lēmums (ārpus šī audita 2. solim).
- **lēmums Claude/Nils:** lēmums Nils · pagaidām nav admin reorder.

### DND-022 · Informācija · loģistikas kravas plāns (`IrissLogistikaCargoPlan`)

- **Fails:rinda:** `components/admin/iriss-logistika/IrissLogistikaCargoPlan.tsx:6-22`, `368+`
- **Scenārijs:** Auto vilkti starp adresēm / spainīšiem; Mouse + Touch sensori, undo stack.
- **Risks:** Persist atkarīgs no vecāka `onPlanChange` (nav šī audita e2e). Atsevišķs no foto STOCK.
- **Ieteikums:** 2. solī: pārbaudīt refresh pēc API saglabāšanas un konkurenci ar kartes atjauninājumu.
- **lēmums Claude/Nils:** -

---

## Kopsavilkums prioritātēm (2. solim)

1. **DND-001** (IRISS vāks pēc drag) - funkcionāla kļūda.
2. **DND-002 + DND-003** - mobilais PRO un uzticamība pēc refresh.
3. **DND-007, DND-009** - datu konistence piedāvājumos / konsultācijās.
4. Pārējie - UX un skaidrība (pogas, kļūdu ziņas, daudzfails drop).

Tests trackers: `lib/drag-drop-audit.test.ts` (`DRAG_DROP_KNOWN_DEBT_COUNT` = 9 atlikušie parādi ar `it.todo`; DND-001, 003, 006, 009, 011 aizvērti 2. solī).

Nākamais solis: implementācijas PR ar uzvedības testiem (`lib/` / `renderHtml`), ne ar `toContain` uz komponentu avotu.