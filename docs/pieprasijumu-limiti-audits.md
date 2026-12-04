# Pieprasījumu izmēra un resursu patēriņa audits (API)

Datums: 2026-12-04. Apjoms: `app/api/**` App Router maršruti, `next.config.ts`, Vercel `maxDuration` (`vercel.json`). Produkcijas kods šajā auditā netika labots; tikai testi (`lib/request-limits-audit.test.ts`) un parādu reģistrs (`lib/request-limits-known-debt.ts`).

## Kopsavilkums

| Prioritāte | Atklājumi | Pietiekami aizsargāti (piemēri) |
| --- | ---: | --- |
| P1 | 3 | CSP report 16 KiB, relay callback `MAX_BODY_CHARS`, daļa IRISS respond |
| P2 | 6 | Partner bulk `BULK_VIN_MAX`, bulk-check faila 1 MB, lauku `slice` pēc JSON, lapošanas `limit` griesti |

Zināmais parāds: **`REQUEST_LIMITS_KNOWN_DEBT_COUNT = 9`** (skat. `lib/request-limits-known-debt.ts`). Katram ierakstam atbilst `it.todo` testā; CI krīt, ja skaits mainās bez reģistra atjaunināšanas.

## Globālā konfigurācija

| Vieta | Vērtība | Risks | P |
| --- | --- | --- | --- |
| `next.config.ts` → `experimental.serverActions.bodySizeLimit` | 50mb | Liels multipart / Server Actions ķermenis | P1 |
| `next.config.ts` → `experimental.middlewareClientMaxBodySize` | 50mb | Tas pats App Router API JSON un form-data | P1 |
| App Router `route.ts` | Nav `export const bodySizeLimit` | Per-maršruta šaurāks limits nav | - |
| `vercel.json` | `maxDuration` 10-300 s atkarībā no maršruta | Ilgs CPU/tīkls pēc liela body parsēšanas | P2 (konteksts) |

## Publiskie un partneru maršruti

| Maršruts | Lasīšana | Ierobežojumi pēc parsēšanas | Rate limit | Risks | P |
| --- | --- | --- | --- | --- | --- |
| `POST /api/checkout` | `req.json()` | `notes` 500, vārds 120, VIN validācija | IP 40/10 min | Nav agrīnas body/Content-Length pārbaudes; 50mb platforma | P2 |
| `POST /api/checkout/test-pricing` | `req.json()` | Plānu whitelist, VIN, avota lapa | Jā | Kā checkout | P2 |
| `POST /api/checkout/mini-csdd` | `req.json()` | Tikai `vin` | - | Mazs lauks, bet JSON bez pre-limit | P2 |
| `POST /api/listing-peek` | `req.json()` | `clip()` uz laukiem; `maxDuration` 300; fona auto | IP burst/diena | Liels JSON parsējas pilnībā; fona darbi (izmaksa) | P2 |
| `POST /api/blog-comments` | `request.json()` | Teksts ≤ 4000, vārds ≤ 80 | IP 8/15 min | Nav pre-limit | P2 |
| `POST /api/provin-select-consultation` | `req.json()` | `clip()` līdz 8k ziņa | IP 8/15 min | Nav pre-limit | P2 |
| `POST /api/operator-order` | `req.json()` | Piezīmes 500, atslēga | IP 20/10 min | Slēpts atslēgā; JSON bez pre-limit | P2 |
| `POST /api/partner/orders` | `req.json()` | Vienas rindas validācija | Sesija | Standarta JSON | P2 |
| `POST /api/partner/orders/bulk` | `req.json()` | `items` 1..`BULK_VIN_MAX` (20) | Sesija | Masīvs ierobežots | - |
| `POST /api/partner/orders/bulk-check` | `json` / `formData` | XLSX ≤ 1 MB; klasifikācija `BULK_VIN_MAX` | Sesija | JSON `text`/`tokens` un `parseOnly` bez griesta | P2 |
| `POST /api/partner/wallet/bulk` | `req.json()` | Debeta sagatavošana ar VIN griestiem | Sesija | Līdzīgi bulk | - |
| `POST /api/vin-dekoders/event` | `req.json()` | Notikuma lauki | - | Mazs事件 | P2 |
| `POST /api/ai/analyze` | `req.json()` | Groq `MAX_INPUT_CHARS` 48k iekš bibliotēkas | Admin sesija | Pilns JSON un string atmiņā | P2 |

## Webhooki un signēti callback

| Maršruts | Lasīšana | Ierobežojumi | Risks | P |
| --- | --- | --- | --- | --- |
| `POST /api/webhooks/stripe` | `req.text()` | Stripe paraksts | Nav body max pirms `constructEvent` | P1 |
| `POST /api/webhooks/dropbox-pavadzimes` | `req.text()` | HMAC | Nav body max | P1 |
| `POST /api/csp-report` | `arrayBuffer()` | 16 KiB (+ Content-Length) | Labi | - |
| `POST /api/*/relay-callback` | `req.text()` | 64k-4.4M atkarībā no avota | Daļēji | P2 (atsevišķi) |
| `POST /api/ctr/ingest` | `req.json()` | Token; chunk loģika `CTR_INGEST_MAX_CHUNKS` | Pilns JSON pirms validācijas | P2 |

## Admin (izlase ar lielu ietekmi)

| Maršruts | Lasīšana | Piezīmes | Risks | P |
| --- | --- | --- | --- | --- |
| `PATCH /api/admin/order-draft` | `req.json()` | Workspace, masīvi, `maxDuration` 300 | Nav dokumentēta body max | P2 |
| `GET /api/admin/order-draft?limit=` | query | `limit` 1..100 | Labi | - |
| `POST /api/admin/manual-orders` | `req.text()` + parse | Dažādi produkti | Nav text max | P2 |
| `POST /api/admin/vin-sources/fetch` | `req.json()` | Viens VIN avots, `maxDuration` 300 | Ārējie fetch izmaksas | P2 |
| `POST /api/admin/bg-jobs` | `req.json()` | Fona PDF | Admin auth | P2 |
| Photo / PDF `formData` maršruti | `formData` + `arrayBuffer` | Dažiem `CC_VIN_PHOTO_MAX_BYTES` u.c. | Atkarīgs no maršruta | P2 |
| `Promise.all` pār lietotāja ID masīvu | - | Piem. foto dzēšana ar `ids` no JSON | Nav universāla ID skaita griesta | P2 |

## Lapošana (`?limit=`)

| Maršruts / modulis | Noklusējums | Maks. | Tests |
| --- | ---: | ---: | --- |
| `GET /api/admin/order-draft` revīzijas | 20 | 100 | `request-limits-audit.test.ts` |
| B2B demo pasūtījumi (`parseB2bDemoOrderListQuery`) | 30 | 50 | Jau `b2b-demo-order-list.test.ts` |
| Citur | Dažādi | Nav vienota audita | Manuāli pēc vajadzības |

## Masīvi un cikli (pēc parsēšanas)

| Vieta | Griests | Uzvedība |
| --- | ---: | --- |
| `BULK_VIN_MAX` partner bulk | 20 | Noraida `items` |
| `classifyBulkVinTokens` | 20 | Apgriež `truncated` |
| `bulk-check` `parseOnly` | Nav | Atgriež visus tokenus (tests fiksē) |
| `CTR_INGEST_MAX_CHUNKS` | 10 | Validācija loģikā |
| VIN SCAN / fetch per request | 1 VIN | Nav `Promise.all` pār lielu VIN masīvu publikā |

## Vitest

- `lib/request-limits-audit.test.ts` - reģistrs, konfigurācija, lapošana, CSP, checkout piezīmes, bulk-check, ai/analyze, ligzdots JSON.
- `lib/request-limits-known-debt.ts` - `REQUEST_LIMITS_KNOWN_DEBTS`, `REQUEST_LIMITS_KNOWN_DEBT_COUNT`.

Pirms merge: `NODE_OPTIONS='--max-old-space-size=8192' npx tsc --noEmit`, `eslint` uz mainītajiem failiem, `npx vitest run lib/request-limits-audit.test.ts`.

## Ieteicamie labojumi (ārpus šī PR)

1. P1: Stripe/Dropbox webhook - `Content-Length` + ierobežots `text()` lasījums pirms paraksta (paraugs: `csp-report`).
2. P1: Pārvērtēt globālo 50mb uz šaurāku API noklusējumu; lieliem uploadiem atstāt konkrētus maršrutus.
3. P2: Publiskajiem JSON - agrīna 64-256 KiB robeža helperī (`readJsonBodyLimited`).
4. P2: `bulk-check` - vienots token/`text` max un `parseOnly` cap.
5. P2: `PATCH order-draft` - dokumentēts max un servera validācija workspace masīviem.

Ziņai: Andris.