# AI / LLM drošības audits (PROVIN)

Datums: 2025-12-04. Apjoms: admin ✨ maršruti (`app/api/admin/ai/*`, Copilot, `app/api/ai/analyze`, IRISS aprakstu tulkošana), vietas, kur ārējs teksts (izsoles, sludinājumi, klienta piezīmes, avotu RAW) nonāk LLM promptā.

**PR #1687 (2. kārta):** ieviesti P1/P2 labojumi (norobežošana, order guard, kļūdu atbildes). Atlikušie parādi — tikai politikas lēmumi (auto-rakstīšana, rate limit).

## Kopsavilkums

| Joma | Statuss |
|------|---------|
| Prompt injection / norobežošana | Copilot + order `listingPasteRaw` + IRISS tulkošana: `UNTRUSTED_DATA_RULE` un `<data>`; **atlikuši auto-apply / vendor PDF rakstīšana** |
| Izvades apstrāde / XSS | Copilot UI: plain text (`whitespace-pre-wrap`); klienta PDF nav šī audita mērķis |
| Datu noplūde promptos | Kontakti/e-pasti klienta piezīmēs aizklāti (`redactContactDataForAi`); vārds uz AI neiet |
| Izmaksu ļaunprātība | `listing-peek-comment` + `ai-polish-lv`: order/session guard; admin AI kļūdās bez `Error.message` klientam |

Zināmo parādu skaits: **`LLM_SECURITY_KNOWN_DEBT_COUNT` (= 2)**. Katram atbilst `it.todo` ar P1/P2 `lib/llm-security-audit.test.ts` (lēmums Claude/Nils).

## 1. Prompt injection

### Kas strādā (pēc labojumiem)

- `wrapUntrustedData` / `UNTRUSTED_DATA_RULE`: klienta piezīmes, Groq sludinājuma analīze, pārdevēja analīze, OneAuto tulkošana, FlashMax pārbaude, fact-check fix.
- **Copilot** (`ADMIN_COPILOT_SYSTEM`, `buildCopilotContextText`): sistēmā `UNTRUSTED_DATA_RULE`; tabulu kopsavilkums un audita konteksts `<data>` blokos.
- **`listingPasteRaw`** `buildAiOrderContextText`: iekopētais sludinājums `wrapUntrustedData("sludinajums", ...)`.
- **`translateOfferAprakstiTextLv`**: tulko tikai noteikums + izsoles apraksts `wrapUntrustedData`.
- `appendAiOperatorNotesSection`: operatora komandas atdalītas ar skaidriem virsrakstiem (uzticēts admin laukam).
- Copilot JSON atbilde: `aiGenerateJsonWithSchema` + `parseCopilotAiPayload` ar lauku garuma griestiem.
- Dzēšošās Copilot darbības: `needs_confirm`, kamēr nav `allowDestructive`.
- Gudrais režīms: rīki tikai **iedarbina** priekšlikumus; sistēmas teksts prasa operatora pogu.

### P1 parāds (atlikuši)

1. **Automātiska rakstīšana**: `applyMode=auto` (piem. Citi avoti PDF uploads) un servera vendor PDF aģents (`applyCopilotActions` ar `onlyAuto: false`) var mainīt tabulas bez operatora priekšskatījuma. Tas nav tieša „tool call” no modeļa, bet **LLM izvades sekas** var nonākt datos bez pogas. **Nemainīts šajā PR** — lēmums Claude/Nils.

### P2 parāds (atlikuši)

- Copilot **sarunes vēsture** tiek apgriezta, bet netiek `neutralizeUntrustedPromptText` (salīdzinot ar `<data>` saturu). Nav bloķēts šajā PR.

## 2. Izvades apstrāde

- Copilot čats: React teksts, nav `dangerouslySetInnerHTML`.
- ✨ komentāri: turpina caur `finalizeGeneratedComment` / klienta sanitizāciju (esošie testi).
- JSON: Copilot un liela daļa admin AI izmanto shēmas (`ai-json-schema`, `parseCopilotAiPayload`).

## 3. Datu noplūde

### Kas strādā

- `buildAiOrderContextText`: klienta vārds netiek iekļauts; e-pasti/tālruņi piezīmēs aizstāti ar `[e-pasts]` / `[tālrunis]` (`lib/ai-context-privacy-future.test.ts`).
- B2B tehniskās atzīmes `notes` laukā tiek izfiltrētas pirms klienta redzamā teksta.
- **Admin AI maršruti**: `adminAiRouteCatchResult` / `logAdminAiRouteError` — klientam vispārīgs `error` kods, detaļa tikai servera logā (`lib/admin-ai-route-safe-error.ts`).
- **`/api/ai/analyze`**: nav žurnāla par `GROQ_API_KEY` esamību.

Secrets / `process.env` **netiek** ielikti promptos (statiska pārbaude maršrutos).

## 4. Izmaksu ļaunprātība

### Autentifikācija

- Publiski maršruti **neizsauc** maksas LLM (pārbaude: admin/copilot, admin/ai, `app/api/ai/analyze` prasa sesiju).
- **`assertAiAllowedForSession`**: pasūtījuma ✨ maršruti; **`listing-peek-comment`**: `assertAiAllowedForListingPeekAi` (sessionId vai derīgs peekId).
- **`POST /api/admin/ai-polish-lv`**: `assertAiAllowedForSession`, ja UI nosūta `sessionId` no pasūtījuma/konsultācijas lapas.
- **IRISS** `apraksti-translate`: `requireIrissSectionApi("pasutijumi")`.

### Limiti

- Ievades garums: Groq analīze 48k zīmes; IRISS apraksti 6000; Copilot vēsture/truncate; PDF limiti `pdf-api-limits.ts`.
- `max_tokens`: līdz 32k daudzos Anthropic ceļos (`lib/admin-ai.ts`).
- **Copilot**: mēneša USD griesti `COPILOT_MONTHLY_USD_CAP` (`admin-copilot-budget.ts`).
- **Trūkst**: per-lietotāra / stundas limits pārējiem admin AI maršrutiem (P2, lēmums Claude/Nils).

## Pārskatītie ceļi (saīsināti)

| Ceļš | Auth | Order guard | Ārējs teksts promptā |
|------|------|-------------|----------------------|
| `app/api/admin/copilot` | admin | jā | ziņa, PDF, audits, tabulas (`<data>`) |
| `app/api/admin/ai/*` | admin | lielākoties jā | order context + operator notes |
| `app/api/admin/ai/listing-peek-comment` | admin | jā (session/peek) | listing URL, konteksts |
| `app/api/ai/analyze` | admin | nē | sludinājums (`<data>`) |
| `app/api/admin/iriss-pasutijumi/apraksti-translate` | IRISS staff | nē | izsoles apraksts (`<data>`) |
| `app/api/admin/ai-polish-lv` | admin | jā (sessionId) | operators |

## Testi

- `lib/llm-security-audit.test.ts` — pozitīvie kontroles punkti + `it.todo` atlikušajiem 2 parādiem.
- `lib/admin-copilot-ai.test.ts`, `lib/iriss-offer-apraksti-translate.test.ts`, `lib/admin-ai-route-safe-error.test.ts`, `lib/admin-ai-demo-guard-listing-peek.test.ts`.
- Esošie: `lib/ai-untrusted-data.test.ts`, `lib/ai-context-privacy-future.test.ts`, `app/api/admin/copilot/route.test.ts`.

Palaišana (bez maksas API):

```bash
NODE_OPTIONS='--max-old-space-size=8192' npx vitest run lib/llm-security-audit.test.ts lib/admin-copilot-ai.test.ts lib/iriss-offer-apraksti-translate.test.ts lib/admin-ai-route-safe-error.test.ts lib/admin-ai-demo-guard-listing-peek.test.ts
```

## Nākamie soļi (ārpus šī PR)

1. P1: Vienot auto-apply politiku (viss caur preview vai skaidrs allowlist) — **lēmums Claude/Nils**.
2. P2: Per-lietotāra / stundas rate limit — **lēmums Claude/Nils**.
3. P2 (opc.): Copilot sarunes vēstures `neutralizeUntrustedPromptText`.