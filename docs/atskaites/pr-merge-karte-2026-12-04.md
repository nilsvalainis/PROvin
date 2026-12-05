# PR merge karte 2026-12-04

Ģenerēts: 2026-12-04 04:00 UTC. `origin/main` HEAD: `70c6174ca`.

## Metodoloģija

- Tikai lasīšana: nav merge, nav deploy, nav citu zaru checkout (izņemot `git fetch` uz PR galvas ref).
- Merge uz pašreizējo `main`: `git merge-tree` ar `merge-base` starp `origin/main` un PR galvu (`refs/tmp/pr-NNNN`).
- Savstarpējie konflikti: `git merge-tree` starp divu PR galvām (tie paši ref).
- CI: pēdējā GitHub Actions `test` un Vercel statuss no `gh pr view` (momentuzņēmums).

## Kopsavilkums

- Diapazons #1556-#1592: **36** atvērti PR, **1** numurs neeksistē (#1590).
- Uz `main` tīrs merge (merge-tree): visi atvērtie PR šajā diapazonā, kur ref eksistē.
- CI `test` FAILURE: #1557, #1583, #1585, #1589.
- CI gaidīšanā (snapshot): #1591, #1592.
- Bāze != `main` (stack): 8 PR (sk. tabulu).
- **VAJAG RELEJA DEPLOY** pēc merge: #1583, #1589.

## Tabula (visi atvērtie #1556-#1592)

| PR | Bāze | Galva | Faili | main merge | CI | Relejs |
|---:|------|-------|------:|------------|----|--------|
| [#1556](https://github.com/nilsvalainis/PROvin/pull/1556) Lib labojumi: 4 reģresijas no testu aptveres (#1554) | `main` | `cursor/lib-labojumi-2-d45a` | 28 | tīrs | CI test: SUCCESS, Vercel: SUCCESS | nē |
| [#1557](https://github.com/nilsvalainis/PROvin/pull/1557) Veiktspēja: IRISS admin lazy First Load JS (PR #1553) | `cursor/perf-2-81d7` | `cursor/perf-3-a680` | 35 | tīrs | CI test: FAILURE, Vercel: SUCCESS | nē |
| [#1558](https://github.com/nilsvalainis/PROvin/pull/1558) parse-fuzz: tkm/mi, mazi km, AutoDNA tab, CSDD ārvalstu | `main` | `cursor/parse-todo` | 26 | tīrs | CI test: SUCCESS, Vercel: SUCCESS | nē |
| [#1559](https://github.com/nilsvalainis/PROvin/pull/1559) i18n audits: tulkojumu paritāte un garo svītru tests | `main` | `cursor/i18n-tekstu-audits-18c6` | 1 | tīrs | CI test: SUCCESS, Vercel: SUCCESS | nē |
| [#1560](https://github.com/nilsvalainis/PROvin/pull/1560) Admin/IRISS/e-pasts: tikai īsā defise lietotāja tekstos | `main` | `cursor/admin-dash-cleanup-1800` | 18 | tīrs | CI test: SUCCESS, Vercel: SUCCESS | nē |
| [#1561](https://github.com/nilsvalainis/PROvin/pull/1561) ESLint brīdinājumi: 3. kārta (app / components / lib) | `main` | `cursor/eslint-warnings-round3-2ecd` | 93 | tīrs | CI test: SUCCESS, Vercel: SUCCESS | nē |
| [#1562](https://github.com/nilsvalainis/PROvin/pull/1562) Veiktspēja: PRO admin lazy First Load JS (4. kārta) | `cursor/perf-3-a680` | `cursor/perf-4-pro-admin-b16e` | 6 | tīrs | CI test: nav, Vercel: SUCCESS | nē |
| [#1563](https://github.com/nilsvalainis/PROvin/pull/1563) Mirušā koda atskaite 2026-12 (tikai dokumentācija) | `main` | `cursor/mirusais-kods-atskaite-b80d` | 2 | tīrs | CI test: SUCCESS, Vercel: SUCCESS | nē |
| [#1564](https://github.com/nilsvalainis/PROvin/pull/1564) Drošības audits 2026-12: atskaite un regressijas testi | `main` | `cursor/drosiba-atskaites-testi-6859` | 12 | tīrs | CI test: SUCCESS, Vercel: SUCCESS | nē |
| [#1565](https://github.com/nilsvalainis/PROvin/pull/1565) test: vitest pēc perf-3 PageClient un lazy AdminDealerC | `cursor/perf-3-a680` | `cursor/fix-vitest-perf-510b` | 3 | tīrs | CI test: nav, Vercel: SUCCESS | nē |
| [#1566](https://github.com/nilsvalainis/PROvin/pull/1566) Sinhronizācija: .env.example un process.env audita test | `main` | `cursor/env-example-sync-e7f8` | 2 | tīrs | CI test: SUCCESS, Vercel: SUCCESS | nē |
| [#1567](https://github.com/nilsvalainis/PROvin/pull/1567) Login ?next= sanitizācija (saskaņot ar sanitizeAdminNex | `cursor/drosiba-atskaites-testi-6859` | `cursor/login-next-sanitize-51f1` | 10 | tīrs | CI test: nav, Vercel: SUCCESS | nē |
| [#1568](https://github.com/nilsvalainis/PROvin/pull/1568) API kļūdu apstrāde: noplūdes novēršana un JSON 400 test | `main` | `cursor/api-error-audit-fa7b` | 76 | tīrs | CI test: SUCCESS, Vercel: SUCCESS | nē |
| [#1569](https://github.com/nilsvalainis/PROvin/pull/1569) docs: API maršruti bez statiskām atsaucēm (2026-12) | `cursor/mirusais-kods-atskaite-b80d` | `cursor/api-bez-atsaucem-a9bc` | 1 | tīrs | CI test: SUCCESS, Vercel: SUCCESS | nē |
| [#1570](https://github.com/nilsvalainis/PROvin/pull/1570) Kluso catch logošana API/lib un statusa nekonsekvences  | `cursor/api-error-audit-fa7b` | `cursor/api-silent-catch-logging-3850` | 100 | tīrs | CI test: nav, Vercel: SUCCESS | nē |
| [#1571](https://github.com/nilsvalainis/PROvin/pull/1571) ESLint: react-hooks/exhaustive-deps atlikušo brīdinājum | `main` | `cursor/exhaustive-deps-analysis-1b07` | 15 | tīrs | CI test: SUCCESS, Vercel: SUCCESS | nē |
| [#1572](https://github.com/nilsvalainis/PROvin/pull/1572) test(lib): kritisko moduļu testu pārklājums un 14 jauni | `main` | `cursor/testu-parklajums-lib-2692` | 15 | tīrs | CI test: SUCCESS, Vercel: SUCCESS | nē |
| [#1573](https://github.com/nilsvalainis/PROvin/pull/1573) Labot extractOdometerFromFragment: gadi un nogriezti km | `cursor/testu-parklajums-lib-2692` | `cursor/fix-odometer-year-false-positive-4a57` | 3 | tīrs | CI test: nav, Vercel: SUCCESS | nē |
| [#1574](https://github.com/nilsvalainis/PROvin/pull/1574) TS tipu drošības audits (2026-12): atskaite un drošie l | `main` | `cursor/ts-tipu-drosiba-2026-12-e24c` | 26 | tīrs | CI test: SUCCESS, Vercel: SUCCESS | nē |
| [#1575](https://github.com/nilsvalainis/PROvin/pull/1575) Nevizuāli pieejamības (a11y) labojumi | `main` | `cursor/a11y-nevizuals-audits-c9f5` | 17 | tīrs | CI test: SUCCESS, Vercel: SUCCESS | nē |
| [#1576](https://github.com/nilsvalainis/PROvin/pull/1576) SEO metadatu audits (2025-12): atskaite un droši robots | `main` | `cursor/seo-metadati-audits-2026-12-1526` | 4 | tīrs | CI test: SUCCESS, Vercel: SUCCESS | nē |
| [#1577](https://github.com/nilsvalainis/PROvin/pull/1577) Datumu un laika joslu audits (Europe/Riga uz Vercel UTC | `main` | `cursor/datumi-laika-josla-audits-8869` | 26 | tīrs | CI test: SUCCESS, Vercel: SUCCESS | nē |
| [#1578](https://github.com/nilsvalainis/PROvin/pull/1578) Nobraukuma regex audits: AUTO RECORDS labojums un lib p | `main` | `cursor/nobraukuma-regex-audit-a66e` | 8 | tīrs | CI test: SUCCESS, Vercel: SUCCESS | nē |
| [#1579](https://github.com/nilsvalainis/PROvin/pull/1579) E-pastu veidņu audits (2026-12): atskaite un tehniskie  | `main` | `cursor/epastu-veidnes-audits-397d` | 5 | tīrs | CI test: SUCCESS, Vercel: SUCCESS | nē |
| [#1580](https://github.com/nilsvalainis/PROvin/pull/1580) Cron darbu audits (2026-12): auth, atskaite, testi | `main` | `cursor/cron-audits-2026-12-00ca` | 11 | tīrs | CI test: SUCCESS, Vercel: SUCCESS | nē |
| [#1581](https://github.com/nilsvalainis/PROvin/pull/1581) Cenu konsekvences audits: atskaite un vitest tests (bez | `main` | `cursor/cenu-konsekvence-audits-504f` | 3 | tīrs | CI test: SUCCESS, Vercel: SUCCESS | nē |
| [#1582](https://github.com/nilsvalainis/PROvin/pull/1582) Publisko API ievades validācijas audits un droši laboju | `main` | `cursor/publisko-api-validacija-ab94` | 18 | tīrs | CI test: SUCCESS, Vercel: SUCCESS | nē |
| [#1583](https://github.com/nilsvalainis/PROvin/pull/1583) Drošība: konstanta laika noslēpumu salīdzināšana (timin | `main` | `cursor/timing-safe-secret-compare-fed8` | 25 | tīrs | CI test: FAILURE, Vercel: SUCCESS | jā |
| [#1584](https://github.com/nilsvalainis/PROvin/pull/1584) Rate limit: audita ieteikumi (KV/Redis + partneru pasūt | `main` | `cursor/rate-limit-audit-2026-12-a26b` | 23 | tīrs | CI test: SUCCESS, Vercel: SUCCESS | nē |
| [#1585](https://github.com/nilsvalainis/PROvin/pull/1585) test: Stripe webhook un checkout maršrutu vitest (mock  | `main` | `cursor/stripe-webhook-checkout-tests-ecce` | 6 | tīrs | CI test: FAILURE, Vercel: SUCCESS | nē |
| [#1586](https://github.com/nilsvalainis/PROvin/pull/1586) docs: vides mainīgo audits 2026-12 | `main` | `cursor/env-audit-2026-12-046c` | 1 | tīrs | CI test: SUCCESS, Vercel: SUCCESS | nē |
| [#1587](https://github.com/nilsvalainis/PROvin/pull/1587) docs: iekšējo saišu audits (2026-12) | `main` | `cursor/iekseja-saites-audits-2026-12-3776` | 1 | tīrs | CI test: SUCCESS, Vercel: SUCCESS | nē |
| [#1588](https://github.com/nilsvalainis/PROvin/pull/1588) Veiktspēja: B2B demo pasūtījumu First Load JS | `main` | `cursor/b2b-demo-perf-first-load-1d5c` | 12 | tīrs | CI test: SUCCESS, Vercel: SUCCESS | nē |
| [#1589](https://github.com/nilsvalainis/PROvin/pull/1589) Drošība: tukšs/īss noslēpums nekad nedod autorizāciju ( | `cursor/timing-safe-secret-compare-fed8` | `cursor/empty-secret-auth-guard-293f` | 21 | tīrs | CI test: FAILURE, Vercel: SUCCESS | jā |
| [#1591](https://github.com/nilsvalainis/PROvin/pull/1591) Servera žurnālos: personas datu maskēšana (log-redact) | `main` | `cursor/log-redact-pii-e113` | 100 | tīrs | CI test: IN_PROGRESS, Vercel: SUCCESS | nē |
| [#1592](https://github.com/nilsvalainis/PROvin/pull/1592) docs: kļūdu lapu un error boundary audits (2026-12) | `main` | `cursor/kludu-lapas-atskaites-f608` | 1 | tīrs | CI test: IN_PROGRESS, Vercel: SUCCESS | nē |

## Konfliktu pāri (tās pašas rindas / stack)

### API catch / JSON kļūdas / log-redact (#1568, #1570, #1591)

- Kopīgi `app/api/admin/*` maršruti un kļūdu apstrāde; #1591 pievieno maskēšanu daudos no tiem pašiem failiem.
- #1568/#1570: tīrs. #1568/#1591: ~21 pārklājoši. #1570/#1591: ~31 pārklājoši.
- #1570 bāze ir #1568 galvas zars `cursor/api-error-audit-fa7b` (stack).

### Cron auth / noslēpumi (#1580, #1583, #1589)

- #1580/#1583: ~1 (`app/api/cron/iriss-marketplace-ttl` u.c.).
- #1580/#1589: ~2 (`lib/cron-bearer.test.ts`).
- #1583/#1589: tīrs (stack) (#1589 balstās uz #1583).
- #1583 un #1589 maina `relay/bearer-auth.mjs` un vairākus `relay/*/server.mjs` (pēc merge: releja deploy).

### Odometrs / parse (#1558, #1572, #1573, #1578)

- #1573/#1578: ~1 (tās pašas odometra rindas) (`lib/auto-records-date-odometer-parse.ts` un tests). **#1573 dublē #1578** - ieteikums: neatsevišķi mergeēt #1573, ņemt #1578.
- #1558/#1578 un #1558/#1573: pa ~1 konflikts odometra failos.
- #1573 bāze: `cursor/testu-parklajums-lib-2692` (#1572 galva).

### Rate limit (#1584)

- Nav cieša merge-tree konflikta ar #1583; daļējs failu krustojums ar #1560, #1570, #1582, #1591 (`listing-peek`, B2B demo orders, `blog-views`). Ieteicams mergeēt pēc API kļūdu/log-redact vilciņa vai rebase pirms tam.

### ESLint (#1561, #1571)

- ~4 kopīgi komponenti (`OrderDetailWorkspace`, IRISS loģistika u.c.). #1571 pēc #1561.

### Veiktspēja stack (#1552, #1557, #1562, #1565)

- #1552 (`cursor/perf-2-81d7`) ir atvērts priekštecis. #1557 bāze `perf-2`, galva `perf-3`. #1562 un #1565 bāze `perf-3`. Secība: #1552 -> #1557 (labot CI) -> #1562/#1565. #1588 ir atsevišķi uz `main` (B2B demo perf).

### Drošība stack (#1564, #1567)

- #1567 bāze `cursor/drosiba-atskaites-testi-6859` (#1564 galva). Kopīgi `lib/admin-auth.ts`, `lib/admin-login-next-path*`. merge-tree starp galvām: tīrs.

## Zināmie bloķētāji

| PR | Bloķētājs |
|---:|----------|
| #1557 | CI: 3 vitest (lazy refactor - admin mobile padding, IRISS loģistika, Ātrā pārbaude). |
| #1583 | CI: `next build` - `node:crypto` caur `lib/timing-safe-equal.ts` -> `admin-session-token` (webpack). |
| #1585 | CI: `app/api/checkout/upsell/route.test.ts` - nepilns `dealer-data-availability` mock. |
| #1589 | CI: tā pati `node:crypto` build kļūda kā #1583. **Operācijas:** produkcijā B2B/admin noslēpumi īsāki par 16 zīmēm - pēc merge var prasīt garākus env pirms sesijas strādā (PR apraksts). |
| #1573 | Dublē #1578; aizvērt vai absorbēt labojumu #1578 zarā. |
| #1591, #1592 | CI snapshot: `test` vēl pending. |

## Ieteicamā merge secība

Grupas apvienot `pakete/2026-12-04` tikai pēc CI zaļš un apakš-stacks sakārtoti. Ar starplaiku **rebase uz iepriekšējās grupas** galvu.

1. **Dokumentācija un zema riska** (paralēli): #1563, #1569, #1586, #1587, #1592, #1559, #1566, #1581.
2. **Neatkarīgi zaļi uz main**: #1556, #1558, #1574, #1575, #1576, #1577, #1579, #1582, #1588 (ja CI zaļš).
3. **Drošības stack**: #1564, tad #1567 (vai squash stack).
4. **ESLint**: #1561, tad #1571.
5. **Odometrs**: #1578, tad #1572; **#1573 nemergeēt** (aizvērt kā dublikātu). Pēc #1578: rebase #1558 ja vajag.
6. **API kļūdas / logging**: #1568, tad #1570, tad #1591 (pēdējais - vislielākais pārklājums; obligāts rebase).
7. **Cron + timing**: #1580, tad #1583 (vispirms labot build), tad #1589 (pēc env pārbaudes); **releja deploy**.
8. **Rate limit**: #1584 pēc 6. grupas vai rebase uz tās galvu.
9. **Stripe testi**: #1585 pēc zaļa CI labojuma.
10. **Admin defise (#1560)**: vēlāk kopā ar #1591/#1584 ja listing-peek jau mainīts.
11. **Perf stack**: #1552 -> #1557 (CI fix) -> #1562, #1565.

## PR detaļas

### PR #1556 - Lib labojumi: 4 reģresijas no testu aptveres (#1554)

- Saite: https://github.com/nilsvalainis/PROvin/pull/1556
- Bāze: `main` | Galva: `cursor/lib-labojumi-2-d45a` | GitHub mergeable: MERGEABLE
- Merge uz `main` (merge-tree): tīrs
- CI: CI test: SUCCESS, Vercel: SUCCESS
- Faili:
lib (27), docs (1)

Kopā 28 faili (pilns saraksts: [PR #1556](https://github.com/nilsvalainis/PROvin/pull/1556/files)).

### PR #1557 - Veiktspēja: IRISS admin lazy First Load JS (PR #1553)

- Saite: https://github.com/nilsvalainis/PROvin/pull/1557
- Bāze: `cursor/perf-2-81d7` | Galva: `cursor/perf-3-a680` | GitHub mergeable: MERGEABLE
- Merge uz `main` (merge-tree): tīrs
- CI: CI test: FAILURE, Vercel: SUCCESS
- Faili:
app (17), components (17), docs (1)

Kopā 35 faili (pilns saraksts: [PR #1557](https://github.com/nilsvalainis/PROvin/pull/1557/files)).

### PR #1558 - parse-fuzz: tkm/mi, mazi km, AutoDNA tab, CSDD ārvalstu km-datums

- Saite: https://github.com/nilsvalainis/PROvin/pull/1558
- Bāze: `main` | Galva: `cursor/parse-todo` | GitHub mergeable: MERGEABLE
- Merge uz `main` (merge-tree): tīrs
- CI: CI test: SUCCESS, Vercel: SUCCESS
- Faili:
lib (24), docs (2)

Kopā 26 faili (pilns saraksts: [PR #1558](https://github.com/nilsvalainis/PROvin/pull/1558/files)).

### PR #1559 - i18n audits: tulkojumu paritāte un garo svītru tests

- Saite: https://github.com/nilsvalainis/PROvin/pull/1559
- Bāze: `main` | Galva: `cursor/i18n-tekstu-audits-18c6` | GitHub mergeable: MERGEABLE
- Merge uz `main` (merge-tree): tīrs
- CI: CI test: SUCCESS, Vercel: SUCCESS
- Faili:
- `lib/i18n/public-messages-parity.test.ts`

### PR #1560 - Admin/IRISS/e-pasts: tikai īsā defise lietotāja tekstos

- Saite: https://github.com/nilsvalainis/PROvin/pull/1560
- Bāze: `main` | Galva: `cursor/admin-dash-cleanup-1800` | GitHub mergeable: MERGEABLE
- Merge uz `main` (merge-tree): tīrs
- CI: CI test: SUCCESS, Vercel: SUCCESS
- Faili:
lib (10), app (8)

Kopā 18 faili (pilns saraksts: [PR #1560](https://github.com/nilsvalainis/PROvin/pull/1560/files)).

### PR #1561 - ESLint brīdinājumi: 3. kārta (app / components / lib)

- Saite: https://github.com/nilsvalainis/PROvin/pull/1561
- Bāze: `main` | Galva: `cursor/eslint-warnings-round3-2ecd` | GitHub mergeable: MERGEABLE
- Merge uz `main` (merge-tree): tīrs
- CI: CI test: SUCCESS, Vercel: SUCCESS
- Faili:
lib (69), components (20), app (4)

Kopā 93 faili (pilns saraksts: [PR #1561](https://github.com/nilsvalainis/PROvin/pull/1561/files)).

### PR #1562 - Veiktspēja: PRO admin lazy First Load JS (4. kārta)

- Saite: https://github.com/nilsvalainis/PROvin/pull/1562
- Bāze: `cursor/perf-3-a680` | Galva: `cursor/perf-4-pro-admin-b16e` | GitHub mergeable: MERGEABLE
- Merge uz `main` (merge-tree): tīrs
- CI: CI test: nav, Vercel: SUCCESS
- Faili:
- `app/admin/(dashboard)/atras-vertesanas/[id]/page.tsx`
- `app/admin/(dashboard)/pro/page.tsx`
- `components/admin/AdminQuickEvalDetailPageClient.tsx`
- `components/admin/AdminQuickEvalDetailView.tsx`
- `components/admin/ProMobileMenuHomePageClient.tsx`
- `docs/veiktspeja-2026-12.md`

### PR #1563 - Mirušā koda atskaite 2026-12 (tikai dokumentācija)

- Saite: https://github.com/nilsvalainis/PROvin/pull/1563
- Bāze: `main` | Galva: `cursor/mirusais-kods-atskaite-b80d` | GitHub mergeable: MERGEABLE
- Merge uz `main` (merge-tree): tīrs
- CI: CI test: SUCCESS, Vercel: SUCCESS
- Faili:
- `docs/mirusais-kods-2026-12.md`
- `scripts/dead-code-report.mjs`

### PR #1564 - Drošības audits 2026-12: atskaite un regressijas testi

- Saite: https://github.com/nilsvalainis/PROvin/pull/1564
- Bāze: `main` | Galva: `cursor/drosiba-atskaites-testi-6859` | GitHub mergeable: MERGEABLE
- Merge uz `main` (merge-tree): tīrs
- CI: CI test: SUCCESS, Vercel: SUCCESS
- Faili:
- `app/admin/login/page.tsx`
- `docs/drosiba-2026-12.md`
- `lib/admin-auth.ts`
- `lib/admin-login-next-path.test.ts`
- `lib/admin-login-next-path.ts`
- `lib/checkout-public-rate-limit.test.ts`
- `lib/listing-peek-rate-limit.test.ts`
- `lib/next-security-headers-contract.test.ts`
- `lib/session-cookie-options.test.ts`
- `lib/session-cookie-options.ts`
- `lib/staff-auth.ts`
- `lib/stripe-webhook-route.test.ts`

### PR #1565 - test: vitest pēc perf-3 PageClient un lazy AdminDealerCheckPage

- Saite: https://github.com/nilsvalainis/PROvin/pull/1565
- Bāze: `cursor/perf-3-a680` | Galva: `cursor/fix-vitest-perf-510b` | GitHub mergeable: MERGEABLE
- Merge uz `main` (merge-tree): tīrs
- CI: CI test: nav, Vercel: SUCCESS
- Faili:
- `components/admin/AdminAtraParbaudePage.test.tsx`
- `lib/admin-pro-mobile-padding.test.ts`
- `lib/iriss-logistics-ui.test.ts`

### PR #1566 - Sinhronizācija: .env.example un process.env audita tests

- Saite: https://github.com/nilsvalainis/PROvin/pull/1566
- Bāze: `main` | Galva: `cursor/env-example-sync-e7f8` | GitHub mergeable: MERGEABLE
- Merge uz `main` (merge-tree): tīrs
- CI: CI test: SUCCESS, Vercel: SUCCESS
- Faili:
- `.env.example`
- `lib/env-example-sync.test.ts`

### PR #1567 - Login ?next= sanitizācija (saskaņot ar sanitizeAdminNextPath)

- Saite: https://github.com/nilsvalainis/PROvin/pull/1567
- Bāze: `cursor/drosiba-atskaites-testi-6859` | Galva: `cursor/login-next-sanitize-51f1` | GitHub mergeable: MERGEABLE
- Merge uz `main` (merge-tree): tīrs
- CI: CI test: nav, Vercel: SUCCESS
- Faili:
- `app/admin/(dashboard)/layout.tsx`
- `app/admin/iriss/layout.tsx`
- `app/api/admin/login/route.ts`
- `components/admin/LoginForm.tsx`
- `lib/admin-auth.ts`
- `lib/admin-google-oidc.ts`
- `lib/admin-login-next-path.test.ts`
- `lib/admin-login-next-path.ts`
- `lib/staff-auth.ts`
- `middleware.ts`

### PR #1568 - API kļūdu apstrāde: noplūdes novēršana un JSON 400 testi

- Saite: https://github.com/nilsvalainis/PROvin/pull/1568
- Bāze: `main` | Galva: `cursor/api-error-audit-fa7b` | GitHub mergeable: MERGEABLE
- Merge uz `main` (merge-tree): tīrs
- CI: CI test: SUCCESS, Vercel: SUCCESS
- Faili:
app (74), lib (2)

Kopā 76 faili (pilns saraksts: [PR #1568](https://github.com/nilsvalainis/PROvin/pull/1568/files)).

### PR #1569 - docs: API maršruti bez statiskām atsaucēm (2026-12)

- Saite: https://github.com/nilsvalainis/PROvin/pull/1569
- Bāze: `cursor/mirusais-kods-atskaite-b80d` | Galva: `cursor/api-bez-atsaucem-a9bc` | GitHub mergeable: MERGEABLE
- Merge uz `main` (merge-tree): tīrs
- CI: CI test: SUCCESS, Vercel: SUCCESS
- Faili:
- `docs/api-bez-atsaucem-2026-12.md`

### PR #1570 - Kluso catch logošana API/lib un statusa nekonsekvences atskaite

- Saite: https://github.com/nilsvalainis/PROvin/pull/1570
- Bāze: `cursor/api-error-audit-fa7b` | Galva: `cursor/api-silent-catch-logging-3850` | GitHub mergeable: MERGEABLE
- Merge uz `main` (merge-tree): tīrs
- CI: CI test: nav, Vercel: SUCCESS
- Faili:
lib (72), app (27), docs (1)

Kopā 100 faili (pilns saraksts: [PR #1570](https://github.com/nilsvalainis/PROvin/pull/1570/files)).

### PR #1571 - ESLint: react-hooks/exhaustive-deps atlikušo brīdinājumu analīze un labojumi

- Saite: https://github.com/nilsvalainis/PROvin/pull/1571
- Bāze: `main` | Galva: `cursor/exhaustive-deps-analysis-1b07` | GitHub mergeable: MERGEABLE
- Merge uz `main` (merge-tree): tīrs
- CI: CI test: SUCCESS, Vercel: SUCCESS
- Faili:
components (15)

Kopā 15 faili (pilns saraksts: [PR #1571](https://github.com/nilsvalainis/PROvin/pull/1571/files)).

### PR #1572 - test(lib): kritisko moduļu testu pārklājums un 14 jauni vitest faili

- Saite: https://github.com/nilsvalainis/PROvin/pull/1572
- Bāze: `main` | Galva: `cursor/testu-parklajums-lib-2692` | GitHub mergeable: MERGEABLE
- Merge uz `main` (merge-tree): tīrs
- CI: CI test: SUCCESS, Vercel: SUCCESS
- Faili:
lib (14), docs (1)

Kopā 15 faili (pilns saraksts: [PR #1572](https://github.com/nilsvalainis/PROvin/pull/1572/files)).

### PR #1573 - Labot extractOdometerFromFragment: gadi un nogriezti km

- Saite: https://github.com/nilsvalainis/PROvin/pull/1573
- Bāze: `cursor/testu-parklajums-lib-2692` | Galva: `cursor/fix-odometer-year-false-positive-4a57` | GitHub mergeable: MERGEABLE
- Merge uz `main` (merge-tree): tīrs
- CI: CI test: nav, Vercel: SUCCESS
- Faili:
- `docs/atskaites/testu-parklajums-2026-12.md`
- `lib/auto-records-date-odometer-parse.test.ts`
- `lib/auto-records-date-odometer-parse.ts`

### PR #1574 - TS tipu drošības audits (2026-12): atskaite un drošie labojumi lib/api

- Saite: https://github.com/nilsvalainis/PROvin/pull/1574
- Bāze: `main` | Galva: `cursor/ts-tipu-drosiba-2026-12-e24c` | GitHub mergeable: MERGEABLE
- Merge uz `main` (merge-tree): tīrs
- CI: CI test: SUCCESS, Vercel: SUCCESS
- Faili:
lib (22), app (3), docs (1)

Kopā 26 faili (pilns saraksts: [PR #1574](https://github.com/nilsvalainis/PROvin/pull/1574/files)).

### PR #1575 - Nevizuāli pieejamības (a11y) labojumi

- Saite: https://github.com/nilsvalainis/PROvin/pull/1575
- Bāze: `main` | Galva: `cursor/a11y-nevizuals-audits-c9f5` | GitHub mergeable: MERGEABLE
- Merge uz `main` (merge-tree): tīrs
- CI: CI test: SUCCESS, Vercel: SUCCESS
- Faili:
components (15), app (1), docs (1)

Kopā 17 faili (pilns saraksts: [PR #1575](https://github.com/nilsvalainis/PROvin/pull/1575/files)).

### PR #1576 - SEO metadatu audits (2025-12): atskaite un droši robots labojumi

- Saite: https://github.com/nilsvalainis/PROvin/pull/1576
- Bāze: `main` | Galva: `cursor/seo-metadati-audits-2026-12-1526` | GitHub mergeable: MERGEABLE
- Merge uz `main` (merge-tree): tīrs
- CI: CI test: SUCCESS, Vercel: SUCCESS
- Faili:
- `app/[locale]/provin-select-pieteikums/page.tsx`
- `app/robots.ts`
- `docs/atskaites/seo-metadati-2026-12.md`
- `lib/seo-robots-sitemap.test.ts`

### PR #1577 - Datumu un laika joslu audits (Europe/Riga uz Vercel UTC)

- Saite: https://github.com/nilsvalainis/PROvin/pull/1577
- Bāze: `main` | Galva: `cursor/datumi-laika-josla-audits-8869` | GitHub mergeable: MERGEABLE
- Merge uz `main` (merge-tree): tīrs
- CI: CI test: SUCCESS, Vercel: SUCCESS
- Faili:
lib (22), components (3), docs (1)

Kopā 26 faili (pilns saraksts: [PR #1577](https://github.com/nilsvalainis/PROvin/pull/1577/files)).

### PR #1578 - Nobraukuma regex audits: AUTO RECORDS labojums un lib pārbaude

- Saite: https://github.com/nilsvalainis/PROvin/pull/1578
- Bāze: `main` | Galva: `cursor/nobraukuma-regex-audit-a66e` | GitHub mergeable: MERGEABLE
- Merge uz `main` (merge-tree): tīrs
- CI: CI test: SUCCESS, Vercel: SUCCESS
- Faili:
- `docs/atskaites/nobraukuma-regex-audits-2026-12.md`
- `lib/auto-records-date-odometer-parse.test.ts`
- `lib/auto-records-date-odometer-parse.ts`
- `lib/auto-records-odometer-table-parse.test.ts`
- `lib/nobraukuma-regex-audit-2026-12.test.ts`
- `lib/odometer-km-regex.test.ts`
- `lib/odometer-km-regex.ts`
- `lib/traficom-report-parse.test.ts`

### PR #1579 - E-pastu veidņu audits (2026-12): atskaite un tehniskie labojumi

- Saite: https://github.com/nilsvalainis/PROvin/pull/1579
- Bāze: `main` | Galva: `cursor/epastu-veidnes-audits-397d` | GitHub mergeable: MERGEABLE
- Merge uz `main` (merge-tree): tīrs
- CI: CI test: SUCCESS, Vercel: SUCCESS
- Faili:
- `docs/atskaites/epastu-veidnes-2026-12.md`
- `lib/email/email-layout.ts`
- `lib/email/epastu-veidnes-audit.test.ts`
- `lib/email/mail-config.ts`
- `lib/email/send-transactional.ts`

### PR #1580 - Cron darbu audits (2026-12): auth, atskaite, testi

- Saite: https://github.com/nilsvalainis/PROvin/pull/1580
- Bāze: `main` | Galva: `cursor/cron-audits-2026-12-00ca` | GitHub mergeable: MERGEABLE
- Merge uz `main` (merge-tree): tīrs
- CI: CI test: SUCCESS, Vercel: SUCCESS
- Faili:
- `app/api/cron/csdd-paid-auto/route.ts`
- `app/api/cron/dealer-coverage-refresh/route.ts`
- `app/api/cron/iriss-marketplace-ttl/route.ts`
- `app/api/cron/quick-eval-cleanup/route.ts`
- `app/api/cron/vin-memory-auction-ingest/route.ts`
- `app/api/cron/vin-memory-lot-vins/route.ts`
- `app/api/cron/vin-memory-sync/route.ts`
- `app/api/cron/vin-model-learn/route.ts`
- `docs/atskaites/cron-audits-2026-12.md`
- `lib/cron-bearer.test.ts`
- `lib/cron-routes-auth.test.ts`

### PR #1581 - Cenu konsekvences audits: atskaite un vitest tests (bez cenu izmaiņām)

- Saite: https://github.com/nilsvalainis/PROvin/pull/1581
- Bāze: `main` | Galva: `cursor/cenu-konsekvence-audits-504f` | GitHub mergeable: MERGEABLE
- Merge uz `main` (merge-tree): tīrs
- CI: CI test: SUCCESS, Vercel: SUCCESS
- Faili:
- `docs/atskaites/cenu-konsekvence-2026-12.md`
- `lib/product-price-consistency.test.ts`
- `lib/product-price-consistency.ts`

### PR #1582 - Publisko API ievades validācijas audits un droši labojumi

- Saite: https://github.com/nilsvalainis/PROvin/pull/1582
- Bāze: `main` | Galva: `cursor/publisko-api-validacija-ab94` | GitHub mergeable: MERGEABLE
- Merge uz `main` (merge-tree): tīrs
- CI: CI test: SUCCESS, Vercel: SUCCESS
- Faili:
lib (10), app (7), docs (1)

Kopā 18 faili (pilns saraksts: [PR #1582](https://github.com/nilsvalainis/PROvin/pull/1582/files)).

### PR #1583 - Drošība: konstanta laika noslēpumu salīdzināšana (timingSafeEqual)

- Saite: https://github.com/nilsvalainis/PROvin/pull/1583
- Bāze: `main` | Galva: `cursor/timing-safe-secret-compare-fed8` | GitHub mergeable: MERGEABLE
- Merge uz `main` (merge-tree): tīrs
- CI: CI test: FAILURE, Vercel: SUCCESS
- **Pēc merge: VAJAG RELEJA DEPLOY** (`relay/`, `scripts/*-server.mjs`).
- Faili:
lib (15), relay (6), app (3), scripts (1)

Kopā 25 faili (pilns saraksts: [PR #1583](https://github.com/nilsvalainis/PROvin/pull/1583/files)).

### PR #1584 - Rate limit: audita ieteikumi (KV/Redis + partneru pasūtījumi)

- Saite: https://github.com/nilsvalainis/PROvin/pull/1584
- Bāze: `main` | Galva: `cursor/rate-limit-audit-2026-12-a26b` | GitHub mergeable: MERGEABLE
- Merge uz `main` (merge-tree): tīrs
- CI: CI test: SUCCESS, Vercel: SUCCESS
- Faili:
app (17), lib (5), docs (1)

Kopā 23 faili (pilns saraksts: [PR #1584](https://github.com/nilsvalainis/PROvin/pull/1584/files)).

### PR #1585 - test: Stripe webhook un checkout maršrutu vitest (mock SDK)

- Saite: https://github.com/nilsvalainis/PROvin/pull/1585
- Bāze: `main` | Galva: `cursor/stripe-webhook-checkout-tests-ecce` | GitHub mergeable: MERGEABLE
- Merge uz `main` (merge-tree): tīrs
- CI: CI test: FAILURE, Vercel: SUCCESS
- Faili:
- `app/api/checkout/mini-csdd/route.test.ts`
- `app/api/checkout/partner/route.test.ts`
- `app/api/checkout/partner/topup/route.test.ts`
- `app/api/checkout/route.test.ts`
- `app/api/checkout/upsell/route.test.ts`
- `app/api/webhooks/stripe/route.test.ts`

### PR #1586 - docs: vides mainīgo audits 2026-12

- Saite: https://github.com/nilsvalainis/PROvin/pull/1586
- Bāze: `main` | Galva: `cursor/env-audit-2026-12-046c` | GitHub mergeable: MERGEABLE
- Merge uz `main` (merge-tree): tīrs
- CI: CI test: SUCCESS, Vercel: SUCCESS
- Faili:
- `docs/atskaites/env-audits-2026-12.md`

### PR #1587 - docs: iekšējo saišu audits (2026-12)

- Saite: https://github.com/nilsvalainis/PROvin/pull/1587
- Bāze: `main` | Galva: `cursor/iekseja-saites-audits-2026-12-3776` | GitHub mergeable: MERGEABLE
- Merge uz `main` (merge-tree): tīrs
- CI: CI test: SUCCESS, Vercel: SUCCESS
- Faili:
- `docs/atskaites/iekseja-saites-2026-12.md`

### PR #1588 - Veiktspēja: B2B demo pasūtījumu First Load JS

- Saite: https://github.com/nilsvalainis/PROvin/pull/1588
- Bāze: `main` | Galva: `cursor/b2b-demo-perf-first-load-1d5c` | GitHub mergeable: MERGEABLE
- Merge uz `main` (merge-tree): tīrs
- CI: CI test: SUCCESS, Vercel: SUCCESS
- Faili:
- `app/b2b-demo/pasutijumi/[id]/page.tsx`
- `app/b2b-demo/pasutijumi/new/page.tsx`
- `app/b2b-demo/pasutijumi/page.tsx`
- `components/b2b-demo/B2bDemoLazyLoading.tsx`
- `components/b2b-demo/B2bDemoOrderForm.tsx`
- `components/b2b-demo/B2bDemoOrderFormPageClient.tsx`
- `components/b2b-demo/B2bDemoOrdersList.tsx`
- `docs/perf-audit.md`
- `lib/b2b-demo-criteria.test.ts`
- `lib/iriss-list-budget-text.ts`
- `lib/iriss-list-format-range.ts`
- `lib/iriss-pasutijumi-list-view.ts`

### PR #1589 - Drošība: tukšs/īss noslēpums nekad nedod autorizāciju (uz #1583)

- Saite: https://github.com/nilsvalainis/PROvin/pull/1589
- Bāze: `cursor/timing-safe-secret-compare-fed8` | Galva: `cursor/empty-secret-auth-guard-293f` | GitHub mergeable: MERGEABLE
- Merge uz `main` (merge-tree): tīrs
- CI: CI test: FAILURE, Vercel: SUCCESS
- **Pēc merge: VAJAG RELEJA DEPLOY** (`relay/`, `scripts/*-server.mjs`).
- Faili:
lib (18), app (2), relay (1)

Kopā 21 faili (pilns saraksts: [PR #1589](https://github.com/nilsvalainis/PROvin/pull/1589/files)).

### PR #1591 - Servera žurnālos: personas datu maskēšana (log-redact)

- Saite: https://github.com/nilsvalainis/PROvin/pull/1591
- Bāze: `main` | Galva: `cursor/log-redact-pii-e113` | GitHub mergeable: MERGEABLE
- Merge uz `main` (merge-tree): tīrs
- CI: CI test: IN_PROGRESS, Vercel: SUCCESS
- Faili:
app (67), lib (33)

Kopā 100 faili (pilns saraksts: [PR #1591](https://github.com/nilsvalainis/PROvin/pull/1591/files)).

### PR #1592 - docs: kļūdu lapu un error boundary audits (2026-12)

- Saite: https://github.com/nilsvalainis/PROvin/pull/1592
- Bāze: `main` | Galva: `cursor/kludu-lapas-atskaites-f608` | GitHub mergeable: MERGEABLE
- Merge uz `main` (merge-tree): tīrs
- CI: CI test: IN_PROGRESS, Vercel: SUCCESS
- Faili:
- `docs/atskaites/kludu-lapas-2026-12.md`

---

Ziņai: Andris
