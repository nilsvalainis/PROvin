# Pieprasījumu izmēra un resursu patēriņa audits (API)

Datums: 2026-12-04 (atjaunināts tajā pašā PR). Apjoms: `app/api/**`, `lib/read-request-body-limited.ts`, `next.config.ts`, Vercel `maxDuration`.

## Kopsavilkums

| Prioritāte | Atvērtais parāds | Ieviests šajā PR |
| --- | ---: | --- |
| P1 | 1 (globālais 50 MB) | Visi citi audita maršruti ar `readJsonBodyLimited` / `readRawBodyLimited` |

Zināmais parāds: **`REQUEST_LIMITS_KNOWN_DEBT_COUNT = 1`** (`lib/request-limits-known-debt.ts`).

## Kopīgais helpers

`lib/read-request-body-limited.ts`:

| Konstante | Vērtība | Lietojums |
| --- | ---: | --- |
| `REQUEST_BODY_LIMIT_WEBHOOK_RAW_BYTES` | 1 MB | Stripe, Dropbox webhook |
| `REQUEST_BODY_LIMIT_PUBLIC_JSON_BYTES` | 256 KiB | `/api/checkout`, `/api/checkout/test-pricing` |
| `REQUEST_BODY_LIMIT_LISTING_PEEK_JSON_BYTES` | 64 KiB | `/api/listing-peek` |
| `REQUEST_BODY_LIMIT_BLOG_COMMENT_JSON_BYTES` | 32 KiB | `/api/blog-comments` |
| `REQUEST_BODY_LIMIT_PROVIN_SELECT_JSON_BYTES` | 64 KiB | `/api/provin-select-consultation` |
| `REQUEST_BODY_LIMIT_PARTNER_BULK_CHECK_JSON_BYTES` | 512 KiB | Partner bulk-check JSON |
| `BULK_CHECK_MAX_PASTE_TOKENS` | 500 | Tokeni pēc sadalīšanas |
| `BULK_CHECK_MAX_TEXT_CHARS` | 200 000 | `text` lauks JSON/multipart |
| `REQUEST_BODY_LIMIT_AI_ANALYZE_JSON_BYTES` | 128 KiB | Admin sludinājuma analīze (Groq 48k) |
| `REQUEST_BODY_LIMIT_ADMIN_ORDER_DRAFT_PATCH_BYTES` | 10 MB | Pasūtījuma workspace PATCH |
| `REQUEST_BODY_LIMIT_ADMIN_MANUAL_ORDER_JSON_BYTES` | 1 MB | Manuālie pasūtījumi |
| `REQUEST_BODY_LIMIT_CTR_INGEST_JSON_BYTES` | 5 MB | Viena CTR PDF base64 daļa |

Pārsniegums: **`413`** ar `{"error":"payload_too_large"}` (vienīgais jaunais atbildes variants salīdzinot ar agrāko auditēšanu).

## Globālais 50 MB (nemainīts, P1 parāds)

| Env / konfig | Vērtība | Kas to izmanto (ietekme) |
| --- | --- | --- |
| `middlewareClientMaxBodySize` | 50mb | Liela `multipart/form-data` uz API: admin foto/PDF (`formData`), partner bulk-check ar XLSX (faila limits atsevišķi 1 MB), `notify-report-ready`, `reports/parse-pdf`, `reports/ai-extract`, IRISS loģistikas dokumenti, u.c. |
| `serverActions.bodySizeLimit` | 50mb | Server Actions ar lielu ķermeni (ne API JSON helperu ceļš). |

Šaurāki ierobežojumi JSON maršrutiem nesašaurina šo griestu platformā, bet samazina parse pirms validācijas uz minētajiem maršrutiem.

## Publiskie un partneru maršruti

| Maršruts | Lasīšana | Agrīns limits | Risks | P |
| --- | --- | --- | --- | --- |
| `POST /api/checkout` | `readJsonBodyLimited` | 256 KiB | Lauk `notes` 500 pēc parse | - |
| `POST /api/checkout/test-pricing` | `readJsonBodyLimited` | 256 KiB | Kā checkout | - |
| `POST /api/listing-peek` | `readJsonBodyLimited` | 64 KiB | `clip()`, rate, `maxDuration` 300 | - |
| `POST /api/blog-comments` | `readJsonBodyLimited` | 32 KiB | Teksts ≤ 4000 | - |
| `POST /api/provin-select-consultation` | `readJsonBodyLimited` | 64 KiB | `clip()` | - |
| `POST /api/partner/orders/bulk-check` | JSON / multipart | 512 KiB JSON; 500 tokeni; text 200k | XLSX ≤ 1 MB | - |
| `POST /api/operator-order` | `req.json()` | - | Atslēga + rate | P2 |
| `POST /api/ai/analyze` | `readJsonBodyLimited` | 128 KiB | Groq slice 48k | - |
| `PATCH /api/admin/order-draft` | `readJsonBodyLimited` | 10 MB | Admin sesija | - |
| `POST /api/admin/manual-orders` | `readRawBodyLimited` | 1 MB | Tukšs body atļauts | - |
| `POST /api/ctr/ingest` | `readJsonBodyLimited` | 5 MB | Bearer token | - |

## Webhooki

| Maršruts | Lasīšana | Limits | P |
| --- | --- | --- | --- |
| `POST /api/webhooks/stripe` | `readRawBodyLimited` | 1 MB → 413; `raw` identisks `constructEvent` | - |
| `POST /api/webhooks/dropbox-pavadzimes` | `readRawBodyLimited` | 1 MB → 413 | - |
| `POST /api/csp-report` | `arrayBuffer` | 16 KiB | - |

## Atvērtais parāds (it.todo)

1. **P1** globālais 50 MB (augšupielādes tabula augšā).

## Testi

| Fails | Kas pārbaudīts |
| --- | --- |
| `lib/read-request-body-limited.test.ts` | Helper bytes / JSON |
| `lib/webhook-body-limit.test.ts` | Stripe mock `constructEvent`, Dropbox HMAC |
| `lib/request-limits-admin-json.test.ts` | ai/analyze, order-draft PATCH, manual-orders, ctr/ingest 413 |
| `lib/request-limits-audit.test.ts` | Reģistrs, checkout 413, bulk-check tokens, u.c. |

Pirms merge: `NODE_OPTIONS='--max-old-space-size=8192' npx tsc --noEmit`, `eslint` uz mainītajiem failiem, `npx vitest run lib/read-request-body-limited.test.ts lib/webhook-body-limit.test.ts lib/request-limits-admin-json.test.ts lib/request-limits-audit.test.ts`.

Ziņai: Andris.