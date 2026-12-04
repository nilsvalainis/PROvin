# Audits: JSON datu shēmu versijas, atpakaļsaderība un migrācijas

**Datums:** 2025-12-04  
**Apjoms:** 1. solis - tikai testi un dokumentācija (bez produkta koda izmaiņām).  
**Repozitorijs:** PROVIN / IRISS (viens Next.js monorepo, Vercel Blob + lokālais FS `.data/`).

## Kopsavilkums

Dati glabājas kā atsevišķi JSON dokumenti (pasūtījums = viens fails, partneri = viens kopējs fails u.tml.). **Nav vienotas `schemaVersion` konvencijas** visā sistēmā. Daļa dokumentu lieto `version: 1`, `v: 1` vai `workspaceRevision`; lielākā daļa PRO pasūtījumu un melnrakstu to vispār nenes.

Parse slāņi parasti **pārbūvē tikai zināmos laukus** (whitelist). Tas ir droši pret nejaušu datu izmantošanu UI, bet **forward-compat** (jaunāks deploy ieraksta laukus, vecāks deploy tos izdzēš) un **nezināmu lauku saglabāšana** ir vājās vietas. B2B `createJsonDocStore` un daudzi IRISS ceļi labi atšķir „lasīšanas kļūdu” no „tukša dokumenta”; tas samazina nejaušu dzēšanu pēc tīkla kļūdas.

| Teritorija | Shēmas versija | CAS / ifMatch | Nezināmi lauki | Viens bojāts elements sarakstā |
|------------|----------------|---------------|----------------|------------------------------|
| PRO pasūtījuma JSON | `workspaceRevision` (nav `v`) | Jā (Blob/FS) | **Pazūd** pie PATCH | N/A (viens fails) |
| PRO workspace | Nav | Caur draft | Normalizē blokus | N/A |
| IRISS pasūtījums | `workspaceRevision` | Jā | **Pazūd** pie write (izņ. 4 retain) | Saraksta rindas: skip |
| Autoparks v2 | `version: 1` | Logistics CAS | Strip pie normalize | Auto: skip |
| Pavadzīmes indekss | `version: 1` | Nē (overwrite put) | Daļēji | Slikts items: skip |
| Staff / B2B partneri | `version: 1` | `createJsonDocStore` | Strip | Lietotājs/partneris: skip |
| Karodziņu indekss | `v: 1` | Atsevišķi | Strikta shēma | Viss dokuments → `null` |
| Rēķinu skaitītājs | Nav | **Nē** | Atstāj skaitļu atslēgas | N/A |
| Iestatījumi (menu layout u.c.) | Nav | Logistics fail | Daļēji | Atkarīgs no faila |

## Slāņi un faili

- **Kopīgs JSON dokuments:** `lib/b2b-json-doc-store.ts` (CAS, parse callback, lasīšanas kļūda ≠ tukšs).
- **PRO pasūtījumi / melnraksti:** `lib/admin-order-draft-store.ts`, `lib/admin-order-workspace-persist.ts`, `lib/admin-dashboard-draft-index.ts`.
- **IRISS pasūtījumi:** `lib/iriss-pasutijumi-store.ts`, `lib/iriss-criteria-migrate.ts`, `lib/iriss-server-owned-fields.ts`.
- **Autoparks v2:** `lib/iriss-autoparks-v2-store.ts`, `lib/iriss-autoparks-v2.ts`, `lib/iriss-logistics-store.ts`.
- **Pavadzīmes:** `lib/iriss-pavadzimes-store.ts`.
- **Staff:** `lib/staff-store.ts`, `lib/staff-types.ts`.
- **B2B:** `lib/b2b-partner-store.ts`, u.c. ar `createJsonDocStore`.
- **Indeksi:** `lib/admin-orders-flags-index-core.ts`, `lib/admin-orders-flags-index-store.ts`.
- **Rēķinu skaitītājs:** `lib/invoice-counter.ts`, `lib/b2b-topup-invoice-number.ts`.
- **Datumi:** `lib/clean-date-str.ts` (`00.MM.YYYY` → `01.MM.YYYY`, DD.MM.YYYY un ISO).

Testu kopa šim auditam: `lib/schema-migration-audit.test.ts` (uzvedība + `SCHEMA_MIGRATION_KNOWN_DEBT_COUNT`).

---

## Atradumi

### P1 - augsta ietekme / datu zuduma risks

#### P1-1. PRO pasūtījuma JSON: nezināmi augšējā līmeņa lauki pazūd pie jebkura PATCH

- **Kur:** `lib/admin-order-draft-store.ts` - `normalizeLoadedDraft` (apm. 301-419), `extraDraftPersistFields` (421-432), `patchOrderDraftUnlocked` dokuments (1001-1010).
- **Kas notiek:** Lasīšana uzbūvē tikai whitelist. Rakstīšana veido jaunu objektu bez laukiem, kas nav kodā. Ja jaunāks deploy ierakstījis eksperimentālu lauku un nāk PATCH (arī no vecāka preview/rollback), lauks **pazūd no Blob**.
- **Tests:** `lib/schema-migration-audit.test.ts` fiksē pašreizējo uzvedību (lauks pazūd).
- **Ieteikums:** Produkta lēmums: vai saglabāt `unknownFields` blobā, vai obligāta `schemaVersion` + migrācijas; līdz tam jaunus top-level laukus pievienot tikai ar `extraDraftPersistFields` + `normalizeLoadedDraft` pārī.

#### P1-2. Vercel rollback uz vecāku deploy: vecāks kods var pārrakstīt jaunākus laukus

- **Kur:** Visi ceļi, kas raksta **pilnu** JSON no in-memory stāvokļa (PRO `patchOrderDraft`, IRISS `writeIrissPasutijums`, u.c.).
- **Kas notiek:** Jaunāks production ieraksta laukus. Rollback → vecāks serveris ar PATCH saglabā dokumentu bez tiem. Nav automātiskas aizsardzības Blob pusē.
- **Tests:** `it.todo` (lēmums) - nepieciešama stratēģija, ne tikai unit tests.
- **Ieteikums:** `it.todo` **lēmums Claude/Nils:** rollout/rollback politika (tikai read-only rollback, vai obligāts forward-compat slānis, vai īslaicīgi dubultā rakstīšana).

#### P1-3. Rēķinu skaitītājs: Blob rakstīšana bez salīdzinošā rakstīšanas (CAS)

- **Kur:** `lib/invoice-counter.ts` - `writeCounterToBlob` (62-74), `nextInvoiceSequenceForYear` (185+).
- **Kas notiek:** `read` → `+1` → `put` ar `allowOverwrite: true`. Divi paralēli pieprasījumi var dot **dublikātu rēķina numuru** vai pazaudētu inkrementu.
- **Tests:** `it.todo` (izmēģinājuma tests ar mock Blob).
- **Ieteikums:** CAS (`ifMatch`) vai atsevišķs atomārs skaitītāja serviss; FS ceļš arī nav drošs zem concurrency.

#### P1-4. Pavadzīmju indekss: JSON sintakses kļūda lasīšanā → tukšs indekss atmiņā

- **Kur:** `lib/iriss-pavadzimes-store.ts` - `parseIndex` (74-90), `readIndex` (111-128).
- **Kas notiek:** `JSON.parse` catch → `emptyIndex()`. Mutācija, kas balstās uz šo lasījumu un raksta atpakaļ, var **pārrakstīt pilnu indeksu** ar tukšu sarakstu.
- **Tests:** `it.todo`.
- **Ieteikums:** Sintakses kļūdā mest kļūdu (kā `b2b-json-doc-store`), nerakstīt, kamēr nav veiksmīgas lasīšanas.

### P2 - vidēja ietekme / kropļojums vai slēpts parāds

#### P2-1. IRISS pasūtījums: nezināmi augšējā līmeņa lauki pazūd pie saglabāšanas

- **Kur:** `lib/iriss-pasutijumi-store.ts` - `normalizeRecord` (519-611), `writeIrissPasutijums` (1185+).
- **Kas notiek:** Tikai `IRISS_RETAIN_WHEN_OMITTED` (advance, communicationEvents, foto) tiek saglabāti, ja PATCH tos neietver. Citi nezināmi lauki (piem. `legacyMarker` testos) **pazūd** pēc write.
- **Tests:** `lib/iriss-pasutijumi-legacy-roundtrip.test.ts` (nelietotais lauks failā paliek, kamēr nav write); `schema-migration-audit.test.ts` pārbauda write.
- **Ieteikums:** Jauni lauki tikai caur tipiem + `normalizeRecord`; vai `_extra` objekts forward-compat.

#### P2-2. Pasūtījumu karodziņu indekss: `v !== 1` → viss dokuments noraidīts

- **Kur:** `lib/admin-orders-flags-index-core.ts` - `parseOrderFlagsIndex` (31-35).
- **Kas notiek:** Kešs kļūst `null`, pilna pārbūve no N avota failiem. Nav migrācijas no v1 uz v2.
- **Tests:** `lib/admin-orders-flags-index-core.test.ts`; `schema-migration-audit.test.ts`.
- **Ieteikums:** Nākotnes `v: 2` ar `migrateV1ToV2` pirms parse noraidīšanas.

#### P2-3. IRISS `listStatus`: nezināma enum vērtība → klusīgi `"active"`

- **Kur:** `lib/iriss-pasutijumi-types.ts` - `parseIrissPasutijumsListStatus` (215-218).
- **Kas notiek:** Vecs vai bojāts statuss (piem. pārdēvēts bez migrācijas) **maina uzvedību** (meklēšana, UI čipi), ne crash.
- **Tests:** `schema-migration-audit.test.ts`.
- **Ieteikums:** Nezināms statuss → saglabāt raw + brīdinājums adminā, vai explicit `unknown` statuss.

#### P2-4. IRISS Google kontakta statuss: vērtība ārpus saraksta tiek nomesta

- **Kur:** `lib/iriss-pasutijumi-store.ts` (600-603).
- **Kas notiek:** Lasīšanā `googleContactStatus` pazūd; nākamais write to ne atjauno.
- **Tests:** `it.todo`.
- **Ieteikums:** Kā `listStatus` - migrācijas tabula vai saglabāt raw string.

#### P2-5. Menu layout JSON: `readAll` bez dziļas validācijas top-level atslēgām

- **Kur:** `lib/admin-menu-layout-store.ts` - `readAll` (39-41), `writeMenuLayout` (49-53).
- **Kas notiek:** Nezināmas atslēgas var palikt failā; jaunāks lauks no cita deploy var pazust, ja tikai viens workspace tiek atjaunināts, bet struktūra ir stabilāka nekā PRO draft.
- **Tests:** `it.todo` **lēmums Claude/Nils** (vai layout JSON vispār skaidrs ar `version`).
- **Ieteikums:** `version` + `sanitize` visam failam.

#### P2-6. Autoparks v2: nezināms `sources` avota atslēgas tips tiek izmests

- **Kur:** `lib/iriss-autoparks-v2.ts` - `normalizeSources` (419-425).
- **Kas notiek:** Enum ārpus `V2_SOURCES` pazūd pēc roundtrip. Nav crash.
- **Tests:** `schema-migration-audit.test.ts` ar `normalizeCarV2` / `normalizeAutoparksV2State`.
- **Ieteikums:** Paplašināt enum vai glabāt `unknownSources` līdz migrācijai.

### P3 - zema ietekme / dokumentācija / konsekvence

#### P3-1. Nav vienotas `schemaVersion` / dokumentācijas kartes visiem JSON tipiem

- **Ieteikums:** `docs/audits/` papildināt ar vienu tabulu (ceļš Blob, versijas lauks, CAS, atbildīgais store).

#### P3-2. `workspaceRevision` nav shēmas versija

- **Kur:** PRO un IRISS pasūtījumi.
- **Kas notiek:** Konfliktu risināšanai der, bet nesaka, kāda JSON forma sagaidāma.
- **Ieteikums:** Atsevišķs `schemaVersion` vai `docVersion` blakus revision.

#### P3-3. Datumu formātu dažādība glabāšanā

- **Kur:** `lib/clean-date-str.ts`; IRISS `orderDate` kā brīva virkne; Autoparks `arrivedAt` u.c.
- **Kas notiek:** `00.MM.YYYY` normalizējas tekstā; kārtošanai `parseDotOrIsoDateToMs` atbalsta ISO un LV punktu formātus.
- **Tests:** `lib/clean-date-str.test.ts`; `schema-migration-audit.test.ts`.
- **Ieteikums:** Glabāšanā vienoties par ISO datumu vai dokumentēt izņēmumus.

#### P3-4. Karodziņu indekss: `entries` netiek validēti pa ierakstu

- **Kur:** `lib/admin-orders-flags-index-core.ts` (31-35).
- **Kas notiek:** Bojāts entry var izraisīt runtime kļūdas vēlāk, ne parse laikā.
- **Ieteikums:** `parseOrderFlagsEntry` katram id.

---

## Kas darbojas labi (fiksēts testos)

- **B2B JSON store:** tīkla kļūda un masīvs kā sakne nerada tukšu dokumentu (`lib/b2b-json-doc-store.test.ts`).
- **IRISS saraksta rindas:** slikts elements tiek izlaists, pārējie paliek (`parseListRows`, 622-633).
- **IRISS omit retain:** `retainIrissOmittedFields` saglabā advance/komunikāciju/foto, ja PATCH tos neietver (`lib/iriss-pasutijumi-advance-save.test.ts`).
- **B2B partneri / staff:** slikts partneris/lietotājs izkrist, dokuments netiek atmests (`lib/b2b-partner-doc.test.ts`).
- **Karodziņu indekss:** vecāks `at` nepārraksta jaunāku entry (`lib/admin-orders-flags-index-core.test.ts`).
- **PRO workspace shrink:** revīzijas un brīdinājumi pret lielu datu zudumu (`lib/admin-order-draft-store.safety.test.ts`).
- **Veci IRISS pasūtījumi bez jauniem laukiem:** noklusējumi tukšiem laukiem (`lib/iriss-pasutijumi-new-fields.test.ts`).

---

## Nākamie soļi (ārpus šī PR)

1. Apstiprināt forward-compat politiku (P1-1, P1-2).
2. Invoice counter CAS (P1-3).
3. Pavadzīmju indeksa lasīšanas kļūdu semantika (P1-4).
4. Enum migrācijas (`listStatus`, Google statuss, Autoparks sources).
5. Vienots shēmu reģistrs (P3-1).

---

## Saistītie testi un parāda skaitītājs

- `lib/schema-migration-audit.test.ts`
- `export const SCHEMA_MIGRATION_KNOWN_DEBT_COUNT` = skaits `it.todo` ar P1/P2 šajā failā (bez produkta labojumiem šajā solī).