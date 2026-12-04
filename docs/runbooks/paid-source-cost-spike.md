# Maksas avotu izmaksu lēciens (Apify / OneAuto / Speckr / AI)

## Pazīmes

- `/admin/izmaksas` vai `/admin/iriss/izmaksas`: sarkanš/oranžs banners, procenti no limita (`lib/admin-costs.ts:664-674`, `components/admin/AdminCostsView.tsx`).
- `/admin/kopsavilkums`: sadaļa "Izmaksas" e-pastā un UI (`lib/admin-morning-summary-load.ts:50`, `lib/admin-morning-summary-email.ts:116-120`).
- IRISS **Tirgus ielāde**: "Ielāde izslēgta (izmaksu kontrole)" vai "Mēneša limits" (`components/admin/IrissMarketplaceLoadPanel.tsx:235-258`, `lib/marketplace/cost-caps.ts:36-37`).
- OneAuto push: "OneAuto dienas tēriņš pārsniegts" (`lib/oneauto-daily-spend.ts:77-82`) - **brīdina**, bet **nebloķē** pasūtījumus (`lib/oneauto-daily-spend.ts:2-3`).
- Avotu veselība: "3 reizes pēc kārtas" (`lib/source-health.ts:56`, `lib/admin-morning-summary-load.ts:47-48`).

**Piezīme:** centralizēts fails integration-env-gates.ts repozitorijā **nav**. Avārijas slēdži ir pa avotiem (zemāk).

## Pirmās 5 min

1. Atvērt `/admin/izmaksas` - kurš avots (Apify, oneauto, anthropic, …) - `lib/admin-costs.ts:20-34`.
2. Pārbaudīt, vai lēciens ir **viena** ielāde (IRISS Tirgus) vai **apkopes** izmaksas (OneAuto/AI pasūtījumos).
3. Ja Apify tuvu 100 % un `hard: true` - pārtraukt manuālās tirgus ielādes pirms jaunu palaišanu.

## Diagnoze

| Avots | Slēdzis / limits | Kods |
| --- | --- | --- |
| Apify (IRISS tirgus) | `MARKETPLACE_LOADS_ENABLED`, `MARKETPLACE_MONTHLY_USD_CAP`, `MARKETPLACE_PER_RUN_USD_CAP`, `APIFY_TOKEN` | `lib/marketplace/cost-caps.ts:36-66` |
| Apify konta limits | Admin live fetch | `lib/admin-costs-live.ts:47-66` |
| OneAuto | `ONEAUTO_API_KEY`; dienas brīdinājums `ONEAUTO_DAILY_ALERT_EUR` | `lib/oneauto-api.ts:39`, `lib/oneauto-daily-spend.ts:43-47` |
| Speckr | `SPECKR_API_KEY` | `lib/speckr-api.ts:26`, `.env.example` |
| e.csdd / LTAB auto | `ECSDD_AUTO_ENABLED`, `LTAB_AUTO_ENABLED` | `.env.example`, `lib/admin-paid-order-source-seed.ts:33-56` |
| TheCarAPI | `THECARAPI_ADMIN_ENABLED`, `THECARAPI_VIN_SCAN_ENABLED` | `.env.example` |
| AI (Anthropic/Gemini) | `ANTHROPIC_API_KEY`, `GEMINI_API_KEY`; izmaksu uzskaite admin panelī | `.env.example`, `lib/admin-costs.ts` grupa `ai` |
| Izmaksu persistēšana | Blob / meta | `lib/admin-costs-store.ts`, `app/api/admin/izmaksas/route.ts`, `app/api/admin/izmaksas/thresholds/route.ts` |

**Admin maršruti:** `/admin/izmaksas`, `/admin/iriss/izmaksas`, `/admin/kopsavilkums`, IRISS Radar / skenējumu tirgus panelis.

## Labošana

1. **Apify / tirgus:** Vercel Production → `MARKETPLACE_LOADS_ENABLED=0` (vai `off`) - tūlīt aptur manuālās ielādes (`marketplaceLoadsEnabled()`). Pēc situācijas: palielināt `MARKETPLACE_MONTHLY_USD_CAP` vai gaidīt jaunu mēnesi - **Nila lēmums**.
2. **OneAuto:** nav automātiska kill switch pasūtījumiem; apturēt **Ielasīt vēlreiz** / jaunus manuālos pirkumus adminā; skatīt `/admin/izmaksas` avotu `oneauto`.
3. **Speckr:** noņemt / tukšot `SPECKR_API_KEY` Production - ingest kļūs `not_configured` (`lib/speckr-api.ts:180`).
4. **e.csdd maksas auto:** `CSDD_PAID_AUTO_ENABLED=0`, `ECSDD_AUTO_ENABLED=0` (`lib/csdd-paid-auto-logic.ts:82-84`).
5. **AI ģenerēšana:** pagaidu apturēt ✨ masveida ģenerēšanu operatora līmenī; API atslēgas env - **Nils**.

Hard limits admin panelī: pie 100 % avotiem ar `hardDefault: true` teksts sola "ielāde apstājas" (`lib/admin-costs.ts:673`). Tirgus ielādē to īsteno `decideMarketplaceBudget` (`lib/marketplace/cost-caps.ts:126-167`).

## Ko nedrīkst

- Izslēgt `STRIPE_*` vai atmaksāt klientus "jo Apify dārgs".
- Dzēst `lib/admin-costs-store` datus, lai "nospiestu" brīdinājumu.
- Palielināt `MARKETPLACE_MAX_ITEMS_PER_PROVIDER` virs `MARKETPLACE_HARD_MAX_ITEMS` (300) - kods cap (`lib/marketplace/cost-caps.ts:18`).

## Atvērtie jautājumi

- Vai Speckr un OneAuto vienā vietā bloķē automātisko pasūtījumu sēklu? **Daļēji** - seed turpina citus avotus, bet katra integrācija atsevišķi (`lib/admin-paid-order-source-seed.ts`).
- Vai plānots centralizēts integration-env-gates modulis? **Nav repozitorijā** - NEZINĀMS.