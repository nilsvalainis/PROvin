# API atbilžu statusa nekonsekvences (tikai atskaite)

Datums: 2025-12-04. Saistīts ar PR #1568 un kluso `catch` logošanas darbu. **Uzvedība šajā dokumentā nav labota** - tikai inventārs vietām, kur kļūda vai kļūdas kods nonāk JSON ķermenī, bet HTTP statuss paliek veiksmīgs (200) vai nav skaidrs 4xx/5xx, pretēji tam, ko klients varētu gaidīt no `error` lauka vien.

## Kā lasīt tabulu

| Kolonna | Nozīme |
|---------|--------|
| Ceļš | `app/api/.../route.ts` un aptuvena rinda |
| Paraugs | Kas tiek atgriezts |
| Piezīme | Kāpēc tas ir “nekonsekvence” vai apzināts kompromiss |

## Galvenie gadījumi (~20)

| Ceļš | Paraugs | Piezīme |
|------|---------|---------|
| `app/api/partner/business-poga/route.ts` ~17 | `{ enabled: true, rows: [], error: "load_failed" }` bez `status` | HTTP 200, bet `error` kā saraksta ielādes kļūda; UI turpina rādīt iespējotu pogu |
| `app/api/admin/ai/fact-check/route.ts` ~104 | `{ ...merged, aiUsed: false, aiSkipped: "ai_disabled" }` | HTTP 200; AI izslēgts, bet pamata faktu pārbaude ir atbilde |
| `app/api/admin/ai/fact-check/route.ts` ~108 | `{ ...merged, aiUsed: false, aiSkipped: guard.error }` | HTTP 200; sesijas/demo aizsardzība kā `aiSkipped`, nevis 4xx |
| `app/api/admin/autodna/fona/route.ts` ~52 | `NextResponse.json(out, { status: out.error === "not_configured" ? 503 : 200 })` | Konfigurēts avots var atgriezt `out.error` ar HTTP 200 |
| `app/api/admin/carvertical/route.ts` ~47 | Tas pats kā AutoDNA fona | `not_configured` -> 503, citādi bieži 200 ar kļūdas lauku `out` |
| `app/api/admin/ecsdd/paid/auto-status/route.ts` ~39 | `{ job, dropbox: { ..., error: dropbox.error } }` | HTTP 200; Dropbox kļūda iekļauta objektā |
| `app/api/admin/ecsdd/paid/report/route.ts` ~28 | `status: out.status === "error" \|\| unreachable ? 502 : 200` | Daļa stāvokļu ar kļūdu saturā atgriež 200 |
| `app/api/admin/ecsdd/paid/sms-link/route.ts` ~23 | Kā `paid/report` | SMS saites stāvoklis ar `error`/`unreachable` |
| `app/api/ecsdd/paid-sms/route.ts` ~23 | Kā admin ECS DD paid | Publiskais SMS maršruts |
| `app/api/ctr/ingest/route.ts` ~40, ~46 | `res.status === "error" ? 503 : 200` | Dažos `res` variantos kļūda ir saturā, HTTP 200 |
| `app/api/admin/iriss-pasutijumi/[id]/google-contact/route.ts` ~43 | `{ ok: result.status !== "error", status: result.status, ... }` | HTTP 200 arī pie `ok: false` / sync kļūdas |
| `app/api/admin/iriss/waybill-requests/[id]/route.ts` ~152 | `{ ok: result.ok, error: result.ok ? "" : result.error, ... }` | HTTP 200 ar tukšu vai aizpildītu `error` |
| `app/api/admin/dealer-data/route.ts` ~99 | `{ ok: false, error: "plate_vin_not_found", ... }` | Pārbaudīt faktisko `status` mainīgo maršrutā (bieži 4xx, bet UI lasa `ok`) |
| `app/api/admin/checkcar-import/route.ts` ~111 | `{ ok: false, error: "hint_vin_mismatch", hint: ... }` | Biznesa kļūda ar papildu `hint`; statuss no `bad()` |
| `app/api/admin/order-draft/route.ts` ~300 | `{ error: err, durable: false }` ar 409 | Dažreiz konflikts ar `durable: false` bez vienota koda |
| `app/api/admin/sources/thecarapi/route.ts` ~72 | `{ error: "no_cache", summary, ... }` | Cache miss stāvoklis; statuss atkarīgs no zara |
| `app/api/admin/sources/thecarapi/route.ts` ~98 | `{ error: "upstream_error", ... }` | Upstream kļūda var būt ar 200 atkarībā no zara |
| `app/api/cron/dealer-data-sweep/route.ts` ~114 | `{ ok: true, ..., needsOperator: unfinished }` | Cron kopsavilkums 200; “nepabeigtie” nav HTTP kļūda |
| `app/api/admin/ad-spend/route.ts` ~32 | `{ rows, imported, errors: parsed.errors }` | HTTP 200 ar importa kļūdu masīvu |
| `app/api/admin/dealer-data/refund/route.ts` ~418, ~435 | `{ error: "partially_refunded" \| "already_refunded_external", ... }` | Atmaksas stāvokļi ar `error` kodu, bet dažkārt 200 līdzīga semantika |

## Papildu dinamiskie maršruti

Šajos maršrutos `error` ir atgriezts ar `{ status }` vai `{ status: guard.status }`, kur `status` ir mainīgais. Tas **nav** vienmēr 200, bet klientam jāzina, ka statuss nav literals:

- `app/api/blog-comments/route.ts` - `badRequest(message, status)` (noklusējums 400)
- `app/api/admin/iriss-piedavajumi/route.ts` - `fail(status, error, extra)` vienmēr nodod statusu
- Admin AI maršruti ar `guard.status` (`assertAiAllowedForSession`)
- Partner `me/email`, `me/password`, `register` - `status` no validācijas

## Stripe webhook

`app/api/webhooks/stripe/route.ts` apzināti **nav** mainīts šajā darbā (PR #1568 un klusie `catch`).

## Nākamie soļi (ārpus šī PR)

- Vienot pierakstu: vai `error` vienmēr nozīmē 4xx/5xx, vai izmantot `ok` + `code`
- Partner Business poga: apsvērt 503 vai `enabled: false` bez `error` HTTP 200
- Fact-check: `aiSkipped` var palikt, bet dokumentēt admin UI līgumu

Ziņai: Andris.