# Vitest komplekta veselības audits

Datums: 2026-12-04 (atjaunināts vakarā). Repo: `nilsvalainis/PROvin`. Vide: Node 22.23.5, `NODE_OPTIONS='--max-old-space-size=8192'`.

## Labojumi testu slānī (2026-12-04, PR #1709)

| Joma | Kas mainīts |
| --- | --- |
| Setup | `lib/test-setup-no-prod-blob.ts`: globāls **SMTP** aizsargs (`smtp_real_send_forbidden_in_tests`), izņēmums `jsonTransport` un `vi.mock('nodemailer')`; **fetch** tikai localhost/file, citādi `external_fetch_forbidden_in_tests` (atļauts ar `LIVE_TESTS=1`). |
| Setup testi | `lib/test-setup-no-prod-blob.test.ts`: pārbauda fetch un SMTP aizsargus. |
| P1 shuffle | `admin-ai-dispatch.test.ts` (`resetAdminAiDispatchTestMocks`), `client-report-translate.test.ts` (`beforeEach` + default Gemini mock), `thecarapi-api.test.ts` (keša dir tīrīšana, `globalThis.fetch` restore), `partner-email-locale.test.ts` (SMTP lv testam). |
| Timers | `carinfo-lookup.test.ts`: `vi.useFakeTimers` vietā īstajiem `setTimeout`. |
| Live | `health.live.test.ts`: tikai `LIVE_TESTS=1` (nē `VIN_SCAN_HEALTH`). |

P1 faili ar shuffle (`--sequence.seed` 1, 42, 999, 7, 12345): **47/47 zaļi**.

## Kopsavilkums

| Rādītājs | Vērtība |
| --- | --- |
| Testu faili | 1550 (1545 passed + 5 skipped) |
| Testi | 22588 (22563 passed + 9 skipped + 16 todo) |
| `it.only` | 0 |
| P1 faili + shuffle (5 seed) | zaļi |
| Pilns komplekts shuffle (sākotnējais audits) | bija 5-11 sarkani pirms labojumiem |
| Secīga kārtība (noklusējums) | **zaļš** |
| Kopējais komplekta laiks (siena) | **~250-275 s** |
| Testu `tests` laiks | ~153-167 s |

Pilna komanda: `NODE_OPTIONS='--max-old-space-size=8192' npx vitest run`.

Reģistrēts parāds: `lib/test-suite-health-audit.test.ts` (`TEST_HEALTH_KNOWN_DEBT_COUNT` = **9**).

## 1. Nestabilitāte un secības atkarība (shuffle)

| Fails:rinda | Problēma | Smagums | Statuss |
| --- | --- | --- | --- |
| `lib/admin-ai-dispatch.test.ts` | Mock noplūde starp `describe` | P1 | **Labots** (`resetAdminAiDispatchTestMocks`) |
| `lib/client-report-translate.test.ts` | Gemini izsaukumu skaits | P1 | **Labots** (`beforeEach`) |
| `lib/vin-scan/thecarapi-api.test.ts` | FS kešs + fetch | P1 | **Labots** |
| `lib/email/partner-email-locale.test.ts` | SMTP lv tests | P1 | **Labots** |
| `lib/admin-google-login-flow.test.ts` | `vi.stubGlobal('fetch')` tikai `beforeAll` | P1 | **Labots** (`beforeEach` atjauno mock) |

Pilna komplekts shuffle (seed 1): zaļš; seed 42/999 pirms google labojuma: 4 sarkani. Pēc labojuma: pārbaudīt atkārtoti.

## 2. Lēnākie testi un faili (>1 s)

### Top 10 testi (max ilgums no 3 shuffle skrējieniem)

| Fails | Tests (īss) | ~ms | Iemesls |
| --- | --- | ---: | --- |
| `lib/iriss-listing-match-discover-equivalence.test.ts` | same result … 600 vehicles, 30 orders | 3538 | Liels sintētisks autoparks + pasūtījumi CPU |
| `lib/iriss-pasutijumi-list-pdf.test.ts` | signs the order PDF… | 2677 | PDF/HTML ģenerācija |
| `lib/carvertical-auto.test.ts` | automātiskās plūsmas nesasniedz fona pirkumu… | 2638 | Daudz `readFileSync` + route kompozīcija |
| `lib/autodna-auto.test.ts` | (tas pats virsraksts) | 2273 | Spekulāra simetrija ar carvertical-auto |
| `lib/carvertical-purchase.test.ts` | no automatic entry point… | 2123 | Iekļauts route/browser mocks |
| `lib/iriss-listing-match-discover-equivalence.test.ts` | parses each source filter at most once | 1582 | Liels fixtures komplekts |
| `lib/order-auto-intake.test.ts` | idempotence: webhook… | 1282 | Vairāki mock maršruti + laika logika |
| `lib/admin-ai-technical-risks-v2-gemini.test.ts` | AVOTU FAKTI… | 1138 | Liels prompta fixtures |
| `lib/dzintarzeme-tame-pdf-advance.test.ts` | jaunais makets… | 1100 | PDF render |
| `lib/client-report-pdf-lint.test.ts` | pilnā atskaite… | 1031 | Pilna klienta PDF salīdzināšana |

### Faili ar summāro testu laiku >1 s (visaugstākie)

| Fails | ~sum ms | Iemesls |
| --- | ---: | --- |
| `lib/mileage-etalons.regression.test.ts` | 10622 | Masīvs etalonu regresijas fixtures |
| `lib/iriss-listing-match-discover-equivalence.test.ts` | 7568 | 300-600 RL līdzību aprēķins |
| `lib/client-report-lv-residue.test.ts` | 5777 | Daudzvalodu pilnas atskaites render |
| `lib/carvertical-auto.test.ts` | 5185 | Avota aizsardzības tests + fs |
| `lib/iriss-pasutijumi-list-pdf.test.ts` | 5178 | PDF |
| `lib/iriss-piedavajumi-respond-route.test.ts` | 4727 | Route handler + store mocks |
| `lib/autodna-auto.test.ts` | 4308 | Kā carvertical-auto |
| `lib/client-report-pdf-sections.test.ts` | 4161 | Sadaļu HTML/PDF |
| `lib/client-report-regresija-26-11.test.ts` | 3929 | Regresijas snapshot uzvedība |
| `lib/carvertical-purchase.test.ts` | 3590 | Iegādes aizsargi |

`carinfo-lookup.test.ts`: agrāk īsti `setTimeout` - tagad `vi.useFakeTimers`. Citi ilgi testi galvenokārt PDF / lieli fixtures.

## 3. `Date.now` / `new Date()` bez fake timers

Apmēram **97** testu faili satur `Date.now()` vai `new Date()` bez `vi.useFakeTimers` / `vi.setSystemTime` tajā pašā failā. Daļai ir fiksētas ISO vērtības citur failā (mazāks risks), bet riskantākie:

| Fails:rinda | Problēma | Smagums | Ieteikums |
| --- | --- | --- | --- |
| `lib/csdd-paid-auto-logic.test.ts:164-167` | `Date.now()` tieši assertos | P2 | Injicēt `now` parametru vai fake timers |
| `lib/dealer-data-job-store.test.ts:8` | `tmpdir` ar `Date.now()` | P3 | `randomUUID()` vai `process.pid` |
| `lib/order-auto-intake.test.ts:97+` | Daudz `Date.now()` webhook laikos | P2 | Fiksēts `T0` konstante |
| `components/admin/mobile/ProTodayHome.test.tsx:21` | `new Date()` render | P3 | Mock sienas pulkstenis |
| `lib/admin-bg-jobs-flashmax-runner.test.ts:66+` | Intervālu loģika ar `Date.now()` | P2 | `vi.setSystemTime` |

## 4. Īsts tīkls (`fetch` bez mock)

| Fails:rinda | Problēma | Smagums | Ieteikums |
| --- | --- | --- | --- |
| `lib/test-setup-no-prod-blob.ts` | Globāls fetch aizsargs + SMTP | P2 | **Ieviests** |
| `lib/vin-scan/health.live.test.ts` | Live fetch | P2 | **`LIVE_TESTS=1` obligāts** |
| `lib/vin-scan/thecarapi-api.test.ts:215-234` | Pārraksta `globalThis.fetch` uz `prev`; ja `prev` jau bojāts, tests kļūst secības jūtīgs. | P1 | Vienmēr sākt no setup wrapper reference |
| `lib/carvertical-purchase.test.ts:51` | `vi.spyOn(globalThis, "fetch")` | P2 | `mockRestore` `afterEach` |
| `lib/vin-sources/mnt-relay.test.ts` | Daudz `spyOn(fetch)` ar mock | P3 | Jau mockots; OK |

Nav plaša `fetch(` bez mock lapu testos (izņemot live health).

## 5. Globālā stāvokļa noplūde

| Fails:rinda | Problēma | Smagums | Ieteikums |
| --- | --- | --- | --- |
| `lib/test-setup-no-prod-blob.ts:7-24` | Dzēš `SMTP_*`, `STRIPE_*`, Redis u.c. **bez** atjaunošanas pēc testa. | P2 | `afterEach` snapshot / `vi.stubEnv` |
| `lib/email/partner-email-locale.test.ts:11-12` | `process.env.SMTP_USER/PASS` iestata tikai `it.each`, ne `lv` testā. | P1 | Skat. 1. sadaļu |
| `lib/admin-ai-dispatch.test.ts:29-34` | Kopīgs `finalizeGeneratedComment` `vi.fn` visam failam | P1 | `mockReset` visos `describe` |
| `vi.mock` ~200+ failos | Vitest hoist; starp failiem moduļa instances tiek koplietotas tajā pašā worker | P2 | `pool: forks`, `isolate: true` vai shuffle izslēgt CI |
| `lib/vin-scan/thecarapi-api.test.ts` (kešs) | Diska kešs starp testiem un failiem | P1 | Unikāls cache root |

## 6. Skipped, only, todo, dublēti nosaukumi

| Metrika | Skaitlis | Piezīmes |
| --- | ---: | --- |
| `it.only` / `describe.only` | 0 | |
| Vitest `todo` | 0 | Jauns parāds tikai `test-suite-health-audit.test.ts` |
| Skipped testi | 9 | 5 faili ar `it.skipIf` / `describe.skipIf` |
| Dublēti testu virsraksti (≥2 faili) | 37 | Galvenokārt `autodna-auto` / `carvertical-auto` / relay pāri |

Skipped faili:

- `lib/bmw-i4-dealer-pdf.integration.test.ts` (1)
- `lib/cc-vin-bmw535-pdf.integration.test.ts` (1)
- `lib/carvertical-pdf-live.integration.test.ts` (4)
- `lib/vin-scan/health.live.test.ts` (1)
- `lib/csdd-kg982-pdf.integration.test.ts` (2)

## 7. Infrastruktūras izvēles (nav implementēts)

Šīs pozīcijas ir tikai `it.todo` ar tekstu **«lēmums Claude/Nils»** failā `lib/test-suite-health-audit.test.ts`:

- Obligāts `--sequence.shuffle` CI
- `fileParallelism` / threads vs forks / `isolate` mock-smagajiem failiem

## 8. Ko šis audits **nemaina**

Produkta kods, PDF ģenerācija, UI, `package-lock.json`, jaunas npm atkarības. Nav merge / deploy šajā solī.

---

**Kopējais komplekta laiks (siena, secīga kārtība): ~256 s** (`Duration 256.47s`, 2026-12-04, šī VM).