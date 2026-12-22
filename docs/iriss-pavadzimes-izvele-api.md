# Pavadzīmju forma: modelis, adrese, CSDD nodaļa (API UI daļai)

Visi ceļi prasa sadaļu `pavadzimes`. Uz CSDD no šiem ceļiem neviens pieprasījums neiet: dati ir no saglabātā kataloga.

## `GET /api/admin/iriss/waybill-catalog`

| Parametri | Atbilde |
| --- | --- |
| nav | `ready` (false - katalogs vēl nav nolasīts), `makes[{id,name,read}]`, `offices[{id,name}]`, `representatives[{id,name}]` (B193-7 un B762-7), `defaults{routeFrom, csddOfficeId:"24", validHours:48}` |
| `model=<teksts>&vin=` | `status`: `sure` (ar `choice`), `choose` (2-3 `candidates`), `none` (`make` vai null), `unknown` (katalogā nav - sūtīt tāpat) |
| `makeId=<id>&q=` | `read`, `models[{id,name}]` |
| `address=<teksts>` | `addresses[{kavId,text,sel,hasChildren}]`, līdz 30; izvēlēties drīkst tikai `sel: true` |
| `parentId=<kavId>` (tukšs - novadi un valstspilsētas) | tas pats, vienu līmeni |

## `POST /api/admin/iriss/waybill-requests` (jaunie, neobligātie lauki)

```json
{ "csddModel": { "makeId": "2", "modelId": "21" }, "address": { "kavId": "601", "houseName": "", "houseNo": "275" }, "csddOfficeId": "24", "csddRepresentativeId": "..." }
```

- Bez šiem laukiem viss ir kā līdz šim: Rīgas iela 75, Tukums, CSDD Tukums. Derīgums `validHours` 1-48 (noklusējums 48).
- `csddOfficeId: ""` - bez CSDD nodaļas. Ja ir `address`, tas ir obligāts (arī tukšs), citādi 400.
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

Pieprasījumā (`requests[]`) ir arī `csddModel`, `address`, `office`; `routeFrom` / `routeTo` ir gatavs teksts (`routeTo` drīkst būt tukšs).
