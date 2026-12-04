# Statusu pāreju audits (PROVIN / IRISS) - 1. solis

Datums: 2026-12-04. Tikai inventārs un riski; produkta koda izmaiņas - nākamie soļi.

Kritēriji: (1) nav centrālas atļauto pāreju tabulas; (2) neatgriezeniskas pārejas var tikt atceltas; (3) string literāļu kļūdas / neapstrādātas vērtības; (4) blakusefekti atkārtotai pārejai; (5) UI darbības ārpus statusa; (6) statusa maiņa bez audita; (7) cron/webhook pārraksta manuālu statusu.

Leģenda: **P1** - nauda / klients / juridiski; **P2** - datu integritāte / operatora kļūda; **P3** - UX / dokumentācija / neskaidrības.

---

## 1. PROVIN pasūtījums (Stripe sesija `cs_*`, admin saraksts)

Viena kolonna `status` JSON nav. Admin redz **saliktu** stāvokli no vairākiem avotiem.

| Dimensija | Vērtības / avots | Kur iestata | Kur lasa |
| --- | --- | --- | --- |
| Apmaksa | Stripe `payment_status`: `paid`, `unpaid`, `no_payment_required` | Stripe webhook / cache | `lib/admin-orders.ts`, `components/admin/AdminOrdersTable.tsx` |
| Atmaksa / strīds | `paymentAdjustment.fullyReversed` | Stripe webhook (`charge.refunded`, disputes) | `adminOrderFullyReversed`, termiņu filtri |
| Ielase (dīleris) | `DealerDataJob.status` | sk. 2. sadaļu | `lib/admin-orders-ingest-load.ts`, `lib/admin-mobile-ingest.ts` |
| Ielase (audits) | VIN SCAN `hint.status` | cron / admin ✨ | `adminIngestFromVinScan` |
| Gatavs klientam | `dealerDataJobReadyAt`, `auditComplete`, melnraksts | ielases ķēde | saraksta čipi, termiņš |
| Nosūtīts | `OrderClientMarks.dealerSends[]`, `auditSends[]` | `POST /api/admin/dealer-data/notify-email`, atskaites sūtīšana | `lib/order-client-marks.ts`, `dealerNotSentAlert` |
| Review | `reviewRequestedAt`, `reviewOptOutAt`, `reviewReceivedAt` | admin rinda, cron | `lib/review-queue.ts`, `AdminReviewRequestQueue` |

```mermaid
stateDiagram-v2
  direction LR
  state "Apmaksas stāvoklis" as pay {
    [*] --> unpaid
    unpaid --> paid: Stripe checkout
    paid --> reversed: atmaksa vai strīds
  }
  state "Ielase (dīleris)" as ing {
    [*] --> idle
    idle --> pending: webhook vai cron
    pending --> running
    running --> done
    running --> no_data
    running --> failed
    pending --> no_vin
  }
  state "Klientam" as cli {
    not_sent --> sent: notify / atskaite
  }
  paid --> pending: ja dealer produkts
  done --> not_sent
  no_data --> not_sent
  sent --> review: opcija
```

| ID | Smagums | Kritēriji | Atrādums |
| --- | --- | --- | --- |
| PROVIN-01 | P3 | 1 | Nav vienota `OrderWorkflowStatus` enum; operatora rokasgrāmatai jāsaliek no 5+ laukiem. |
| PROVIN-02 | P2 | 6 | `dealerSends` / `auditSends` ir append-only žurnāls; statusa atgriešana «nesūtīts» nav (tikai jauns ieraksts nepaliek). |
| PROVIN-03 | P2 | 2 | Pēc Stripe `fullyReversed` dīlera darbs (`DealerDataJob`) netiek automātiski «iesaldēts» - `force` ielase teorētiski var atkal mainīt `status`. |
| PROVIN-04 | P3 | 4 | Atkārtota sūtīšana: daļēja idempotence (`refund.emailSentAt`); pārbaudīt visus kanālus vienā testu matricā. |

**Biznesa pārejas (lēmums Claude/Nils):** vai pēc `fullyReversed` drīkst ko sūtīt klientam; vai «nosūtīts» ir neatgriezenisks marķieris.

---

## 2. Dīlera datu darbs (`DealerDataJob`)

| Lauks | Enum / normalizācija |
| --- | --- |
| `status` | `pending`, `running`, `done`, `no_data`, `failed`, `retry_wait`, `no_vin` (`lib/dealer-data-job-types.ts`) |
| `trigger` | `webhook`, `cron`, `manual` |
| `refund` | pēc atmaksas bloka atkārtota ielase ar `done`/`no_data` liegta tikai caur `decideDealerDataRun` (nav ar `refund` klauzulas) |

| Kur iestata | Faili / API |
| --- | --- |
| Sākums `pending` | `lib/dealer-data-job.ts` (`ensureDealerDataJob`), Stripe apmaksas plūsma |
| `running` / terminali | `runDealerDataPipeline`, `upsertDealerDataJob` |
| Atmaksa | `app/api/admin/dealer-data/refund/route.ts` (ieraksta `refund`, nesamazina `status` automātiski) |
| Cron | `app/api/cron/dealer-data-sweep/route.ts` (palaiž pipeline; stalled `running` -> `failed`) |
| UI | Admin «Atkārtot», manuālie lauki |

```mermaid
stateDiagram-v2
  [*] --> pending
  pending --> running: claim / run
  running --> done: veiksmīgi
  running --> no_data: OEM nav datu
  running --> failed: kļūda
  running --> retry_wait: upstream
  retry_wait --> running: cron
  pending --> no_vin: plate bez VIN
  no_data --> refund: manuāli
  note right of done: decideDealerDataRun bloķē\natkārtotu VIN (bez force)
```

| ID | Smagums | Kritēriji | Atrādums |
| --- | --- | --- | --- |
| DEALER-01 | P1 | 1, 7 | `mergeDealerDataJobPatch` pieņem jebkuru `patch.status` bez pāreju tabulas (`lib/dealer-data-job-merge.ts`). |
| DEALER-02 | P1 | 2, 7 | Pēc `refund` patch var iestatīt `status: done` (tests: `dealer-data-job-merge.test.ts`); `decideDealerDataRun` to neaizsargā no tieša `upsert`. |
| DEALER-03 | P2 | 3 | Nezināms statuss -> `pending` (`normalizeDealerDataJob` / `asStatus`); klusā degradācija. |
| DEALER-04 | P2 | 6 | Nav strukturētas statusa vēstures (tikai `alert`, `refund`, `attempts`). |
| DEALER-05 | P2 | 4, 7 | Cron sweep: stale `running` -> `failed`; operators manuāli «running» var tikt pārspēts. |
| DEALER-06 | P2 | 4 | Atkārtots `notify-email`: daļēji aizsargāts (`409`, `emailSentAt`); pārbaudīt ar «jau nosūtīts» + force. |

**Biznesa pārejas (lēmums Claude/Nils):** vai `refund` bloķē visus statusus izņemot «arhīvs»; vai `failed` -> `done` drīkst tikai ar `manual` + pierakstu.

---

## 3. B2B partnera arhīvs / maciņš

| Entītija | Statusi | Avots |
| --- | --- | --- |
| Arhīva rinda | `received`, `processing`, `ready`, `credit_restored`, `wallet_refunded` | `lib/b2b-partner-orders.ts`, `resolvePartnerArchiveStatus` |
| Maciņa darbs | `queued`, `ready`, `no_data`, `credit_restored` | `lib/b2b-partner-credits.ts` |

| Kur iestata | |
| --- | --- |
| Pirkums | `lib/b2b-wallet-bulk-purchase.ts` (`processing` / `received`) |
| Ielase | `dealerJobIndicatesProcessing` + melnraksts |
| Atmaksa | `lib/b2b-wallet-refund.ts`, refund API |

```mermaid
stateDiagram-v2
  received --> processing: ielase sākta
  processing --> ready: atskaite gatava
  processing --> credit_restored: no_data kredīts
  processing --> wallet_refunded: maciņa atmaksa
```

| ID | Smagums | Kritēriji | Atrādums |
| --- | --- | --- | --- |
| B2B-01 | P2 | 1, 3 | `dealerJobIndicatesProcessing` uzskata arī `done` un `failed` par «processing» (`lib/b2b-partner-archive-rows.ts`) - arhīvs var vilkties. |
| B2B-02 | P2 | 2 | `wallet_refunded` / `credit_restored` nav centralizēti aizliegti otrreizējai maiņai serverī (tikai atvasināts UI). |
| B2B-03 | P3 | 6 | Arhīva statuss ir atvasinājums, ne glabāts FSM - grūti pierakstīt auditu. |

---

## 4. IRISS pasūtījums

| Lauks | Vērtības |
| --- | --- |
| `listStatus` | `active`, `searching`, `offered`, `reserved`, `completed`, `inactive` |
| Aprēķinātais posms | `searching`, `offered`, `reserved`, `transit`, `sold`, `inactive` (`lib/iriss-order-stage.ts`) |
| `dealWorkflowStatus` | `meklejam`, `piedavats`, `avanss_sanemts`, `nopirkts`, `transporta`, `nodots`, `atcelts`, `jauns` |

| Kur iestata | |
| --- | --- |
| UI posma izvēle | `applyIrissOrderStage` (raksta `listStatus` + `dealWorkflowStatus` + `statusHistory`) |
| Tiešs PATCH | `app/api/admin/iriss-pasutijumi/[id]/route.ts` -> `writeIrissPasutijums` (normalizācija, **bez** pāreju tabulas) |
| PD / Autoparks | `iriss-order-stage` lasa signālus; `applyIrissOrderStage` automātiski nepalaižas |
| Pārdots sinh | `lib/iriss-autoparks-sold-orders.ts` (no Autoparka statusa) |

```mermaid
stateDiagram-v2
  searching --> offered
  offered --> reserved
  reserved --> transit
  transit --> sold
  searching --> inactive
  offered --> inactive
  reserved --> inactive
  note right of searching: listStatus aktīvajos:\nactive, searching, offered
```

| ID | Smagums | Kritēriji | Atrādums |
| --- | --- | --- | --- |
| IRISS-ORD-01 | P1 | 1, 5 | PATCH var iestatīt jebkuru `listStatus`, kas normalizējas, bez `applyIrissOrderStage` vēstures. |
| IRISS-ORD-02 | P2 | 1, 5 | Posms (`irissOrderStage`) un `listStatus` var diverģēt (piem. `completed` bez `nodots`). |
| IRISS-ORD-03 | P3 | 3 | Neparasts `listStatus` -> `active` (`parseIrissPasutijumsListStatus`). |
| IRISS-ORD-04 | P3 | 3 | `searching` / `offered` kanoniski «Aktīvs» sarakstā, bet atšķirīgi UI (`canonicalIrissPasutijumsListStatus`). |
| IRISS-ORD-05 | P2 | 6 | `statusHistory` tikai, ja lieto posma API; tiešs PATCH var to apiet. |

---

## 5. IRISS piedāvājums (PD)

| `status` | `requested`, `draft`, `sent`, `approved`, `declined`, `expired`, `cancelled` |
| Darbības | `irissPdAvailableActions`, `applyIrissPdAction` (`lib/iriss-piedavajumi.ts`) |

| Kur iestata | API / store |
| --- | --- |
| Darbības | `applyIrissPdAction` (send, revert, approve, ...) |
| Termiņš | `irissPdRowEffectiveStatus` -> `expired` (lasīšanas laikā) |
| Atcelšana | `applyIrissPdCancel` -> `cancelled` |

```mermaid
stateDiagram-v2
  requested --> draft
  draft --> sent: send
  sent --> draft: revert
  sent --> approved: approve
  sent --> declined: decline
  declined --> sent: reopen
  approved --> cancelled: cancel
  sent --> expired: termiņš
```

| ID | Smagums | Kritēriji | Atrādums |
| --- | --- | --- | --- |
| PD-01 | P2 | 1 | Store PATCH ārpus `applyIrissPdAction` var teorētiski uzlikt jebkuru `status` (normalizācija uz `draft`). |
| PD-02 | P2 | 2 | `revert` un `reopen` atceļ «nosūtīts» / «noraidīts» (apzināti, bet neatgriezeniski biznesa nozīmē). |
| PD-03 | P3 | 5 | `expired` nav pogas, bet UI jāatspoguļo `irissPdRowEffectiveStatus` (atšķirība no glabātā `status`). |

---

## 6. Autoparks auto

| `status` | `in_transit`, `prep_waiting`, `in_service`, `for_sale`, `reserved`, `sold` |
| Arhīvs | `archivedAt`, `archiveReason` (piesaistīts `sold`) |

| Kur iestata | |
| --- | --- |
| Kabinets / v2 API | `changeAutoparksStatusV2` (`expect: null` - **bez** iepriekšējā statusa) |
| Rezervācija no PD | `reserveAutoparksCarV2` (tikai `autoparksStatusReservable`) |
| Atjaunošana | `restoreAutoparksCarV2` (`sold` -> `for_sale`) |

```mermaid
stateDiagram-v2
  in_transit --> prep_waiting
  prep_waiting --> in_service
  in_service --> for_sale
  for_sale --> reserved
  reserved --> for_sale: atbrīvot
  for_sale --> sold
  sold --> for_sale: restore no arhīva
```

| ID | Smagums | Kritēriji | Atrādums |
| --- | --- | --- | --- |
| AP-01 | P1 | 1, 5 | `setV1StatusIf(..., expect: null)` - jebkura pāreja no UI (`changeAutoparksStatusV2`). |
| AP-02 | P1 | 2 | `restoreAutoparksCarV2` atceļ `sold` + arhīvu. |
| AP-03 | P2 | 6 | v1 `events` + v2 `history` - labs audits, bet ne visi ceļi to izmanto vienādi. |
| AP-04 | P2 | 4, 7 | `syncSoldOrders` pēc statusa maiņas - atkārtota `sold` pāreja var dubultot pasūtījumu sinhronizāciju (kļūda neaptur statusu). |

---

## 7. CSDD pavadzīme (ieraksts + dzīves cikls)

| Slānis | Lauki |
| --- | --- |
| Ieraksts | `IrissPavadzimeRecord` (nav `status`; ir `archived?`) |
| Dzīves cikls (aprēķins) | `active`, `expired`, `interrupted`, `unknown` (`computeWaybillLifecycles`) |
| Pieprasījums Aivaram | `queued`, `in_progress`, `issued`, `error`, `cancelled` (`lib/iriss-waybill-requests.ts`) |

| Kur iestata | |
| --- | --- |
| Dropbox / upload | indekss, `parsedAt` |
| Lifecycle | tikai lasīšana (`lib/iriss-pavadzimes-lifecycle.ts`, CSDD plates doc) |
| Worker | waybill request store, cron, Aivars API |

```mermaid
stateDiagram-v2
  state "Lifecycle (read)" as lc {
    active --> expired: termiņš
    active --> interrupted: jaunāka nr / CSDD withdraw
  }
  state "Request" as req {
    queued --> in_progress
    in_progress --> issued
    in_progress --> error
    queued --> cancelled
  }
```

| ID | Smagums | Kritēriji | Atrādums |
| --- | --- | --- | --- |
| WB-01 | P2 | 3 | `parseWaybillRequest` stage `partraukt` -> tukšs string (legacy). |
| WB-02 | P2 | 2, 5 | Stop pieprasījums beigās `issued` (kā izdošana) - UI jāatšķir «Pārtraukta» (`docs/iriss-audits/atradumi.md`). |
| WB-03 | P3 | 6 | Lifecycle netiek glabāts; grūti pierādīt, kas mainīja «interrupted». |

---

## 8. Loģistika (pasūtījums + kravas)

**Pasūtījums** (`LogisticsOrder.status`): pipeline + `picked_up`, `delivered`, `archived` (`lib/iriss-logistics-types.ts`).

**Krava**: nav FSM - `CargoPlan` ar `bucket` (`next`, `after`, `none`, custom id) un auto pārvietošana (`lib/iriss-logistics-cargo-plan.ts`).

| Kur iestata | |
| --- | --- |
| PATCH order | `upsertLogisticsOrder`, `setLogisticsOrderArchiveState` (`app/api/admin/iriss-logistics/orders/[id]/route.ts`) |
| Kabinets pickup stage | `upsertCabinetPickup` (saistīts ar `logisticsStepOf` / `logisticsStepWrite`) |
| Krava | `PUT /api/admin/iriss-logistics/cargo-plan/route.ts` |

```mermaid
stateDiagram-v2
  awaiting_payment --> documents_issuing
  documents_issuing --> organize_pickup
  organize_pickup --> ready_for_pickup
  ready_for_pickup --> pickup_confirmed
  pickup_confirmed --> in_transit_to_warehouse
  in_transit_to_warehouse --> picked_up: archive action
  picked_up --> delivered
  delivered --> archived
  archived --> ready_for_pickup: wake
```

| ID | Smagums | Kritēriji | Atrādums |
| --- | --- | --- | --- |
| LOG-01 | P1 | 1, 5 | `upsertLogisticsOrder` PATCH: jebkurš statuss, ko atpazīst `parseLogisticsOrderStatus` (ar LV aliasiem). |
| LOG-02 | P2 | 2 | `wakeLogisticsOrder` atjauno no `delivered` / `picked_up` / `archived`. |
| LOG-03 | P2 | 6 | Dažiem PATCH nav obligāts audita ieraksts (tikai `updatedAt`). |
| LOG-04 | P3 | 1 | Kravas `bucket` nav statuss - inventārs atsevišķi; exit no kravas nemaina pasūtījuma `status` automātiski. |

---

## 9. Kopsavilkums: prioritātes

| Prioritāte | Skaits | Fokuss |
| --- | ---: | --- |
| P1 | 7 | Dealer job patch, Autoparks brīvās pārejas, IRISS PATCH, Loģistikas PATCH |
| P2 | 14 | Atgriezeniskums, audits, cron, B2B atvasinājumi, PD/store |
| P3 | 6 | Salikts PROVIN statuss, normalizācijas, dokumentācija |

## 10. 2. solis (ieviesots 2026-12-04, bez produkta bloķēšanas)

| Modulis | Saturs |
| --- | --- |
| `lib/status-transitions.ts` | Entītiju statusu saraksti, dokumentētās pārejas (dealer - pipeline; pārējās - faktiskais PATCH grafs), `checkTransition(entity, from, to)` -> `{ ok, reason }`. |
| `lib/status-transitions-server.ts` | `rejectUnknownStatusInput`, `warnUndocumentedStatusTransition` (staff audit `status_transition_warn`), `recordStaffStatusChange` (`status_changed`), klusās normalizācijas `console.warn`. |
| Integrācija | `upsertDealerDataJob`, `changeAutoparksStatusV2`, `PATCH /api/admin/iriss-pasutijumi/[id]`, `PATCH /api/admin/iriss-logistics/orders/[id]`. |

**Noteikumi:** nezināma enum vērtība API ievadē (kur nav klusās normalizācijas) -> **400** ar LV `message`. Nedokumentēta pāreja -> **turpina**, staff brīdinājums. Stingra bloķēšana paliek `it.todo("lēmums Claude/Nils: …")`. PDF kods nemainīts.

Testaža: `lib/status-transitions.test.ts`, `lib/status-transitions-server.test.ts`, `lib/status-transitions-audit.test.ts` (parāds `STATUS_TRANSITIONS_KNOWN_DEBT_COUNT`, `it.todo` atlikušajiem ID).