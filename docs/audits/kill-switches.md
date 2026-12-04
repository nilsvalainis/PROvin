# Ārējo integrāciju avārijas slēdži (AUDITS 1. solis)

Inventarizācija un P1/P2 slēdžu labojumi (Marketplace, OneAuto, Speckr, Outvin). Kopīgā loģika: `lib/integration-env-gates.ts`.

## Kur skatīties visus slēdžus

| Vieta | Saturs |
| --- | --- |
| `.env.example` | Pilns env katalogs ar komentāriem (kanonis operācijām) |
| Šis fails | Audita tabula: integrācija, slēdzis, noklusējums, risks, koda enkurs |
| `lib/kill-switches-audit.test.ts` | Automatizētas pārbaudes (mock env) un `it.todo` par zināmo parādu |

`VERCEL_ENV=production` vs preview/development/test: Marketplace un vairākas maksas API izmanto **vides noklusējumu** (skat. tabulu). Joprojām atdalīt Preview atslēgas operacionāli (parāds: `it.todo` testā).

---

## Tabula

| Integrācija | Slēdzis / konfigurācija | Noklusējums (env nav) | Uzvedība izslēgtā / bez atslēgas | Preview risks | Risks | Enkurs |
| --- | --- | --- | --- | --- | --- | --- |
| Stripe Checkout / webhook | `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` | Nav klienta; `getStripe()` met kļūdu | Checkout API atgriež `stripe_config`; webhook bez secret neatpazīst | Ja Preview ir `sk_live_*`, reāla apmaksa | P3 | `lib/stripe.ts:5-9` |
| Anthropic (Claude admin) | `ANTHROPIC_API_KEY`; `AI_DEMO_ONLY=1` ierobežo uz DEMO | AI darbojas visiem pasūtījumiem, ja atslēga ir | API 4xx/klienta kļūda `missing_ai_key` | Ar atslēgu Preview tērē kredītus | P2 | `lib/admin-ai-access.ts:6-9` |
| Google Gemini (admin) | `GEMINI_API_KEY`; `AI_DEMO_ONLY` | Kā Claude | `missing_gemini_key` | Kā Claude | P2 | `lib/admin-ai-access.ts:6-9` |
| Groq (sludinājuma konteksts) | `GROQ_API_KEY` | Nav izsaukuma | Route atgriež kļūdu bez atslēgas | Ar atslēgu iespējams | P2 | `lib/admin-ai-polish-lv.ts:67-68` |
| AI feature flagi | `TECH_RISK_V2=1`, `LENGTH_RULES_V2`, `TRAINING_V2`, `ALLOW_COST_BANDS` | Izslēgti | Vecais ceļš / bez EUR joslām | Zems (tikai ja atslēgas + ieslēgts) | P3 | `lib/admin-ai-tech-pipeline-config.ts:68-76` |
| autoDNA WebAPI | `AUTODNA_API_URL` + `AUTODNA_EMAIL` + `AUTODNA_API_KEY` | Nav konfigurēts | `autodna_not_configured` (503), nav HTTP | Sandbox URL `.env.example` ieteikumā; produkcijas URL ar atslēgu Preview = maksas | P2 | `lib/autodna-config.ts:10-20` |
| OneAuto API | `ONEAUTO_API_KEY`; `ONEAUTO_ENABLED=1` (preview) | Production: ieslēgts ar atslēgu; preview: izslēgts | `getOneautoApiConfig` null | Preview ar `ONEAUTO_ENABLED=1` | P3 | `lib/oneauto-api.ts:38-43` |
| Outvin API | `OUTVIN_EMAIL`+`PASSWORD`; `OUTVIN_ENABLED=1` (preview) | Production: ieslēgts ar credentials; preview: izslēgts | `getOutvinConfig` null | Preview ar `OUTVIN_ENABLED=true` | P3 | `lib/outvin-api.ts:24-32` |
| Speckr | `SPECKR_API_KEY`; `SPECKR_ENABLED=1` (preview) | Kā OneAuto | 503 `missing_speckr_credentials` | Preview ar `SPECKR_ENABLED=1` | P3 | `lib/speckr-api.ts:29-32` |
| TheCarApi (maksas) | `THECARAPI_API_KEY` + `THECARAPI_ADMIN_ENABLED=true` / `THECARAPI_VIN_SCAN_ENABLED=true` | Pilnībā izslēgts (pat ar atslēgu) | UI `TheCarApi izslēgts`; nav tīkla | Drošs noklusējums, ja flagi nav `true` | P3 | `lib/vin-scan/thecarapi-flags.ts:26-46` |
| JoJ Copart/IAAI | `JOJ_API_KEY` | `jojApiConfigured` false | VIN SCAN: nav konfigurēts, nav kļūdas dramatikas | Ar atslēgu $0.50/lookup | P2 | `lib/vin-scan/joj-api.ts` (skat. testus) |
| CarVertical relejs | `CARVERTICAL_RELAY_URL` + `CARVERTICAL_RELAY_TOKEN` (≥16) | Relejs `null` | Status `not_configured`; **tikai** operators ar apstiprinājumu | Nav auto pirkuma; relejs + poga | P2 | `lib/carvertical-auto.ts:51-111` |
| CSDD API (relejs) | `CSDD_RELAY_URL` + `CSDD_RELAY_TOKEN` | Nav releja | `CSDD relejs nav konfigurēts`; nav crash | Ja Preview ar prod releju = reāls CSDD tunelis | P2 | `lib/csdd-tech-data.ts:217-219` |
| e.csdd relejs | `ECSDD_RELAY_*`; auto: `ECSDD_AUTO_ENABLED=1` | Auto **izslēgts**; manuāla poga ar releju | `not_configured` / start nestrādā bez URL+token | Auto izslēgts noklusējumā | P3 | `lib/ecsdd-auto.ts:40-44` |
| CSDD maksas izziņa (1,50 €) auto | `CSDD_PAID_AUTO_ENABLED=1`; B2B avārija: `CSDD_PAID_AUTO_B2B_ENABLED=0` | **Izslēgts** | Rinda neveidojas; demo/Stripe test netērē (`csddPaidAutoIsDemo`) | Ja ieslēgts + prod relejs + nav demo filtra | P1 | `lib/csdd-paid-auto-logic.ts:82-101` |
| LTAB OCTA | `LTAB_RELAY_*`; auto: `LTAB_AUTO_ENABLED=1` | Auto izslēgts | Kā e.csdd | Kā e.csdd | P3 | `lib/ltab-auto.ts:43-47` |
| mnt.ee (IG) relejs | `MNT_RELAY_URL` + `MNT_RELAY_TOKEN` | CapSolver/HTTP ceļš vai `config_missing` | Bez releja vecāks, dārgāks ceļš | Relejs = īsts mnt | P2 | `lib/vin-sources/mnt-relay.ts:52-54` |
| CapSolver / captcha | `CAPSOLVER_API_KEY` (un alternatīvas) | `hasCaptchaSolverKey` false | VIN avoti: `config_missing`, nav klusa maksājuma | Katrs CAPTCHA maksas | P2 | `lib/captcha-solver.ts:127-132` |
| Apify (mobile.de / AS24) | `MARKETPLACE_LOADS_ENABLED`; `APIFY_TOKEN`; `VERCEL_ENV` | Production tukšs slēdzis = ieslēgts; preview tukšs = **izslēgts** | `Ielāde atslēgta šajā vidē` / `loads_disabled` / `token_missing` | Preview ar `MARKETPLACE_LOADS_ENABLED=true` | P3 | `lib/marketplace/cost-caps.ts`, `lib/integration-env-gates.ts` |
| Marketplace auto cron | `MARKETPLACE_AUTO_ENABLED=false`; radars: kods `MARKETPLACE_RADAR_LOADS_ENABLED=false` | Auto atkarīgs no env; radars **hardcoded off** | 409 / skip iemesls tekstā | Auto cron ar token | P2 | `lib/marketplace/radar-pause.ts:2-3` |
| Vercel Blob | `BLOB_READ_WRITE_TOKEN` + prefiksi (`ADMIN_ORDER_DRAFT_BLOB_PREFIX`, u.c.) | FS / tmp / store disabled | Persistence brīdinājumi; nav crash | Rakstīšana Preview Blob, ja token kopīgs | P3 | `lib/admin-order-draft-store.ts` (skat. `isOrderDraftStoreEnabled`) |
| Dropbox (pasūtījumi, pavadzīmes) | `DROPBOX_*`; autoparks: `AUTOPARKS_DROPBOX=off` | Nav klienta | `isDropboxEnvConfigured` false; operācijas skip | Ar token = īsts Dropbox | P2 | `lib/dropbox-client.ts:78-80`, `lib/iriss-autoparks-files.ts:18-22` |
| SMTP (Gmail Workspace) | `SMTP_USER` + `SMTP_PASS` | `isSmtpConfigured` false | E-pasti netiek sūtīti (log/return) | Ar credentials sūta īstus vēstules | P2 | `lib/email/send-transactional.ts:54-57` |
| Telegram admin | `TELEGRAM_BOT_TOKEN` + `TELEGRAM_CHAT_ID` | Funkcija return agrīni | Bez ziņas | Zems | P3 | `lib/dealer-data-alert.ts:28-29` |
| Google Maps (IRISS loģistika) | `GOOGLE_MAPS_SERVER_KEY` / `GOOGLE_MAPS_API_KEY` | Ģeokodēšana izslēgta | Paziņojums UI; servera kvota | Ar atslēgu skaita kvotu | P2 | `lib/iriss-logistics-geocode-server.ts:33-34` |
| Admin DEMO pasūtījumi | `ADMIN_DEMO_ORDERS=0` | **Ieslēgti** | Demo slēpts admin sarakstā | Naudu netērē | P3 | `lib/admin-orders.ts:55-59` |
| BF / akcijas | `PROMO_BF_ENABLED` | Izslēgts | Parastās cenas | Zems | P3 | `lib/promo/black-friday-checkout.ts` |
| Vegvesen.no VIN SCAN | `VEGVESEN_API_KEY` | `config_missing` | Nav HTTP | Ar atslēgu maksas | P2 | `lib/vin-scan/probes-extra.ts:150-156` |
| Nummerplade API | `NUMMERPLADE_API_KEY` | Publiskais ceļš / bez API | TJEKBIL papildinājums off | Bezmaksas limits 100/d | P3 | `lib/vin-sources/nummerplade.ts:29` |
| Turnstile (B2B login) | `NEXT_PUBLIC_TURNSTILE_SITE_KEY` | Izslēgts | Nav widget | Zems | P3 | `lib/turnstile.ts` (skat. komponenti) |
| Dīlera datu cron | `ADMIN_DEALER_DATA_CRON_SECRET` / `CRON_SECRET` | Cron skip | Bez secret 401 | Ar OneAuto atslēgu + cron = maksas | P2 | `.env.example` ~445 |

---

## Kopsavilkums pa smagumiem

### P1 (atrisināts šajā PR vai jau bija droši)

1. **Apify / Marketplace** - preview bez `MARKETPLACE_LOADS_ENABLED` vairs nepiespiež Apify; UI/API: `Ielāde atslēgta šajā vidē`. Production uzvedība nemainīta.

2. **CSDD maksas auto** - `CSDD_PAID_AUTO_ENABLED` off + demo filtrs.

### P2 (uzraudzība / atvērti lēmumi)

- **AI** - nav `AI_ENABLED` master slēdža (`AI_DEMO_ONLY` tikai DEMO).
- **Stripe** - nav `STRIPE_DISABLED`, tikai atslēgas trūkums.
- **Preview env politika** - atdalīt Production atslēgas Vercel Dashboard (operacionāli).
- CSDD/e.csdd/LTAB/CarVertical releji - ja URL+token ir, tunelis darbojas.

### P3 (pietiekami slēdži / degradācija)

- TheCarApi dubultais slēdzis, Stripe “nav atslēgas = nestrādā”, TECH_RISK_V2 u.c. opt-in, SMTP/Telegram/Blob/Dropbox gracefully off.

---

## Zināmais parāds (skat. `KILL_SWITCH_KNOWN_DEBT_COUNT` testā)

`KILL_SWITCH_KNOWN_DEBT_COUNT = 3` - atlikušie `it.todo` (AI_ENABLED, Stripe disable, Preview atslēgu politika).

---

Atjaunots: AUDITS 1. solis + P1/P2 slēdži (PR #1705).