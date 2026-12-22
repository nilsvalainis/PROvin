# Pavadzīmju forma: modelis, adrese, CSDD nodaļa (API UI daļai)

Visi ceļi prasa sadaļu `pavadzimes`. Uz CSDD no šiem ceļiem neviens pieprasījums neiet: dati ir no saglabātā kataloga.

## `GET /api/admin/iriss/waybill-catalog`

| Parametri | Atbilde |
| --- | --- |
| nav | `ready` (false - katalogs vēl nav nolasīts), `makes[{id,name,read}]` (tikai nolasītās, biežākās pirmās), `offices[{id,name}]`, `representatives[{id,name}]` (B193-7 un B762-7), `defaults{routeFrom, csddOfficeId:"24", validHours:48}` |
| `model=<teksts>&vin=` | `status`: `sure` (ar `choice`), `choose` (2-3 `candidates`), `none` (modeļa nav; `make` zināma), `unknown` (marka vai tās modeļi katalogā nav - sūtīt tāpat, pārbauda worker) |
| `makes=<teksts>` | `makes[]` no visa CSDD saraksta, nolasītās pirmās, līdz 60 |
| `makeId=<id>&q=` | `read`, `models[{id,name}]` |
| `address=<teksts>` | `addresses[{kavId,text,sel,hasChildren,typeStreet,street?,houseNo?}]`, līdz 30; izvēlēties drīkst tikai `sel: true`. `typeStreet: true` - ielas nav nolasītas: ielu raksta ar roku (`street`, `houseNo` - jau uzrakstītais) |
| `parentId=<kavId>` (tukšs - novadi un valstspilsētas) | tas pats, vienu līmeni |

## `POST /api/admin/iriss/waybill-requests` (jaunie, neobligātie lauki)

```json
{ "csddModel": { "makeId": "2", "modelId": "21" }, "address": { "kavId": "601", "houseName": "", "houseNo": "275" }, "csddOfficeId": "24", "csddRepresentativeId": "..." }
```

- Bez šiem laukiem viss ir kā līdz šim: Rīgas iela 75, Tukums, CSDD Tukums. Derīgums `validHours` 1-48 (noklusējums 48).
- `csddOfficeId: ""` - bez CSDD nodaļas. Ja ir `address`, tas ir obligāts (arī tukšs), citādi 400.
- Kur `typeStreet: true`, `address` ir arī `street` («Ostas iela»); pilsētā obligāta, pagastā ne. Worker to atrod CSDD kokā.
- **422 `needsModel: true`**: `{ error, make, candidates[] }`. Nekas nav izveidots un nekas nav pārtraukts. Pēc izvēles sūta to pašu
  ķermeni ar `csddModel`. Tukšs `candidates` - rādīt markas (`make`) modeļu sarakstu; `make: null` - vispirms marku.
- 409 `busy` ar `confirmBusy` + `confirmWaybillNo` nav mainīts un nāk pēc modeļa jautājuma.
- `csddRepresentativeId`: pārstāvis no saraksta, arī akta pavadzīmei; bez tā - numura firmas noklusējums. B192-7 - 400.
- `tradeAct: true`: modeli, adresi un nodaļu neņem vērā.

## Jautājums pēc iesniegšanas

Ja modeli katalogā nevarēja pārbaudīt, to pārbauda worker CSDD formā, arī pirms vecās «Pārtraukt». Tad pieprasījums ir `status: "error"` ar
`modelQuestion: { make, candidates[] }`. Izvēle: `POST /api/admin/iriss/waybill-requests/:id`
`{ "action": "choose_model", "csddModel": { "makeId", "modelId" } }` -> tas pats pieprasījums rindā, apstiprinātā aizstāšana paliek.
400 - tāda modeļa nav, 409 - pieprasījums vairs nejautā.

Tāpat ielai, kas CSDD kokā nav viennozīmīga: `addressQuestion: { candidates[{id,name}] }` -> `{ "action": "choose_address", "kavId": "<id>" }`
(tikai no kandidātiem; tukšs saraksts - ielas nav, jāizraksta no jauna ar pareizu nosaukumu).

Pieprasījumā (`requests[]`) ir arī `csddModel`, `address`, `office`; `routeFrom` / `routeTo` ir gatavs teksts (`routeTo` drīkst būt tukšs).

## CSDD pārbaude un konts

`GET /api/admin/iriss/waybill-requests` ir arī `csddAccount { stopped, reason, at }` (ĪRISS konts) un `csddLastCheckedAt` (vecākais
veiksmīgais B193-7 un B762-7 nolasījums; B192-7 automātika nelasa).

`POST /api/admin/iriss/waybill-csdd`

| Ķermenis | Atbilde |
| --- | --- |
| `{ action: "check" }` | 202 `{ job }`; 409 - konts apturēts vai CSDD darbs jau notiek; 429 `retryAfterSec` - 2 min atpūta; 503 - serviss nestrādā. Otrs klikšķis dod to pašu darbu |
| `{ action: "try_login" }` | tikai administrators (403 citiem); 202 `{ job }`; 409 - konts nav apturēts; 403 - kontam izslēgts (DZA) |

202 nozīmē tikai «nodots serverim». Rezultāts: `GET /api/admin/iriss/waybill-csdd` -> `{ job: { id, kind, status, error, ... } | null,
lastCheckedAt, csddAccount }`, aptaujā ik 2-3 s, līdz `status` ir `done` vai `failed` (tad `error` ir teksts cilvēkam).

## Ar roku izrakstīta bez PDF

`POST /api/admin/iriss/waybill-manual { plate, number, brandModel, validUntil }` (ISO) -> 201 `{ waybill }`. 400 - numurs (P + 5-6 cipari),
zīme, auto vai termiņš (līdz 48 h) neder; 409 `duplicate` - šai firmai tāds numurs jau ir. Sarakstā rindai ir `manual: true` (PDF nav).
Nākamais CSDD nolasījums ņem virsroku; kad pienāk PDF, tas papildina to pašu ierakstu.
