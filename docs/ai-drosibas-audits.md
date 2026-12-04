# AI / LLM drošības audits (PROVIN)

Datums: 2025-12-04. Apjoms: admin ✨ maršruti (`app/api/admin/ai/*`, Copilot, `app/api/ai/analyze`, IRISS aprakstu tulkošana), vietas, kur ārējs teksts (izsoles, sludinājumi, klienta piezīmes, avotu RAW) nonāk LLM promptā.

Šajā solī **labojumi nav ieviesti** — tikai uzskaite, testi ar `it.todo` un konstante `LLM_SECURITY_KNOWN_DEBT_COUNT` (`lib/llm-security-known-debt.ts`).

## Kopsavilkums

| Joma | Statuss |
|------|---------|
| Prompt injection / norobežošana | Daļēji: `lib/ai-untrusted-data.ts` ✨ laukos; **Copilot un daļa order konteksta bez `<data>`** |
| Izvades apstrāde / XSS | Copilot UI: plain text (`whitespace-pre-wrap`); klienta PDF nav šī audita mērķis |
| Datu noplūde promptos | Kontakti/e-pasti klienta piezīmēs aizklāti (`redactContactDataForAi`); vārds uz AI neiet |
| Izmaksu ļaunprātība | Gandrīz visi maršruti: `getAdminSession`; daudziem arī `assertAiAllowedForSession`; izņēmumi zemāk |

Zināmo parādu skaits: **`LLM_SECURITY_KNOWN_DEBT_COUNT` (= 9)**. Katram atbilst `it.todo` ar P1/P2 `lib/llm-security-audit.test.ts`.

## 1. Prompt injection

### Kas jau strādā

- `wrapUntrustedData` / `neutralizeUntrustedPromptText` / `UNTRUSTED_DATA_RULE` (`lib/ai-untrusted-data.ts`): klienta piezīmes, Groq sludinājuma analīze, pārdevēja analīze, OneAuto tulkošana, FlashMax pārbaude, fact-check fix.
- `appendAiOperatorNotesSection`: operatora komandas atdalītas ar skaidriem virsrakstiem (uzticēts admin laukam).
- Copilot JSON atbilde: `aiGenerateJsonWithSchema` + `parseCopilotAiPayload` ar lauku garuma griestiem.
- Dzēšošās Copilot darbības: `needs_confirm`, kamēr nav `allowDestructive`.
- Gudrais režīms: rīki tikai **iedarbina** priekšlikumus; sistēmas teksts prasa operatora pogu.

### P1 parāds

1. **Copilot** (`ADMIN_COPILOT_SYSTEM`, `buildCopilotContextText`): audita konteksts no `buildAiOrderContextText` un tabulu kopsavilkums iet kā parasts teksts — nav `UNTRUSTED_DATA_RULE` un nav `<data>` ap ārējiem avotiem. Ārējs sludinājuma / izsoļu teksts avotu laukos var līdzēt struktūras marķieriem (`=== … ===`).
2. **`listingPasteRaw`** `buildAiOrderContextText`: iekopētais sludinājums nav `wrapUntrustedData` (atšķirībā no Groq `/api/ai/analyze` ceļa).
3. **Automātiska rakstīšana**: `applyMode=auto` (piem. Citi avoti PDF uploads) un servera vendor PDF aģents (`applyCopilotActions` ar `onlyAuto: false`) var mainīt tabulas bez operatora priekšskatījuma. Tas nav tieša „tool call” no modeļa, bet **LLM izvades sekas** var nonākt datos bez pogas.
4. **`translateOfferAprakstiTextLv`**: izsoles apraksts user promptā bez neutralizācijas.

### P2 parāds

- Copilot **sarunas vēsture** tiek apgriezta, bet netiek `neutralizeUntrustedPromptText` (salīdzinot ar `<data>` saturu).

## 2. Izvades apstrāde

- Copilot čats: React teksts, nav `dangerouslySetInnerHTML`.
- ✨ komentāri: turpina caur `finalizeGeneratedComment` / klienta sanitizāciju (esošie testi).
- JSON: Copilot un liela daļa admin AI izmanto shēmas (`ai-json-schema`, `parseCopilotAiPayload`).
- **Nav pārbaudīts šajā solī**: vai katra ✨ atbilde tiek validēta pirms saglabāšanas visos maršrutos (atsevišķs darbs).

## 3. Datu noplūde

### Kas jau strādā

- `buildAiOrderContextText`: klienta vārds netiek iekļauts; e-pasti/tālruņi piezīmēs aizstāti ar `[e-pasts]` / `[tālrunis]` (`lib/ai-context-privacy-future.test.ts`).
- B2B tehniskās atzīmes `notes` laukā tiek izfiltrētas pirms klienta redzamā teksta.

### P2 parāds

- **API kļūdas**: vairāki maršruti atgriež `detail: Error.message` (piem. `apraksti-translate`, `ai/analyze`, Copilot blob fetch) — risks operatoram redzēt iekšēju tekstu; nav klienta publiskajā lapā.
- **`/api/ai/analyze`**: `console.log` par `GROQ_API_KEY` esamību (žurnāli, ne atbilde).

Secrets / `process.env` **netiek** ielikti promptos (statiska pārbaude maršrutos).

## 4. Izmaksu ļaunprātība

### Autentifikācija

- Publiski maršruti **neizsauc** maksas LLM (pārbaude: admin/copilot, admin/ai, `app/api/ai/analyze` prasa sesiju).
- **`assertAiAllowedForSession`**: gandrīz visi pasūtījuma ✨ maršruti; **izņēmums**: `POST /api/admin/ai/listing-peek-comment` (tikai `getAdminSession`).
- **IRISS** `apraksti-translate`: `requireIrissSectionApi("pasutijumi")`, nevis order guard.
- **`POST /api/admin/ai-polish-lv`**: jebkurš admin, bez order guard (P2).

### Limiti

- Ievades garums: Groq analīze 48k zīmes; IRISS apraksti 6000; Copilot vēsture/truncate; PDF limiti `pdf-api-limits.ts`.
- `max_tokens`: līdz 32k daudzos Anthropic ceļos (`lib/admin-ai.ts`).
- **Copilot**: mēneša USD griesti `COPILOT_MONTHLY_USD_CAP` (`admin-copilot-budget.ts`).
- **Trūkst**: per-lietotāra / stundas limits pārējiem admin AI maršrutiem (P2).

## Pārskatītie ceļi (saīsināti)

| Ceļš | Auth | Order guard | Ārējs teksts promptā |
|------|------|-------------|----------------------|
| `app/api/admin/copilot` | admin | jā | ziņa, PDF, audits, tabulas |
| `app/api/admin/ai/*` | admin | lielākoties jā | order context + operator notes |
| `app/api/admin/ai/listing-peek-comment` | admin | **nē** | listing URL, konteksts |
| `app/api/ai/analyze` | admin | nē | sludinājums (`<data>`) |
| `app/api/admin/iriss-pasutijumi/apraksti-translate` | IRISS staff | nē | izsoles apraksts |
| `app/api/admin/ai-polish-lv` | admin | nē | operators |

## Testi

- `lib/llm-security-audit.test.ts` — pozitīvie kontroles punkti + `it.todo` katram parādam.
- Esošie: `lib/ai-untrusted-data.test.ts`, `lib/ai-context-privacy-future.test.ts`, `app/api/admin/copilot/route.test.ts`.

Palaišana (bez maksas API):

```bash
NODE_OPTIONS='--max-old-space-size=8192' npx vitest run lib/llm-security-audit.test.ts
```

## Nākamie soļi (ārpus šī PR)

1. P1: Copilot + order context ārējais saturs caur `wrapUntrustedData` un `UNTRUSTED_DATA_RULE` sistēmā.
2. P1: Vienot auto-apply politiku (viss caur preview vai skaidrs allowlist).
3. P1: `listing-peek-comment` + tulkošanas maršruti — tāda pati untrusted kā ✨.
4. P2: Kļūdu `detail` sanitizācija; noņemt atslēgas logu; rate limit / order guard gramatikai.