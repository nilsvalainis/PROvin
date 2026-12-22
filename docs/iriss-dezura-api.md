# Dežūra: dati un poga pavadzīmju lapai

Prasa sadaļu `pavadzimes`. Uz CSDD no šejienes neviens pieprasījums neiet.

## `GET /api/admin/iriss/waybill-requests/duty`

```json
{ "ok": true, "problems": [{
  "key": "konts:IRISS", "code": "konts_noraidits", "requestId": "", "since": "2026-12-22T19:00:00.000Z", "severe": true,
  "text": { "title": "...", "what": "...", "waybill": "Pavadzīmes NAV izrakstītas: gaida 2 pieprasījumi.", "steps": ["..."], "dont": ["..."] },
  "ackBy": "", "ackAt": "", "secondNotified": false
}] }
```

- Saraksts jau ir filtrēts: admins redz visu, otrais cilvēks to, par ko viņam ziņots, pieprasītājs savu. Tukšs - nekas nav jādara.
- `text` rāda, kāds tas ir: `waybill` izcelt (vai pavadzīme ir), `steps` numurēti, `dont` zem «Nedarīt».
- «Atcelt» tagad der arī statusā «Kļūda» (`waybillRequestCancellable`) (`action: "cancel"`): soļos tas vienmēr ir pirms pavadzīmes ar roku, tāpēc pogai jābūt redzamai.
- Soļos ir poga «Pievienot ar roku izrakstītu» (#1886).
- `requestId` nav tukšs - problēma pieder šim pieprasījumam.
- `ackBy` nav tukšs - pogas vietā «Risina <vārds>».
- `konts_*` problēmas ir arī `waybill-papers` laukā `accounts` (`key` `csdd:<konts>:...`): rādīt vienu, dežūras ierakstu.

## `POST` tas pats ceļš: poga «Es risinu»

`{ "action": "ack", "key": "konts:IRISS" }` -> `{ ok, problems }`. 404 - problēma jau atrisināta (pārlādē sarakstu).
Pēc nospiešanas neviens cits vairs netiek modināts. Problēma pazūd pati, kad tā ir novērsta.

## Pieprasījumā

Dežūras notikumiem `by: "dezura"`. Modeļa jautājums ir tas pats `modelQuestion` ar `choose_model` (`docs/iriss-pavadzimes-izvele-api.md`).
Pieprasījumam, ko dežūra atdeva, `status: "error"` un `errorReason` ir gatavs teksts, kas jādara.
