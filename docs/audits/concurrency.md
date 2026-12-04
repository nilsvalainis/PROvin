# Vienlaicības un sacensību audits (serveris)

Datums: 2025-12-04. Apjoms: `app/api/**`, `lib/**` (bez produkta labojumiem šajā solī).  
Mērķis: dokumentēt zināmo paralēlisma risku (pazaudēti ieraksti, dublikāti, daļēji konsekvents stāvoklis).

## Kā lasīt

| Lauks | Nozīme |
| --- | --- |
| **ID** | Atkārtojama atsauce testos (`CC-00N`). |
| **Smagums** | `kritisks` (nauda / juridisks numurs), `augsts` (datu zudums adminā), `vidējs` (biežs UX / operācijas), `zems` (statistika / labojams nākamajā ciklā). |
| **lēmums Claude/Nils** | Biznesa vai arhitektūras izvēle, ko šis audits neizdara automātiski. |
| **Status** | `atvērts` \| `salabots` (PR #1721) \| `lēmums Claude/Nils` (apzināti atlikts). |

## Pozitīvi paraugi (īsumā)

- `lib/conditional-write.ts`, `lib/blob-if-match-put.ts`, `lib/b2b-json-doc-store.ts` - compare-and-swap ar Blob `ifMatch`.
- Pasūtījuma melnraksts: `patchOrderDraft` ar `expectedWorkspaceRevision`, `withDraftWriteLock`, Blob lease (`lib/admin-order-draft-store.ts`).
- Dīlera dati: `claimDealerDataJobRun` / `upsertDealerDataJob` (`lib/dealer-data-job-store.ts`).
- B2B eiro maks un kredīti: `updateB2bWallet`, `updateB2bCreditWallet` (`lib/b2b-json-doc-store` / credit store).
- Pavadzīmes: `createJsonDocStore` + procesa `withLock` (`lib/iriss-waybill-requests-store.ts`).
- Stripe webhook: `runStripeFulfillmentStepOnce`, sesijas atslēga (`app/api/webhooks/stripe/route.ts`).
- CSDD maksas auto: darba `leaseId` / `leaseUntil` (`lib/csdd-paid-auto.ts`, `lib/csdd-paid-auto-store.ts`).

---

## Atradumi

### CC-001

| | |
| --- | --- |
| **Vieta** | `lib/invoice-counter.ts:185-204` (arī `lib/b2b-topup-invoice-number.ts:27`, `lib/invoice-storage.ts` caur `getOrBuildInvoicePdfForSession`) |
| **Scenārijs** | Divi apmaksas webhooki vai vienlaicīgi rēķina ģenerējumi nolasa vienu un to pašu `_meta/invoice-year-sequence.json`, abi palielina skaitītāju un raksta ar `put(..., allowOverwrite: true)` bez ETag. Iespējams vienāds rēķina numurs divām sesijām. |
| **Smagums** | kritisks |
| **Ieteikums** | CAS uz skaitītāja (kā `putBlobBodyIfMatch`) vai cits atomārs secības avots; pēc konflikta retry. Pārbaudīt jau esošo `repairPaidOrderInvoiceNumbers`. |
| **lēmums Claude/Nils** | Vai dubultā numura risks ir pieņemams līdz migrācijai, ja PDF jau kešots ar numuru melnrakstā. |
| **Status** | salabots (`lib/blob-json-cas.ts`, `nextInvoiceSequenceForYear` ar CAS; `lib/invoice-counter.test.ts`). |

### CC-002

| | |
| --- | --- |
| **Vieta** | `lib/pkd-commission-invoice-store.ts:298-319` |
| **Scenārijs** | Divi admini vienlaicīgi izsauc „jauns PKD rēķins”: abi nolistē melnrakstus, abiem `nextSeq` ir vienāds, abi izveido `PKD-YYYY-NNN` failu - otrais pārraksta pirmo. |
| **Smagums** | augsts |
| **Ieteikums** | Gada secības skaitītājs ar CAS (atsevišķs no PKD list) vai `create` ar sagaidāmu konfliktu un retry. |
| **lēmums Claude/Nils** | Vai PKD rēķinus turpināt veidot rokas darba režīmā ar retu paralēlismu. |
| **Status** | salabots (gada secība caur `mutateJsonDocument` / `pkd-commission-invoice-year-sequence.json`). |

### CC-003

| | |
| --- | --- |
| **Vieta** | `lib/admin-manual-orders.ts:246-252`, `285-305` |
| **Scenārijs** | Divi pieprasījumi atjauno `manual_orders_index.json`: otrā rakstīšana var pārrakstīt pirmā pievienoto vai laboto manuālo pasūtījumu (lasīt-indeksu-rakstīt bez versijas). |
| **Smagums** | augsts |
| **Ieteikums** | `compareAndSwap` uz indeksa dokumenta vai sadalīt: viens JSON fails uz pasūtījumu + retais indeksa rebuild. |
| **lēmums Claude/Nils** | |
| **Status** | salabots (`mutateManualOrdersIndex` / CAS). |

### CC-004

| | |
| --- | --- |
| **Vieta** | `lib/admin-stripe-paid-index.ts:155-159` |
| **Scenārijs** | Webhook `upsertStripePaidIndexRow` un fona Stripe refresh vienlaicīgi maina `admin-stripe-paid-index.json` - pazūd rinda vai atgriežas novecojusi VIN/tips. |
| **Smagums** | vidējs |
| **Ieteikums** | CAS rakstīšana; merge pēc `id` ar monotonu `created`; indeksu uzskatīt par kešu un biežāk pārbūvēt no avota. |
| **lēmums Claude/Nils** | |
| **Status** | salabots (`mutateStripePaidIndex`). |

### CC-005

| | |
| --- | --- |
| **Vieta** | `lib/listing-peek-store.ts:277-338` |
| **Scenārijs** | Divi klienti iesniedz formu reizē: abi nolasa to pašu `index.json`, abi iziet cooldown pārbaudi un abi pievieno ierakstu - iespējami divi „ātrās apskates” pieteikumi vai pazaudēts trešā ieraksta. |
| **Smagums** | vidējs |
| **Ieteikums** | Viena ieraksta CAS uz `listing-peeks/index.json` vai idempotence pēc e-pasta/telefona atslēgas servera pusē. |
| **lēmums Claude/Nils** | Vai dubults pieteikums ir tikai operacionāla kaitēšana. |
| **Status** | salabots (`mutateListingPeekDoc`). |

### CC-006

| | |
| --- | --- |
| **Vieta** | `lib/blog/view-store.ts:155-169` |
| **Scenārijs** | Paralēli skatījumi: read-modify-write bez ETag - daļa +1 nepieskaitās (kods to jau pieņem). |
| **Smagums** | zems |
| **Ieteikums** | Ja precizitāte svarīga: CAS vai pieņemt aptuveno skaitu (pašreizējais komentārs). |
| **lēmums Claude/Nils** | |
| **Status** | atvērts. |

### CC-007

| | |
| --- | --- |
| **Vieta** | `lib/blog/comment-store.ts:166-184` |
| **Scenārijs** | Divi komentāri vai admina dzēšana + jauns komentārs reizē: viena izmaiņa pazūd no masīva. |
| **Smagums** | vidējs |
| **Ieteikums** | CAS uz slug dokumenta; moderācijai - tā pati shēma. |
| **lēmums Claude/Nils** | |
| **Status** | atvērts. |

### CC-008

| | |
| --- | --- |
| **Vieta** | `lib/business-poga-stats-store.ts:67-72` (komentārs `16-18`) |
| **Scenārijs** | Paralēli klikšķi uz Business pogas: read-modify-write dienas failā - zaudēts +1. |
| **Smagums** | zems |
| **Ieteikums** | CAS vai pieņemt aptuveno statistiku (kā dokumentēts). |
| **lēmums Claude/Nils** | Jau apzināti pieņemts zudums statistikā. |
| **Status** | atvērts. |

### CC-009

| | |
| --- | --- |
| **Vieta** | `lib/cron-notify-dedupe-store.ts:68-79` |
| **Scenārijs** | Divi cron procesi vienlaicīgi atjauno dedupe JSON: otrā rakstīšana var pārrakstīt `entries` - atkārtots push/e-pasts par to pašu notikumu. |
| **Smagums** | vidējs |
| **Ieteikums** | CAS uz `cron_notify/<scope>.json` vai dedupe atslēga ar atomāru „set if absent”. |
| **lēmums Claude/Nils** | |
| **Status** | salabots (`updateCronNotifyEntries` / CAS). |

### CC-010

| | |
| --- | --- |
| **Vieta** | `lib/quick-eval-store.ts:158-167` |
| **Scenārijs** | Divi admini rediģē vienu ātro vērtējumu: otra saglabāšana pārraksta pirmā avotu blokus (viens fails uz `peekId`, bez ETag). |
| **Smagums** | vidējs |
| **Ieteikums** | ETag/CAS uz `quick-evals/<id>.json` vai `expectedRevision` kā pasūtījuma melnrakstam. |
| **lēmums Claude/Nils** | |
| **Status** | salabots (`updateQuickEval` ar CAS). |

### CC-011

| | |
| --- | --- |
| **Vieta** | `app/api/admin/order-draft/seed-from-stripe/route.ts:92` |
| **Scenārijs** | Admin saglabā workspace, vienlaicīgi „seed no Stripe” izsauc `patchOrderDraft` bez `expectedWorkspaceRevision` - vecāks `orderEdits` PATCH var pārrakstīt svaigu workspace vai otrādi. |
| **Smagums** | augsts |
| **Ieteikums** | Vienmēr nodot `expectedWorkspaceRevision` vai `force` tikai ar apzinātu konfliktu risinājumu; serializēt ar `withDraftWriteLock` jau notiek, bet bez revīzijas pārbaude nav. |
| **lēmums Claude/Nils** | |
| **Status** | salabots (`expectedWorkspaceRevision` / 409 `stale_revision`). |

### CC-012

| | |
| --- | --- |
| **Vieta** | `app/api/checkout/route.ts:153-196`, `app/api/checkout/partner/topup/route.ts:62-93` |
| **Scenārijs** | Dubults klikšķis / atkārtots POST izveido vairākas Stripe Checkout sesijas par vienu nodomu. Maksājums parasti viens (webhook), bet vairākas sesijas un klienta apjukums. |
| **Smagums** | vidējs |
| **Ieteikums** | Idempotency-Key no klienta vai servera „pending checkout” ieraksts uz VIN/e-pastu TTL. |
| **lēmums Claude/Nils** | Vai pietiek ar rate limit un Stripe dashboard. |
| **Status** | lēmums Claude/Nils (šajā PR nemainīts). |

### CC-013

| | |
| --- | --- |
| **Vieta** | `app/api/partner/orders/route.ts:85-125` |
| **Scenārijs** | `Idempotency-Key` ir **neobligāts**. Dubults POST bez atslēgas, bet ar VIN spendKey logiku, var norakstīt divus kredītus, ja otro pasūtījumu vēl nav indeksā `findRecentPartnerVinOrder`. |
| **Smagums** | augsts |
| **Ieteikums** | Obligāta idempotency atslēga partnera API (kā `app/api/partner/wallet/purchase/route.ts:77-79`). |
| **lēmums Claude/Nils** | |
| **Status** | lēmums Claude/Nils (partnera API līgums). |

### CC-014

| | |
| --- | --- |
| **Vieta** | `app/api/operator-order/route.ts:47-80`, `lib/create-operator-order.ts:27-53` |
| **Scenārijs** | Integrācijas atkārtots POST izveido divus `manual_order_*` un divus melnrakstus (nav idempotences atslēgas). |
| **Smagums** | augsts |
| **Ieteikums** | `Idempotency-Key` vai unikāls `externalRef` no integrācijas ar dedupe indeksā. |
| **lēmums Claude/Nils** | |
| **Status** | atvērts. |

### CC-015

| | |
| --- | --- |
| **Vieta** | `vercel.json:148-154`, `app/api/cron/dealer-data-sweep/route.ts:27-33`, `app/api/cron/csdd-paid-auto/route.ts:14-26` |
| **Scenārijs** | Cron ik 5 min ar `maxDuration: 300` - garā palaišana var pārklāties ar nākamo (Vercel ne garantē vienu instanci). Divi sweeps var konkureēt par vienu darbu (daļēji atsākas ar `claim`/`lease`, bet lieks OneAuto/CSDD slodze un robežgadījumi). |
| **Smagums** | augsts |
| **Ieteikums** | Distributed lock (Blob CAS uz `cron-locks/<job>.json`) vai `schedule` garāks par maxDuration; palielināt `MAX_JOBS_PER_RUN` tikai pēc lock. |
| **lēmums Claude/Nils** | |
| **Status** | salabots (`lib/cron-run-lock.ts` uz abiem cron; `vercel.json` grafiks nemainīts). |

### CC-016

| | |
| --- | --- |
| **Vieta** | `lib/marketplace/load.ts:352-398`, `lib/marketplace/store.ts:270-277` |
| **Scenārijs** | Divas marketplace ielādes (cron + admin) nolasa `listings.json`, abas merge - pazūd listingi vai `runs` ieraksts. |
| **Smagums** | augsts |
| **Ieteikums** | CAS uz `marketplace/listings.json`; cron overlap skat. CC-015. |
| **lēmums Claude/Nils** | |
| **Status** | salabots (`mutateMarketplaceListingsState` load ceļā). |

### CC-017

| | |
| --- | --- |
| **Vieta** | `lib/iriss-pasutijumi-store.ts:775-782`, `1185-1268` |
| **Scenārijs** | Ieraksts ir ar `workspaceRevision`, bet `list_rows` indekss ir atsevišķs read-modify-write bez CAS - saraksts un detaļa var šķirties. |
| **Smagums** | vidējs |
| **Ieteikums** | Indeksa atjaunināšana ar CAS vai tikai derivēts kešs (pārbūve no ierakstiem). |
| **lēmums Claude/Nils** | |
| **Status** | atvērts. |

### CC-018

| | |
| --- | --- |
| **Vieta** | `lib/b2b-demo-store.ts:70-78`, `286-292` |
| **Scenārijs** | `withLock` darbojas tikai vienā Node procesā; Blob raksta ar `allowOverwrite` - divās Vercel instancēs demo tenant indekss var sadalīties. |
| **Smagums** | zems (demo) |
| **Ieteikums** | CAS vai nepublicēt demo uz vairākām instancēm bez JSON doc store. |
| **lēmums Claude/Nils** | |
| **Status** | atvērts (demo). |

### CC-019

| | |
| --- | --- |
| **Vieta** | `app/api/admin/source-block-photo/route.ts:181-186` (līdzīgi: `incident-photo`, `asv-photo`, `auto-records-photo`, `cc-vin-photo`, `listing-analysis-photo`) |
| **Scenārijs** | `Promise.all` dzēš daudzus foto: viena `deleteSourceBlockPhoto` neizdodas, atbilde tomēr `ok: true` ar pilnu `deleted` skaitu - daļa failu paliek, UI domā, ka viss dzēsts. |
| **Smagums** | vidējs |
| **Ieteikums** | `Promise.allSettled`, atgriezt `failed` sarakstu; idempotents delete. |
| **lēmums Claude/Nils** | |
| **Status** | salabots (`deleteAdminPhotosBatch` + `failedIds` sešos admin foto DELETE ceļos). |

### CC-020

| | |
| --- | --- |
| **Vieta** | `lib/contradiction-feedback-store.ts:74-79` (komentārs `21-22`) |
| **Scenārijs** | Append uz mēneša `.jsonl` through read+concat+write - paralēli lēmumi var zaudēt rindu (apzināti „pieņemami”). |
| **Smagums** | zems |
| **Ieteikums** | Append-only CAS, atsevišķs fails uz ierakstu, vai pieņemt risku analītikai. |
| **lēmums Claude/Nils** | Jau atzīts kā pieņemams žurnālam. |
| **Status** | atvērts. |

---

## Nākamie soļi (ārpus šī PR)

1. Prioritāte: CC-013 (obligāta Idempotency-Key), CC-014, CC-017, CC-012 (Stripe idempotence).
2. Zemāka prioritāte: CC-006–CC-008, CC-018, CC-020.
3. `CONCURRENCY_KNOWN_DEBT_COUNT` = 9 (`lib/concurrency-audit.test.ts`); salabotie CC bez `it.todo`.