# Pasūtījuma melnraksta API (`/api/admin/order-draft`)

Aģentiem un skriptiem, kas pasūtījumu labo caur API, nevis admina lapu.

## Drošs ceļš (vienmēr tā)

1. `GET ?sessionId=<id>&workspace=1` - paņem `workspace`, `workspaceRevision`, `orderEdits`.
2. Maini tikai vajadzīgos laukus tajā pašā `workspace`.
3. `PATCH` ar `{ sessionId, workspace, expectedWorkspaceRevision: <workspaceRevision> }`.
4. `409 stale_revision` = pa vidu saglabāja kāds cits: sāc no 1. soļa. Nekad neatkārto to pašu ķermeni ar jaunu numuru.

Bez `expectedWorkspaceRevision` ieraksts iet cauri bez konflikta pārbaudes - tikai vienkāršiem viena lauka labojumiem.

`orderEdits` (piem. `mileageComment`, `internalComment`) sūti tikai mainītos laukus + `orderEditsBase` ar vērtībām, no kurām sāki.

## Kā notīrīt lauku

| Ko sūta | Kopsavilkuma teksti (`iriss`, `apskatesPlāns`, `tehniskoRiskuAnalize`, `cenasAtbilstiba`) | Avotu bloku lauki (`sourceBlocks.<bloks>.<lauks>`) |
|---|---|---|
| lauks izlaists | paliek | paliek |
| `null` | notīra | notīra (teksta un saraksta laukus) |
| `""` bez revīzijas | notīra | paliek; atbildē `notCleared: ["csdd.comments"]` |
| `""` ar revīziju | paliek, ja nav `clearedFields` | paliek, ja nav `clearedFields` |

Piemērs - notīra tikai CSDD komentāru, pārējo neaiztiek:

```json
{ "sessionId": "<id>", "workspace": { "sourceBlocks": { "csdd": { "comments": null } } } }
```

- Pirms `null` notīrīšanas serveris saglabā iepriekšējo versiju («Atjaunot no rezerves»).
- Ja blokā maini vērtību, sūti visu bloku (no 1. soļa), nevis vienu lauku: daļējs bloks ar mazāk datiem zaudē pret saglabāto.
- `clearedFields: { "block:csdd": <laiks ms> }` joprojām strādā, bet aizstāj VISU bloka tekstu ar atsūtīto. To lieto admina lapa.
- Neatsūtīti `pdfVisibility`, `pdfBannerInclude`, `manualBanners` paliek, kā saglabāti.

## Ja pasūtījums tobrīd atvērts adminā

Atvērtā cilne nākamajā saglabāšanā saņem `409`, ielādē servera versiju un apvieno pa laukiem: API mainītie lauki paliek.
Ja to pašu lauku vienlaikus mainīja arī cilnē, paliek cilnes teksts, bet admins redz brīdinājumu ar lauka nosaukumu un API
versija ir atjaunojama izvēlnē «Atjaunot no rezerves».
