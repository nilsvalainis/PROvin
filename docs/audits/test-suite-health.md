# Vitest komplekta veselības audits

Datums: 2026-12-04. Repo: `nilsvalainis/PROvin`. Vide: Node 22.23.5 (package.json prasa 24.x), `NODE_OPTIONS='--max-old-space-size=8192'`, `npx vitest run` pēc `npm install` (lock fails atjaunots lokāli, bet **nav** commitots).

## Kopsavilkums

| Rādītājs | Vērtība |
| --- | --- |
| Testu faili | 1549 (1544 passed + 5 skipped) |
| Testi | 22569 (22560 passed + 9 skipped + 0 todo) |
| `it.only` | 0 |
| `--sequence.shuffle` (3 skrējieni) | 8 testi ar atšķirīgu statusu starp skrējieniem; 4 testi vienmēr sarkani shuffle režīmā |
| Secīga kārtība (noklusējums) | **zaļš** pilns komplekts |
| Kopējais komplekta laiks (siena) | **~256 s** (~4 min 16 s) |
| Testu `tests` laiks (vitest kopsavilkums) | ~154 s |
| `collect` fāze | ~333 s (paralēli darbinieki) |

Pilna komanda bez shuffle: `NODE_OPTIONS='--max-old-space-size=8192' npx vitest run`.

Shuffle pārbaude: trīs reizes `npx vitest run --reporter=json --sequence.shuffle --outputFile.json=/tmp/vitest-shuffle-N.json` (katrs ~258 s).

Reģistrēts parāds kodā: `lib/test-suite-health-audit.test.ts` (`TEST_HEALTH_KNOWN_DEBT_COUNT`, `it.todo`).

## 1. Nestabilitāte un secības atkarība (shuffle)

| Fails:rinda | Problēma | Smagums | Ieteikums |
| --- | --- | --- | --- |
| `lib/admin-ai-dispatch.test.ts:51-191` | Otrajam `describe` (`final Claude review`) `beforeEach` atiestata `finalizeGeneratedComment`, bet pirmais bloks nē. Shuffle laikā pirmais bloks saņem `Pārskatīts: …` prefiksu un 6-7 testi krīt. | P1 | Pievienot `beforeEach` arī pirmajam `describe`, vai atdalīt mocku failā ar `vi.resetModules()`. |
| `lib/admin-ai-dispatch.test.ts:57,58` | `does not pay for a second generation…` ar shuffle reizēm krīt arī uz `toHaveBeenCalledTimes(2)` (ne tikai teksts). | P1 | Tas pats izolācijas labojums + `vi.clearAllMocks()` katrā testā. |
| `lib/client-report-translate.test.ts:33-47` | `geminiGenerateJsonText` izsaukumu skaits: shuffle 0-7 reizes, gaidīts 0 / 1. Kopīgs moduļu kešs ar citiem `@/lib/admin-gemini` mock failiem. | P1 | `vi.resetModules()` pirms importa vai `isolate: true` pool; atjaunot spy `beforeEach`. |
| `lib/vin-scan/thecarapi-api.test.ts:239-267` | Gaidīti 4 `fetch` URL, shuffle saņem masīvu garumu 1. FS kešs + globālais fetch wrapper. | P1 | Unikāls `tmpdir` kešam katram testam; `afterEach` atjaunot fetch. |
| `lib/vin-scan/thecarapi-api.test.ts:313-341` | Otrs shuffle tests: `calls[0]` ir `undefined` (keša stāvoklis no cita faila). | P1 | Tīrīt `writeThecarapiVinCache` / izmantot `skipCache: true` ar izolētu keša dir. |
| `lib/email/partner-email-locale.test.ts:24-28` | `lv paliek latviski` neiestata `SMTP_*`; setup tos dzēš. 1/3 shuffle: `SMTP_USER / SMTP_PASS nav iestatīti`. | P1 | Vienādi kā `it.each`: iestatīt viltotos SMTP pirms sūtīšanas vai vienmēr mockot `send-transactional`. |

Secīgā kārtībā šie faili iziet; problēma parādās galvenokārt ar **`--sequence.shuffle`**, nevis nejaušā «flaky» līmeņa.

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

Īsti `sleep`: `lib/vin-scan/carinfo-lookup.test.ts:266,355` (`setTimeout` 300-400 ms concurrency scenārijos). Nav citu sistemātisku `sleep(>100ms)` bez fake timers.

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
| `lib/test-setup-no-prod-blob.ts:27-41` | Globāli aizliedz tikai `api.thecarapi.com`; pārējie URL iet uz īsto `fetch`. | P2 | Paplašināt denylist / `vi.stubGlobal` ar throw (it.todo setup). |
| `lib/vin-scan/health.live.test.ts:20,107` | `describe.skipIf(!live)` ar īstu `fetch` uz avotiem. | P2 | CI env: nekad `VIN_SCAN_LIVE=1`; dokumentēt |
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