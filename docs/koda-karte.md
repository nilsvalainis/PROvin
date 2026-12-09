# PROVIN koda karte (ceļvedis aģentiem)

Sagatavots: 2026-12-03 (stāvoklis uz `origin/main` komitu `b7037e2d`).
Modelis: Gemini 4 Neon. Dokuments ir publiskajā repozitorijā - tajā nav VIN, personas datu, IP adrešu vai vides mainīgo vērtību.

## 1. Tehnoloģiju steks un galvenie saknes faili

- **Ietvars:** Next.js 15 App Router (`next@15.5.28`), React 19, TypeScript 5, Tailwind CSS 4, `next-intl` (valodas `lv`, `en`, `de`, `ru`).
- **Testi un CI:** Vitest (`npm test`), `npx tsc --noEmit`, `npx next build` (`.github/workflows/ci.yml`). Vercel būvē tikai `main` un `pakete/*` zarus (`scripts/vercel-ignore-build.sh`), un Vercel būvēs TS/ESLint pārbaude ir izslēgta, jo to dara GitHub CI (`next.config.ts`).
- **Glabātuve:** Vercel Blob (produkcijā, privāti objekti ar CAS `ifMatch`) un lokālā failu sistēma `.data/*` (izstrādē), plus Dropbox API dokumentu un pasūtījumu arhīvam (`lib/dropbox-client.ts`). Nav klasiskas SQL datubāzes - visi stāvokļi ir JSON/faili Blob vai diskā.
- **PDF dzinējs:** Servera HTML -> PDF ar Playwright + `@sparticuz/chromium` (`lib/report-pdf-server.ts`), kā arī `pdf-lib` un `pdfjs-dist` (PDF parsēšana serverī) un `tesseract.js` (VIN OCR).
- **Kritiskie saknes faili:**
  - `middleware.ts` - domēnu un valodu maršrutēšana (`provin.lv` -> `www.provin.lv/lv`, `demo.provin.lv` -> `/b2b-demo`), `/admin` un `/api/admin/*` sesiju/lomu vārti, CSRF pārbaude `/api/partner/*`, privāto saišu (`/atskaite/`, `/izvele/`, `/p/`, `/s/`, `/b/`, `/a/`) pārrakstīšana un `noindex` galvenes.
  - `next.config.ts` - drošības galvenes (CSP, HSTS), `serverExternalPackages`, `outputFileTracingIncludes` (Chromium binārie faili, fonti, pdfjs worker, tesseract dati, Dzintarzeme Auto logo), 50 MB ķermeņa limits, `/api/webhook/stripe` -> `/api/webhooks/stripe` rewrite.
  - `vercel.json` - funkciju `maxDuration` / `memory` limiti (līdz 300 s / 3008 MB) un 25 plānotie cron darbi.
  - `provin-vin-autofill.user.js` - Tampermonkey/pārlūka skripts operatoram (Adify, CheckCar, AutoDNA, CarVertical, kfzgutachten u.c. datu nodošana adminam).

---

## 2. Kur kas dzīvo (mapju karte)

| Mape / ceļš | Atbildība |
| --- | --- |
| `app/[locale]/` | Publiskā vietne (`lv`/`en`/`de`/`ru`): sākumlapa, pakalpojumi, `vin-dekoders`, `vin-koda-parbaude`, `pasutit`, `paldies`, `partneriem/*`, `blogs/*`, juridiskās lapas. |
| `app/admin/(dashboard)/` | PROVIN PRO admin panelis: pasūtījumi (`dashboard`, `orders/[sessionId]`), `pro`, `kopsavilkums`, `dilera-dati`, `vin-scan`, `atras-vertesanas`, `izsolu-arhivs`, `partneri`, `konsultacijas`, `izmaksas`, `statistika`, `pretrunu-statistika`, `agregatu-zinasanas`, `teksti`, `blogs`, `b2b-demo`, `commission-invoice`. |
| `app/admin/iriss/` | IRISS admin sistēma: `pasutijumi`, `piedavajumi`, `pavadzimes`, `autoparks`, `autoparks-v2`, `logistika`, `sludinajumi`, `scan` (Radars), `dilera-dati`, `izmaksas`, `atskaite`, `iestatijumi` (t.sk. lietotāji). |
| `app/b2b-demo/` | Izolēta B2B dīleru demo vide (`demo.provin.lv`): saraksts, pasūtījumi, izsoles, radars, lietotāji, iestatījumi. |
| `app/a/`, `app/b/`, `app/p/`, `app/s/`, `app/klienta-atskaite/`, `app/izsoles-izvele/` | Privātās tokenu saites bez publiskas indeksācijas: auto koplietošana (`/a`), Business saites (`/b`), IRISS piedāvājumi (`/p`), šoferu/klientu maršruti (`/s`), klienta atskaite (`/atskaite`), izsoļu arhīva izvēle (`/izvele`). |
| `app/api/` | ~430 Next.js maršruti: `checkout/*`, `webhooks/*`, `admin/*`, `cron/*`, `iriss/*`, `partner/*`, `b2b-demo/*`, `vin-dekoders/*`, releju atzvani (`*/relay-callback`), e-pasta/PDF iesūtnes (`carfax/pdf-inbox`, `ecsdd/pdf-inbox`, `ctr/ingest`). |
| `components/` | Publiskās un koplietojamās komponentes; `components/admin/` (~580 faili) satur PRO un IRISS admin UI; `components/b2b/`, `components/b2b-demo/`, `components/vin-decoder/`, `components/iriss-piedavajumi/`, `components/test-pricing-5/`. |
| `lib/` | Visa biznesa loģika, glabātuves, parseri, AI prompti, PDF HTML veidotāji un testi (~2700 faili saknē + apakšmapes `vin-scan/`, `vin-sources/`, `marketplace/`, `email/`, `messages/`, `unit-facts/`, `ai-eval/`, `kfzgutachten/`, `blog/`, `promo/`). |
| `relay/` | 9 patstāvīgi Hetzner servera servisi (Node/Playwright vai Python) ārējiem reģistriem, izsoļu portāliem un PDF iesūtnēm. |
| `scripts/` | CSDD VPN relejs (`csdd-relay-server.mjs`), IRISS pavadzīmju darbinieks un VPN vadība (`scripts/iriss-ttr/`), backup/restore un eval skripti, Vercel ignore skripts. |
| `messages/` | Publiskās vietnes i18n tulkojumi (`lv`, `en`, `de`, `ru`) - jāuztur paritāte. |
| `data/` | Statiskie un periodiski atjaunotie dati: `dealer-coverage-kb.json` (+ baseline), `termini-kalendars.json` u.c. |
| `docs/` | Tehniskā dokumentācija, auditi, maketi, Apps Script (`docs/apps-script/csdd-pdf-inbox.gs`), `docs/komandu-zinojumi.md`. |

---

## 3. Galvenās plūsmas

### 3.1. Pasūtījums -> Stripe -> melnraksts -> PDF -> sūtīšana

1. **Pasūtījuma izveide (Checkout):**
   - Galvenā publiskā cenu lapa / plāni: `app/api/checkout/test-pricing/route.ts` (`lib/test-pricing-plans.ts`, `lib/test-pricing-5-inline-checkout.ts`, `lib/dealer-data-consent.ts`, `lib/dealer-data-availability.ts`).
   - Klasiskais AUDITS checkout: `app/api/checkout/route.ts`.
   - Citi apmaksas ceļi: `app/api/checkout/mini-csdd/route.ts` (MINI CSDD), `app/api/checkout/upsell/route.ts` (piemaksa no dīlera datiem/MINI uz AUDITS), `app/api/client-link/checkout/route.ts` (klienta saite), `app/api/business-link/checkout/route.ts` (B2B poga), `app/api/checkout/partner/route.ts` un `topup/route.ts` (B2B partneru maks), `app/api/operator-order/route.ts` (operatora pasūtījums bez apmaksas), `app/api/admin/manual-orders/*` (manuāli pasūtījumi adminā).
   - Validācija: `lib/order-field-validation.ts` (VIN/numurzīme, e-pasts, tālrunis, sludinājuma saite).
   - Pēc apmaksas klients nonāk `app/[locale]/paldies/page.tsx` (`middleware.ts` pārķer sesijas ID `lib/thanks-session.ts` httpOnly sīkdatnē).

2. **Stripe Webhook un sākotnējā automātika:**
   - `app/api/webhooks/stripe/route.ts` (`maxDuration: 300`, alias `/api/webhook/stripe` caur `next.config.ts`).
   - Idempotence: `lib/stripe-webhook-dedupe-store.ts` (`tryBeginStripeEvent` / `completeStripeEvent` / `releaseStripeEvent`).
   - Apstrādes soļi: saglabā apmaksāto pasūtījumu (`lib/admin-orders.ts`), izveido rēķinu (`lib/invoice-storage.ts`, `lib/invoice-counter.ts`), nosūta klientam apmaksas apstiprinājumu ar rēķinu (`lib/email/send-transactional.ts`), nosūta adminam Telegram + e-pastu + Web Push (`lib/notify.ts`, `lib/admin-push.ts`), izveido Dropbox pasūtījuma mapi (`lib/order-dropbox.ts`), reģistrē Meta CAPI Purchase (`lib/meta-capi.ts`).
   - Pēc atbildes (`after()`): atrisina numurzīmi -> VIN caur CSDD (`lib/order-plate-vin-resolve.ts`), sēklē bezmaksas avotus (`lib/admin-paid-order-source-seed.ts`), ieliek rindā CSDD maksas izziņu (`lib/csdd-paid-auto.ts`), dīlera datu darbu (`lib/dealer-data-job.ts`), un palaiž automātisko VIN SCAN + bezmaksas importu (`lib/order-auto-intake.ts`, ja pietrūkst budžeta - pāradresē uz `/api/cron/order-auto-intake`). Ja sludinājuma vēsture neielādējas, atkārto caur `/api/cron/order-listing-history-retry`.

3. **Pasūtījuma melnraksts (Order Draft) un fona darbi:**
   - Darba zona adminā: `app/admin/(dashboard)/orders/[sessionId]/page.tsx`, `components/admin/AdminOrderDetailView.tsx`, `components/admin/OrderDetailWorkspace.tsx`.
   - API un glabātuve: `app/api/admin/order-draft/route.ts`, `lib/admin-order-draft-store.ts`, `lib/admin-order-draft-types.ts`, `lib/admin-order-draft-workspace-merge.ts` (trīspusēja 409 apvienošana), `lib/admin-order-edits-merge.ts`, `lib/admin-order-draft-revisions-blob.ts` (revīzijas un shrink aizsargs), `lib/admin-order-draft-block-write.ts` (servera droša bloku rakstīšana ar `expectedWorkspaceRevision`).
   - Servera fona darbi (turpinās, arī pārslēdzot lapu): `app/api/admin/bg-jobs/route.ts`, `lib/admin-bg-jobs-core.ts` (CAS stāvokļi `queued -> running -> committing -> done/error/cancelled`), `lib/admin-bg-jobs-server.ts`, `lib/admin-bg-jobs-source-ingest-server.ts` (OneAuto/ASV/Speckr), `lib/admin-bg-jobs-order-tasks-server.ts` (PDF parsēšana, CSDD, VIN SCAN foto, AI komentāri, TheCarApi, JoJ), `lib/admin-bg-jobs-flashmax-runner.ts` (FlashMax soļu ķēde), `lib/admin-bg-jobs-report-send.ts` (PDF renderis + nosūtīšana fonā).
   - AI komentāri, Copilot un Faktu pārbaude: `app/api/admin/ai/*` (avotu komentāri, nobraukums, tehniskie riski, apskates ieteikumi, kopsavilkums, cena, tulkošana, faktu pārbaude), `app/api/admin/copilot/*`, `lib/ai-admin-model-tier.ts`, `lib/ai-model-failover.ts`, `lib/source-summary-comment-format.ts`, `lib/canonical-facts-sheet.ts`, `lib/unit-facts/*`, `lib/provin-aggregate-case-rules.ts`.

4. **PDF ģenerēšana (NEAIZTIKT bez skaidra uzdevuma):**
   - Klienta HTML un sadaļas: `lib/client-report-html.ts`, `lib/client-report-i18n.ts`, `lib/pdf-dealer-timeline.ts`, `lib/pdf-dealer-service-visits.ts`, `lib/pdf-dealer-section-cover.ts`, `lib/auction-lot-cards-html.ts`, `lib/auction-history-pdf-html.ts`, `lib/cc-vin-pdf-html.ts`, `lib/csdd-bloki-pdf-html.ts`.
   - Servera PDF renderēšana ar Chromium: `lib/report-pdf-server.ts`, `app/api/admin/report-pdf/route.ts` (HTML no privāta Blob -> Chromium -> PDF Blob), `app/api/admin/report-pdf/upload/route.ts`, `app/api/admin/dealer-check/server-pdf/route.ts`, `app/api/admin/auction-archive-report/route.ts`.

5. **Nosūtīšana klientam un pēcapstrāde:**
   - AUDITS / MINI nosūtīšana: `app/api/admin/notify-report-ready/route.ts` -> `lib/notify-report-ready-handler.ts` (ar lielajiem failiem caur `app/api/admin/notify-blob-upload/route.ts`), `lib/audits-send-message.ts`.
   - Dīlera datu nosūtīšana / atmaksa: `app/api/admin/dealer-data/send-pdf/route.ts`, `app/api/admin/dealer-data/notify-email/route.ts`, `app/api/admin/dealer-data/refund/route.ts`, `lib/dealer-send-message.ts`.
   - Klienta atskaites tiešsaistes saite: `app/api/admin/client-report-link/route.ts`, `app/klienta-atskaite/[locale]/[token]/page.tsx`, `app/api/atskaite/[token]/route.ts`.
   - Izsoļu arhīva piedāvājums dīlera datu vietā: `app/api/admin/auction-archive-offer/route.ts`, `app/izsoles-izvele/[locale]/[token]/page.tsx`, `app/api/izvele/[token]/route.ts`, atgādinājums `/api/cron/auction-archive-remind`.
   - Google atsauksmes lūgums nākamajā darba dienā: `lib/review-ask.ts`, `app/api/cron/review-ask/route.ts`.

---

### 3.2. Pavadzīmes un CSDD

1. **IRISS CSDD transporta pavadzīmes:**
   - UI: `app/admin/iriss/pavadzimes/page.tsx`, API: `app/api/admin/iriss-pavadzimes/*`, `app/api/admin/iriss/waybill-requests/*`.
   - Ienākošie PDF no Dropbox (`/Pavadzīmes_IRISS`, tikai saknes PDF): `app/api/webhooks/dropbox-pavadzimes/route.ts` (`lib/dropbox-webhook-signature.ts`), `app/api/iriss/pavadzimes/sync/route.ts`, `lib/iriss-pavadzimes-dropbox.ts`, `lib/iriss-pavadzimes-list.ts`.
   - Pavadzīmju izveides rinda (Aivars / automātiskais Hetzner darbinieks): `app/api/iriss/aivars/waybill-requests/*` (`claim`, `events`, `release`, `result`, `status`), `waybill-plates/route.ts`, `ttr/route.ts` (VPN statuss un «Man vajag VPN» komanda no `app/api/admin/iriss/vpn/route.ts`).
   - Hetzner darbinieks: `scripts/iriss-ttr/` (`waybill-worker.mjs`, `waybill-driver.mjs`, `vpn-ctl.mjs`, `vpn-lease.mjs`, `csdd-sync-schedule.mjs`, `refill.js`, `save.js`, `annul.js`, `sync.js`).
   - Atgādinājumi un Dropbox atkārtota saglabāšana: `app/api/cron/iriss-waybill-reminders/route.ts`.

2. **CSDD tehniskie dati un vēsture (PROvin pasūtījumiem un VIN dekoderam):**
   - CSDD oficiālais web serviss (`ows.csdd.gov.lv:9999` privātajā VPN): `lib/csdd-tech-data.ts` -> `scripts/csdd-relay-server.mjs` (Hetzner, ports 8787, 24 h kešs) -> `app/api/admin/csdd-tech-data/route.ts`. Izmaksas/kvotu uzskaite: `lib/csdd-tech-data-counted.ts`.
   - `e.csdd.lv` apskašu/nobraukuma uzziņa (Smart-ID sesija serverī): `relay/provin-ecsdd/` (ports 8790) <-> `app/api/admin/ecsdd/*` un `app/api/ecsdd/relay-callback/route.ts`, `lib/ecsdd-auto.ts`.
   - Maksas CSDD izziņa (SMS + e-pasta PDF iesūtne): `app/api/admin/ecsdd/paid/*`, `app/api/ecsdd/paid-sms/route.ts`, `app/api/ecsdd/pdf-inbox/route.ts` (saņem no Apps Script `docs/apps-script/csdd-pdf-inbox.gs`), `app/api/cron/csdd-paid-auto/route.ts`, `lib/csdd-paid-auto.ts`.
   - CSDD parseri un PDF bloki: `lib/csdd-bloki.ts`, `lib/csdd-paste-parse.ts`, `lib/csdd-extended-parse.ts`, `lib/csdd-pdf-ingest.ts`, `lib/csdd-ta-defects-i18n.ts`.
   - LTAB OCTA negadījumi (tikai LV numurzīmei pēc CSDD): `relay/provin-ltab/` (ports 8791) <-> `app/api/admin/ltab/*` un `app/api/ltab/relay-callback/route.ts`.

---

### 3.3. Dīlera dati

- **Admin lapas:** `app/admin/(dashboard)/dilera-dati/page.tsx` (PRO dīlera datu platforma / `dealer-check`), `app/admin/iriss/dilera-dati/page.tsx`, kā arī pasūtījuma darba zonas dīlera bloks.
- **Automātiskā ielase pēc apmaksas un pārstartēšana:** `app/api/admin/dealer-data/route.ts`, `lib/dealer-data-job.ts`, `lib/dealer-data-job-store.ts`, `lib/dealer-data-job-types.ts`. Neizpildītos / `202` / `retry_wait` darbus ik 5 min izslauka `app/api/cron/dealer-data-sweep/route.ts`.
- **Ārējie OEM / dīlera avoti:**
  - **One Auto API** (OEM build sheet, servisa vēsture, OE Service Schedule, ASV VHR): `app/api/admin/sources/oneautoapi/route.ts`, `app/api/admin/sources/asv/route.ts`, `lib/oneauto-manual-ingest.ts`, `lib/oneauto-ingest-apply.ts`.
  - **Outvin API:** `app/api/admin/outvin/{capabilities,history,purchase}/route.ts`.
  - **Speckr API** (komplektācija): `app/api/admin/sources/speckr/route.ts`, `lib/speckr-manual-ingest.ts`.
  - **CheckThisReg** (Nils pērk manuāli, sistēma automātiski ielasa PDF no Gmail): `relay/provin-ctr-inbox/ctr_inbox.py` -> `app/api/ctr/ingest/route.ts` -> `lib/checkthisreg-ingest.ts`, `lib/checkthisreg-pdf-parse.ts` (Renault, BMW, VW grupa); uzdevuma kartīte adminā `app/api/admin/dealer-data/checkthisreg/route.ts`, `lib/checkthisreg-task.ts`.
  - **Manuālā PDF/teksta ielāde (`auto_records`):** `lib/auto-records-pdf-parse.ts`, `lib/auto-records-paste-parse.ts`, `lib/auto-records-service-works.ts`.
- **Dīlera datu pārbaudes platforma (`dealer-check`):** `app/api/admin/dealer-check/{route,pdf,server-pdf,deliver}.ts`, `lib/dealer-check*.ts` (ātra atsevišķa pārbaude, servera PDF, piegāde un saikne ar Autoparks/STOCK).
- **Pārklājuma zināšanu bāze un prognoze:** `data/dealer-coverage-kb.json`, `lib/dealer-coverage-kb*.ts`, `app/api/admin/dealer-coverage-kb/route.ts`, `app/api/admin/dealer-forecast/route.ts`, ikmēneša pārrēķins `app/api/cron/dealer-coverage-refresh/route.ts`.
- **Signāli un piegāde/atmaksa:** `lib/dealer-signals.ts`, `lib/dealer-pdf-extra.ts`, `app/api/admin/dealer-data/{send-pdf,notify-email,refund,refund/preview}/route.ts`.

---

### 3.4. IRISS admin un B2B Demo

- **Autentifikācija un lomas:** `lib/admin-auth.ts`, `lib/admin-session-token.ts`, `lib/staff-auth.ts`, `lib/staff-roles.ts`, `lib/staff-session-token.ts` (galvenais admins + darbinieki ar sekciju atļaujām un uzaicinājuma saitēm `app/admin/uzaicinajums/[token]/page.tsx`).
- **IRISS sadaļas (`/admin/iriss/*`):**
  - **Pasūtījumi** (`/admin/iriss/pasutijumi`, `app/api/admin/iriss-pasutijumi/*`, `lib/iriss-pasutijumi-*`): klientu auto meklēšanas pasūtījumi, kritēriji, izsoļu saites, Google Contacts sinhronizācija (`app/api/admin/google-contacts/oauth/*`), Dzintarzeme tāmes/dokumenti, piedāvājumu piesaiste.
  - **Piedāvājumi** (`/admin/iriss/piedavajumi`, `app/api/admin/iriss-piedavajumi/*`, `app/api/admin/iriss-offer-seed/*`): auto piedāvājumu izveide ar fotogrāfijām, drukas PDF un publisku klienta apstiprināšanas lapu `app/p/[token]/page.tsx` (`app/api/iriss-offer-link/respond/route.ts`, `app/api/iriss-piedavajums/respond/route.ts`). Termiņu push: `/api/cron/iriss-offer-deadlines`.
  - **Loģistika** (`/admin/iriss/logistika`, `app/api/admin/iriss-logistics/*`, `app/api/admin/iriss/logistika/*`, `app/api/iriss/logistics/{cars,documents}/route.ts`): kravu plānošana, maršruti, Google Maps + Geocoding ar bezmaksas kvotas skaitītāju (`maps-usage`), dokumenti (Auto1 invoice/pickup), šoferu un klientu koplietošanas saites `app/s/[token]` un `app/s/marsruts/[token]`.
  - **SCAN / Radars** (`/admin/iriss/scan`, `app/api/admin/iriss-scan/*`, `lib/iriss-scan-*`): izsoļu un tirgus meklēšanas profili bez piesaistes klientam.
  - **Pavadzīmes, Autoparks, Sludinājumi** (sk. sadaļas 3.2, 3.5, 3.6).
  - **Izmaksas, Atskaite, Iestatījumi** (`/admin/iriss/{izmaksas,atskaite,iestatijumi}`): ikmēneša atskaites, darbinieku pārvaldība (`app/api/admin/staff/users/*`), komisijas rēķini (`/admin/commission-invoice`).
- **B2B Demo (`demo.provin.lv` -> `/b2b-demo`):** `app/b2b-demo/*`, `app/api/b2b-demo/*`, platformas pārvaldība `app/admin/(dashboard)/b2b-demo` un `app/api/admin/b2b-demo/*`. Atsevišķa sesija un šifrēts izsoļu `sessionBlob` (bez Stripe un bez PROVIN atskaitēm).

---

### 3.5. Autoparks

- **Divas paaudzes vienā glabātuvē:**
  - Klasiskais skats: `app/admin/iriss/autoparks/page.tsx` un `app/api/admin/iriss-logistics/autoparks/*` (`lib/iriss-autoparks-store.ts`).
  - **Autoparks v2 (aktīvais modulārais skats):** `app/admin/iriss/autoparks-v2/page.tsx`, `[id]/page.tsx`, `[id]/cenu-lapa/page.tsx`, `[id]/servisa-lapa/page.tsx`, `cela-bez-logistikas/page.tsx`, API: `app/api/admin/iriss-autoparks-v2/*` (`pamatdati`, `iegade`, `serviss` ar AI rēķinu parsēšanu, `izdevumi`, `cenu-lapa`, `vesture`, `cela-bez-logistikas`).
  - Glabātuve un loģika: `lib/iriss-autoparks-v2-*.ts` apvieno v1 bāzes sarakstu ar v2 paplašinātajiem datiem un loģistikas pasūtījumiem (`lib/iriss-autoparks-transit.ts`, dublikātu aizsargs pēc VIN).
- **Dropbox `/STOCK` integrācija:** faili un foto tiek glabāti Dropbox `/STOCK` (IRISS) un `/SIA DZINTARZEME AUTO/STOCK` (DZA) caur `lib/iriss-autoparks-dropbox-sync.ts`, `lib/iriss-autoparks-dropbox-path.ts` un `lib/iriss-autoparks-v2-iegade-dropbox.ts` (avārijas slēdzis `AUTOPARKS_DROPBOX=off` atgriež uz Blob).
- **CSDD tirdzniecības reģistra sinhronizācija:**
  - Hetzner `relay/csdd-registrs/` katru dienu tikai lasa `ows.csdd.gov.lv:7775` pieņemtos auto (IRISS + DZA) un sūta JSON uz `POST /api/iriss/csdd-registrs`.
  - Papildus `app/api/cron/iriss-autoparks-registrs/route.ts` reizi dienā pārbauda Dropbox reģistra JSON un atjauno Autoparka kartītes pēc VIN (`lib/iriss-autoparks-registry-apply.ts`).

---

### 3.6. Sludinājumi (izsoles un tirgus portāli)

1. **Izsoļu sludinājumu agregators (`/admin/iriss/sludinajumi`):**
   - UI: `app/admin/iriss/sludinajumi/page.tsx`, API: `app/api/admin/iriss-listings/*` (`sync-now`, `dismiss`, `gone`, `marks`, `match-status`, `damage-translate`, `photos-zip`, `vin-ocr`, `login`, `session-health`, `search-costs`).
   - Loģika: `lib/iriss-listings-sync.ts` nolasa aktīvo IRISS pasūtījumu meklēšanas filtrus:
     - **Autobid** (`lib/iriss-listings-autobid-fetch.ts`) un **eCarsTrade** (`lib/iriss-listings-ecarstrade-fetch.ts` caur `future_api.php`) lasa tieši no Vercel vai pēc izvēles caur releju (`IRISS_LISTINGS_AUTOBID_VIA_RELAY`, `IRISS_LISTINGS_ECARSTRADE_VIA_RELAY`).
     - **Openlane** un **Auto1** (un eCarsTrade cenas aiz Cloudflare) iet caur Hetzner pārlūka releju `relay/provin-listings/` (`lib/iriss-listings-relay.ts`).
   - Auto1 VIN izvilkšana no fotogrāfijām: `app/api/admin/iriss-listings/vin-ocr/route.ts` (`tesseract.js`, slēdzis `IRISS_LISTINGS_VIN_OCR`).
   - Plānotā sinhronizācija partijās (300 s budžets): `app/api/cron/iriss-listings-daily-sync/route.ts`.

2. **Tirgus portāli (mobile.de un AutoScout24 caur Apify):**
   - API: `app/api/admin/iriss-marketplace/{estimate,load,status,usage}/route.ts`, loģika: `lib/marketplace/*` (~45 faili, Apify adapteri, Carapis rezerve, Akamai aizsardzība, USD mēneša un vienas palaišanas griesti).
   - Cron: `app/api/cron/iriss-marketplace-auto/route.ts` (periodiska pasūtījumu ielāde) un `app/api/cron/iriss-marketplace-ttl/route.ts` (vecu rezultātu tīrīšana).

3. **Sludinājumu cenu vēsture (PRO pasūtījumiem):**
   - `app/api/admin/scrape-listing/route.ts`, `app/api/admin/adify-history/route.ts`, `lib/adify-listing-history*.ts`, `lib/listing-history-relay.ts` (HTTP releji -> Jina Reader -> Hetzner `provin-listings` `/listings/page`, vai operatora pārlūka userscript).

---

### 3.7. VIN dekoders, VIN SCAN un VIN atmiņa

1. **Publiskais VIN dekoders:**
   - Lapa: `app/[locale]/vin-dekoders/page.tsx`, komponentes: `components/vin-decoder/*`, API: `app/api/vin-dekoders/route.ts` un `event/route.ts`.
   - **VIN plūsma (bez maksas, CSDD nezvana):** lokālais WMI dekods (`lib/vin-decode.ts`), modeļa noteikšana no ražotāja kodiem (`lib/vin-model-codes.ts`) + pašmācības tabula (`lib/vin-model-learn-store.ts`), NHTSA vPIC Ziemeļamerikas VIN (`lib/free-vin-details.ts`), plus novērojumu skaits VIN atmiņā (`lib/vin-memory-store.ts`, tikai skaitlis bez datiem).
   - **LV numurzīmes plūsma:** CSDD tehniskie dati (`lib/csdd-tech-data-counted.ts`) ar maskētu VIN (`lib/vin-dekoders-plate.ts`), 6 h atmiņas kešu un dienas/mēneša kvotas aizsargu (`decoderCsddBlocked`).

2. **Admin VIN SCAN (ārējo avotu pārbaude):**
   - Lapa: `app/admin/(dashboard)/vin-scan/page.tsx`, API: `app/api/admin/vin-scan/{route,history,camera-ocr,smartid,traficom}.ts`, `app/api/admin/order-vin-scan/route.ts`, `app/api/admin/vin-sources/fetch/route.ts`.
   - Moduļi: `lib/vin-scan/` (~227 faili) un `lib/vin-sources/` (~43 faili) - valstu reģistri un ārējie avoti: CSDD/e.csdd/LTAB (LV), `mnt.ee` + `lkf.ee` (EE), `tjekbil.dk` + `nummerplade.net` (DK), `car.info` / Transportstyrelsen (SE), `vegvesen.no` (NO), Traficom (FI), RDW (NL), `kfzgutachten.at` (AT), CZ policija, NHTSA/NICB (US), kā arī maksas izsoļu/vēstures avoti (TheCarApi EU, JoJ API US/CA, AutoDNA, CarVertical, CARFAX, CheckCar.vin).
   - Ikdienas uzraudzība: `app/api/cron/vin-scan-canary/route.ts` (`lib/vin-scan/canary.ts`).

3. **VIN atmiņa (`vin_memory`) un pašmācība:**
   - `app/api/admin/vin-memory/route.ts`, `app/api/admin/vin-memory-archive/route.ts`, `lib/vin-memory*.ts`, `lib/vin-model-learn.ts`.
   - Papildināšana fonā: `vin-memory-sync` (ik dienu no izsolēm un pasūtījumiem), `vin-memory-auction-ingest` + `vin-memory-lot-vins` (Autobid/Openlane masveida savākšana), `vin-model-learn` (svētdienās atjauno `vin_memory/_learned.json`).

---

### 3.8. Releji (Hetzner serveris un pārlūka skripts)

Visi Hetzner HTTP releji klausās uz `127.0.0.1` aiz Caddy reversā proksija (`csdd-relay.provin.lv`) ar Bearer tokenu autorizāciju; paroles, personas kodi un sesiju profili glabājas tikai servera `/etc/*.env` un `/var/lib/*` failos (nekad repo vai Vercel).

| Serviss (ceļš repo) | Lokālais ports / taimeris | Caddy ceļš | Mērķis un atzvans uz PROVIN |
| --- | --- | --- | --- |
| `scripts/csdd-relay-server.mjs` | `127.0.0.1:8787` | `/csdd/*` | CSDD privātā VPN web servisa (`ows.csdd.gov.lv:9999`) HTTP relejs ar 24 h kešu un rate limit. |
| `relay/provin-mnt/` | `127.0.0.1:8788` | `/mnt/*` | Igaunijas `eteenindus.mnt.ee` pārlūka relejs (Chrome/Xvfb, 24 h kešs; `split-proxy.mjs` apturēts). |
| `relay/provin-listings/` | `127.0.0.1:8789` | `/listings/*` | IRISS izsoļu pārlūka relejs (Openlane, Auto1, Autobid, eCarsTrade) + VIN SCAN lapas (`/listings/page`), noVNC attālinātā pieteikšanās, `/lot-vins`. |
| `relay/provin-ecsdd/` | `127.0.0.1:8790` | `/ecsdd/*` | `e.csdd.lv` `tadati` uzziņas un maksas sesija ar Smart-ID (VISS SSO) -> atzvans `POST /api/ecsdd/relay-callback`. |
| `relay/provin-ltab/` | `127.0.0.1:8791` | `/ltab/*` | LTAB OCTA negadījumu izziņa (tikai LV numurzīme, Smart-ID, PDF) -> atzvans `POST /api/ltab/relay-callback`. |
| `relay/provin-carvertical/` | `127.0.0.1:8792` | `/carvertical/*` | CarVertical kredītu pirkums fonā un arhīva foto -> atzvans `POST /api/carvertical/relay-callback` (e-pasta kods caur `POST /api/carvertical/login-code`). |
| `relay/provin-autodna/` | `127.0.0.1:8793` | `/autodna/*` | AutoDNA kredītu pirkums fonā (ar bezmaksas priekšpārbaudes aizsargu) un arhīva foto -> atzvans `POST /api/autodna/relay-callback`. |
| `relay/provin-traficom/` | `127.0.0.1:8794` | `/traficom/*` | Somijas Traficom bezmaksas reģistra dati + PDF (eIDAS / eParaksts Mobile, 7 d kešs, maksas lapu sargs) -> atzvans `POST /api/traficom/relay-callback`. |
| `relay/csdd-registrs/` | systemd taimeris (09:30+ Rīga) | Nav (izejošs) | Tikai lasa CSDD tirdzniecības reģistru (`ows.csdd.gov.lv:7775`, IRISS + DZA) -> `POST /api/iriss/csdd-registrs`. |
| `relay/provin-ctr-inbox/` | systemd taimeris (ik 10 min) | Nav (izejošs) | Lasa CheckThisReg e-pastus (IMAP + 1Password), lejupielādē PDF (nekad nepērk) -> `POST /api/ctr/ingest`. |
| `scripts/iriss-ttr/` | `127.0.0.1:9333` / `9334` | Nav (izejošs) | IRISS CSDD pavadzīmju darbinieks (`iriss-waybill-worker`) + VPN lease vadība (`iriss-vpn-ctl`), strādā ar `/api/iriss/aivars/*`. |

Papildus ārpus Hetzner:
- `docs/apps-script/csdd-pdf-inbox.gs` - Google Apps Script pastkastes apstrāde (CSDD maksas PDF -> `/api/ecsdd/pdf-inbox`, CARFAX PDF -> `/api/carfax/pdf-inbox`, CarVertical pieteikšanās kodi -> `/api/carvertical/login-code`).
- `provin-vin-autofill.user.js` - operatora pārlūka userscript vietnēm, kas bloķē servera IP (Adify, CheckCar, kfzgutachten u.c.).

---

## 4. Kritiskie faili (augsta riska punkti)

- **Drošība un piekļuve:** `middleware.ts`, `lib/admin-api-gate.ts`, `lib/admin-auth.ts`, `lib/admin-session-token.ts`, `lib/staff-roles.ts`, `lib/staff-auth.ts`, `lib/csp.ts`.
- **Maksājumi un rēķini:** `app/api/webhooks/stripe/route.ts`, `app/api/checkout/test-pricing/route.ts`, `app/api/checkout/route.ts`, `lib/stripe-webhook-dedupe-store.ts`, `lib/invoice-counter.ts`, `lib/invoice-storage.ts`, `lib/company.ts`.
- **Datu noturība un paralēlie labojumi:** `lib/admin-order-draft-store.ts`, `lib/admin-order-draft-workspace-merge.ts`, `lib/admin-order-edits-merge.ts`, `lib/admin-order-draft-block-write-core.ts`, `lib/admin-bg-jobs-core.ts`, `lib/conditional-write.ts`.
- **PDF izkārtojums un renderis (neaiztikt bez atļaujas):** `lib/client-report-html.ts`, `lib/report-pdf-server.ts`, `lib/pdf-dealer-timeline.ts`, `lib/pdf-dealer-service-visits.ts`, `lib/auction-lot-cards-html.ts`, `lib/cc-vin-pdf-html.ts`.
- **AI noteikumu kanoni un aizsargi:** `lib/source-summary-comment-format.ts`, `lib/ai-expert-field-guards.ts`, `lib/provin-aggregate-case-rules.ts`, `lib/canonical-facts-sheet.ts`, `lib/unit-facts/ai-check.ts`.
- **Būve un izvietošana:** `next.config.ts`, `vercel.json`, `scripts/vercel-ignore-build.sh`, `.github/workflows/ci.yml`.
- **Releju pirkumu / rakstīšanas aizsargi:** `relay/csdd-registrs/lib/readonly-guard.mjs`, `relay/provin-autodna/lib/dna-precheck.mjs`, `relay/provin-traficom/lib/traficom-page.mjs`, `relay/provin-ctr-inbox/ctr_inbox.py`.

---

## 5. Vides mainīgie (tikai nosaukumi, bez vērtībām)

### 5.1. Vietne, juridiskie rekvizīti un analītika
- `NEXT_PUBLIC_SITE_URL`, `NEXT_PUBLIC_CONTACT_EMAIL`, `NEXT_PUBLIC_WHATSAPP_URL`, `NEXT_PUBLIC_GOOGLE_REVIEWS_URL`
- `NEXT_PUBLIC_COMPANY_PUBLIC_BRAND`, `NEXT_PUBLIC_COMPANY_LEGAL_NAME`, `NEXT_PUBLIC_COMPANY_REG_NO`, `NEXT_PUBLIC_COMPANY_LEGAL_ADDRESS`, `NEXT_PUBLIC_INVOICE_PVN_DISCLAIMER`
- `IRISS_PDF_SUPPLIER_LINES_JSON`, `B2B_INVOICE_PVN_NOTE`, `B2B_INVOICE_SELLER_NAME`, `B2B_INVOICE_SELLER_REG`, `B2B_INVOICE_SELLER_ADDRESS`, `B2B_INVOICE_SELLER_BANK`
- `NEXT_PUBLIC_IRISS_TIKTOK_URL`, `NEXT_PUBLIC_IRISS_YOUTUBE_URL`, `NEXT_PUBLIC_IRISS_INSTAGRAM_URL`
- `NEXT_PUBLIC_PROVIN_SELECT_PUBLIC`, `NEXT_PUBLIC_PROVIN_AUDITS_STANDALONE_PUBLIC`, `NEXT_PUBLIC_DEALER_COVERAGE_HINT`, `NEXT_PUBLIC_TURNSTILE_SITE_KEY`
- `NEXT_PUBLIC_GA_MEASUREMENT_ID`, `NEXT_PUBLIC_GADS_PURCHASE_LABEL`, `NEXT_PUBLIC_TIKTOK_PIXEL_ID`, `NEXT_PUBLIC_META_PIXEL_ID`, `META_CAPI_ACCESS_TOKEN`, `META_CAPI_TEST_EVENT_CODE`
- `NEXT_PUBLIC_ANALYTICS_DASHBOARD_URL`, `NEXT_PUBLIC_ANALYTICS_EMBED_URL`

### 5.2. Autentifikācija, lomas, B2B un slepenie maršruti
- `ADMIN_SECRET`, `ADMIN_USERNAME`, `ADMIN_PASSWORD`, `ADMIN_DISPLAY_NAME`, `ADMIN_DEMO_ORDERS`
- `THANKS_SESSION_SECRET`, `OPERATOR_ORDER_SECRET`
- `B2B_PARTNER_SESSION_SECRET`, `B2B_PARTNER_SEED_CREDITS`
- `B2B_DEMO_SESSION_SECRET`, `B2B_DEMO_TENANT_WRAP_SECRET`, `B2B_DEMO_ADMIN_SECRET`, `B2B_DEMO_SEED_EMAIL`, `B2B_DEMO_SEED_PASSWORD`, `B2B_DEMO_SEED_COMPANY`, `B2B_DEMO_PREVIEW_SEED`
- `IRISS_AUTOPARKS_V2_STAFF`, `REPORT_RECIPIENT_BLOCKLIST`

### 5.3. Stripe un maksājumi
- `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `STRIPE_PRICE_MINI`, `STRIPE_PRICE_PLUS`, `STRIPE_PRICE_PREMIUM`
- `PROMO_BF_ENABLED` (akcijas slēdzis, ja aktīvs)

### 5.4. Glabātuve (Vercel Blob, lokālā FS, Dropbox, Redis, Backup)
- `BLOB_READ_WRITE_TOKEN`
- `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` (vai `KV_REST_API_URL`, `KV_REST_API_TOKEN`)
- `ADMIN_ORDER_DRAFT_DIR`, `ADMIN_ORDER_DRAFT_BLOB_PREFIX`, `ADMIN_ORDER_DRAFT_CACHE_TTL_MS`, `ADMIN_WORKSPACE_VERIFY_PERSIST`
- `ADMIN_BG_JOBS`, `ADMIN_BG_JOBS_DIR`, `ADMIN_COPILOT_CHAT_DIR`, `ADMIN_COPILOT_CHAT_BLOB_PREFIX`
- `ADMIN_CONSULTATION_DRAFT_DIR`, `CONSULTATION_RECOVERY_EMAIL`, `CONSULTATION_RECOVERY_PHONE`
- `ADMIN_DRAFT_BACKUP_FS_ROOT`, `ADMIN_DRAFT_BACKUP_FS_RETENTION`, `ADMIN_DRAFT_DAILY_BACKUP_TO_BLOB`, `ADMIN_DRAFT_DAILY_BACKUP_BLOB_PREFIX`, `ADMIN_DRAFT_DAILY_BACKUP_INCLUDE_ORDER_BLOB`, `ADMIN_DRAFT_DAILY_BACKUP_INCLUDE_IRISS_BLOB`
- `DROPBOX_ACCESS_TOKEN`, `DROPBOX_REFRESH_TOKEN`, `DROPBOX_APP_KEY`, `DROPBOX_APP_SECRET`, `DROPBOX_PAVADZIMES_PATH`, `DROPBOX_CSDD_REGISTRS_PATH`, `PROV_ORDERS_DROPBOX_ROOT`
- `AUTOPARKS_DROPBOX`, `AUTOPARKS_DROPBOX_ROOT`, `AUTOPARKS_DROPBOX_DZA_ROOT`
- `PAVADZIMES_SYNC_SECRET`
- `ADMIN_STRIPE_DETAIL_CACHE_TTL_MS`, `ADMIN_STRIPE_INDEX_HARD_TTL_MS`, `ADMIN_STRIPE_INDEX_SOFT_TTL_MS`, `ADMIN_STRIPE_PAID_LIST_CACHE_TTL_MS`

### 5.5. E-pasts (SMTP), paziņojumi (Push / Telegram) un Google
- `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM`, `SMTP_FROM_B2B`, `SMTP_REPLY_TO`
- `ADMIN_NOTIFY_EMAIL`, `MORNING_SUMMARY_TO`, `REVIEW_ASK_AUTO_DISABLED`
- `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID`
- `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`
- `GOOGLE_CONTACTS_CLIENT_ID`, `GOOGLE_CONTACTS_CLIENT_SECRET`, `GOOGLE_CONTACTS_REFRESH_TOKEN`
- `GOOGLE_MAPS_API_KEY`, `GOOGLE_MAPS_SERVER_KEY`, `GOOGLE_MAPS_GEOCODING_API_KEY`, `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY`

### 5.6. AI modeļi, Copilot un kvalitātes karogi
- `ANTHROPIC_API_KEY`, `ANTHROPIC_ADMIN_API_KEY`, `GEMINI_API_KEY`, `GROQ_API_KEY`
- `VENDOR_PDF_PRIMARY`, `COPILOT_MODEL`, `COPILOT_MONTHLY_USD_CAP`, `AI_DEMO_ONLY`
- `AI_HISTORICAL_REPORTS`, `AI_HISTORICAL_REPORTS_CACHE_TTL_MS`, `AI_HISTORICAL_REPORTS_MAX_DRAFTS`, `AI_HISTORICAL_REPORTS_MAX_MATCHES`, `AI_HISTORICAL_REPORTS_MIN_SCORE`
- `TRAINING_V2`, `NEXT_PUBLIC_TRAINING_V2`, `LENGTH_RULES_V2`, `TECH_RISK_V2`, `PROVIN_AUTO_SOURCES_COMPARISON`, `ALLOW_COST_BANDS`, `UNIT_FACT_CHECK_AI`

### 5.7. Dīlera, vēstures, izsoļu un reģistru API
- `ONEAUTO_API_KEY`, `ONEAUTO_API_BASE_URL`, `ONEAUTO_ASV_VHR_LITE_PATH`, `ONEAUTO_ASV_VHR_PATH`, `ONEAUTO_DAILY_ALERT_EUR`
- `OUTVIN_EMAIL`, `OUTVIN_PASSWORD`, `OUTVIN_BASE_URL`
- `SPECKR_API_KEY`
- `AUTODNA_API_URL`, `AUTODNA_EMAIL`, `AUTODNA_API_KEY`, `FIXIE_URL`
- `THECARAPI_API_KEY`, `THECARAPI_BASE_URL`, `THECARAPI_ADMIN_ENABLED`, `THECARAPI_VIN_SCAN_ENABLED`
- `JOJ_API_KEY`, `JOJ_API_BASE_URL`
- `VEGVESEN_API_KEY`, `NUMMERPLADE_API_KEY`, `BILUPPGIFTER_API_KEY`
- `DEALER_DATA_JOB_DIR`, `DEALER_DATA_JOB_BLOB_PREFIX`, `DEALER_CHECK_DIR`, `DEALER_CHECK_BLOB_PREFIX`
- `VIN_SCAN_DIR`, `VIN_SCAN_BLOB_PREFIX`, `VIN_SCAN_HEALTH`, `VIN_SOURCES_BROWSER`, `VIN_MEMORY_LOT_VIN_BATCH`, `LISTING_PEEK_QUEUE_LIMIT`

### 5.8. CAPTCHA, proksiji un sludinājumu vēsture
- `CAPSOLVER_API_KEY`, `CAPSOLVER_PROXY`, `CAPSOLVER_FORCE_PROXY`, `CAPSOLVER_MNT_V3_M1`
- `ANTICAPTCHA_API_KEY`, `TWOCAPTCHA_API_KEY`, `CAPMONSTER_API_KEY`, `CAPTCHA_BUDGET_FILE`
- `ADIFY_PROXY_URL`, `LISTING_HISTORY_RELAY_URLS`, `LISTING_HISTORY_RELAY_TOKEN`, `JINA_API_KEY`

### 5.9. Vercel <-> Releju savienojumi un releju servera mainīgie
- **Vercel pusē:**
  - `CSDD_RELAY_URL`, `CSDD_RELAY_TOKEN`, `CSDD_PDF_INBOX_TOKEN`, `CSDD_PAID_AUTO_ENABLED`, `CSDD_PAID_AUTO_B2B_ENABLED`, `CSDD_PAID_AUTO_DAILY_MAX`
  - `MNT_RELAY_URL`, `MNT_RELAY_TOKEN`, `MNT_RELAY_TIMEOUT_MS`
  - `LTAB_RELAY_URL`, `LTAB_RELAY_TOKEN`, `LTAB_AUTO_ENABLED`
  - `ECSDD_RELAY_URL`, `ECSDD_RELAY_TOKEN`, `ECSDD_AUTO_ENABLED`, `ECSDD_SMS_TRIGGER_EMAIL`
  - `AUTODNA_RELAY_URL`, `AUTODNA_RELAY_TOKEN`, `CARVERTICAL_RELAY_URL`, `CARVERTICAL_RELAY_TOKEN`
  - `TRAFICOM_RELAY_URL`, `TRAFICOM_RELAY_TOKEN`
  - `IRISS_LISTINGS_RELAY_URL`, `IRISS_LISTINGS_RELAY_TOKEN`, `IRISS_LISTINGS_RELAY_TIMEOUT_MS`, `IRISS_LISTINGS_RELAY_MAX_PAGES`
  - `IRISS_AIVARS_API_TOKEN`, `IRISS_AIVARS_WAKE_URL`, `IRISS_AIVARS_WAKE_TOKEN`, `IRISS_WAYBILL_AUTO`
  - `IRISS_LOGISTICS_UPLOAD_TOKEN`, `CTR_INGEST_TOKEN`
- **Tikai Hetzner serverī (`/etc/*.env`, nekad Vercel vai repo):**
  - CSDD relejs: `CSDD_WS_USER`, `CSDD_WS_PASSWORD`, `CSDD_BASE_URL`, `CSDD_RELAY_HOST`, `CSDD_RELAY_PORT`, `CSDD_CACHE_TTL_MS`, `CSDD_MAX_PER_MINUTE`
  - `provin-mnt`: `MNT_HOST`, `MNT_PORT`, `MNT_CHANNEL`, `MNT_HEADLESS`, `MNT_PROFILE_DIR`, `MNT_CACHE_DIR`, `MNT_TIMEOUT_MS`, `MNT_CONCURRENCY`, `MNT_MAX_QUEUE`, `MNT_CACHE_TTL_MS`, `MNT_RECYCLE_AFTER`, `MNT_ROTATE_AFTER`, `MNT_NATIVE_ATTEMPTS`, `MNT_BROWSER_PROXY`, `MNT_TWOCAPTCHA_FALLBACK`, `MNT_TWOCAPTCHA_DAILY_MAX`
  - `provin-listings`: `LISTINGS_RELAY_HOST`, `LISTINGS_RELAY_PORT`, `LISTINGS_RELAY_TOKEN`, `LISTINGS_PROFILES_DIR`, `LISTINGS_STATE_FILE`, `LISTINGS_CHROME_CHANNEL`, `LISTINGS_CHROME_EXECUTABLE`, `LISTINGS_HEADLESS`, `LISTINGS_LOCALE`, `LISTINGS_TIMEZONE`, `LISTINGS_USER_AGENT`, `LISTINGS_MAX_PAGES`, `LISTINGS_MAX_FETCHES_PER_DAY`, `LISTINGS_ET_DETAIL_PRICE_MAX`, `LISTINGS_ET_DETAIL_BUDGET_MS`, `LISTINGS_VINSCAN_MAX_FETCHES_PER_DAY`, `LISTINGS_VINSCAN_CONCURRENCY`, `LISTINGS_LOTVIN_MAX_PER_DAY`, `LISTINGS_MAX_QUEUE`, `LISTINGS_MANUAL_LOGIN_MINUTES`, `LISTINGS_FETCH_BACKOFF_MIN`, `LISTINGS_NOVNC_PORT`, `LISTINGS_NOVNC_WEB`, `LISTINGS_X11VNC_PORT`, `OPENLANE_USER`, `OPENLANE_PASS`, `OPENLANE_ALLOW_PUBLIC_FALLBACK`, `OPENLANE_PROBE_URL`, `OPENLANE_DETAIL_URL_TEMPLATE`, `OPENLANE_LOGGED_IN_TEXT`, `AUTO1_PROBE_URL`, `AUTO1_LIST_API_RE`, `AUTO1_DETAIL_URL_TEMPLATE`, `AUTOBID_USER`, `AUTOBID_PASS`, `AUTOBID_LOGIN_URL`, `AUTOBID_PROBE_URL`, `AUTOBID_LOGGED_IN_TEXT`, `AUTOBID_USER_SELECTOR`, `AUTOBID_PASS_SELECTOR`, `AUTOBID_SUBMIT_SELECTOR`, `ECARSTRADE_USER`, `ECARSTRADE_PASS`, `ECARSTRADE_LOGIN_URL`, `ECARSTRADE_PROBE_URL`, `ECARSTRADE_LOGGED_IN_TEXT`, `ECARSTRADE_WARMUP_PATH`, `CARFAX_CAPTCHA_SOLVER`, `BIDCARS_CAPTCHA_SOLVER`, `ADIFY_CAPTCHA_SOLVER`, `CARFAX_CAPTCHA_DAILY_MAX`, `BIDCARS_CAPTCHA_DAILY_MAX`, `ADIFY_CAPTCHA_DAILY_MAX`, `CAPTCHA_DAILY_USD_CAP`
  - `provin-ecsdd`: `SMARTID_PERSONAL_CODE`, `PROVIN_ECSDD_CALLBACK_URL`, `ECSDD_RELAY_HOST`, `ECSDD_RELAY_PORT`, `ECSDD_DATA_DIR`, `ECSDD_MAX_PER_HOUR`, `ECSDD_WORK_FROM`, `ECSDD_WORK_TO`, `ECSDD_AUTO_LOGIN`, `ECSDD_AUTO_LOGIN_FROM`, `ECSDD_AUTO_LOGIN_TO`, `ECSDD_KEEPALIVE_MIN`, `ECSDD_KEEPALIVE_IDLE_MIN`, `ECSDD_YIELD_MIN`, `ECSDD_SMARTID_TIMEOUT_SEC`, `ECSDD_CHROME_CHANNEL`, `ECSDD_ACCOUNT`, `ECSDD_APP_UID`, `ECSDD_PAID_APP_REGISTER`
  - `provin-ltab`: `SMARTID_PERSONAL_CODE`, `PROVIN_LTAB_CALLBACK_URL`, `LTAB_RELAY_HOST`, `LTAB_RELAY_PORT`, `LTAB_DATA_DIR`, `LTAB_MAX_PER_HOUR`, `LTAB_NIGHT_FROM`, `LTAB_NIGHT_TO`, `LTAB_SMARTID_TIMEOUT_SEC`, `LTAB_CHROME_CHANNEL`
  - `provin-carvertical`: `CARVERTICAL_EMAIL`, `CARVERTICAL_PASSWORD`, `PROVIN_CARVERTICAL_CALLBACK_URL`, `CARVERTICAL_RELAY_HOST`, `CARVERTICAL_RELAY_PORT`, `CARVERTICAL_DATA_DIR`, `CARVERTICAL_CHROME_CHANNEL`, `CARVERTICAL_BALANCE_MIN`
  - `provin-autodna`: `AUTODNA_WEB_EMAIL`, `AUTODNA_WEB_PASSWORD`, `AUTODNA_PURCHASE_LIVE`, `PROVIN_AUTODNA_CALLBACK_URL`, `AUTODNA_RELAY_HOST`, `AUTODNA_RELAY_PORT`, `AUTODNA_DATA_DIR`, `AUTODNA_CHROME_CHANNEL`, `AUTODNA_BALANCE_MIN`, `AUTODNA_IDLE_CLOSE_MIN`
  - `provin-traficom`: `TRAFICOM_EPARAKSTS_USER_NUMBER`, `PROVIN_TRAFICOM_CALLBACK_URL`, `TRAFICOM_RELAY_HOST`, `TRAFICOM_RELAY_PORT`, `TRAFICOM_DATA_DIR`, `TRAFICOM_MAX_PER_HOUR`, `TRAFICOM_MIN_INTERVAL_SEC`, `TRAFICOM_CACHE_DAYS`, `TRAFICOM_EPARAKSTS_TIMEOUT_SEC`, `TRAFICOM_SESSION_TTL_MIN`, `TRAFICOM_CHROME_CHANNEL`
  - `csdd-registrs`: `PROVIN_REGISTRS_URL`, `PROVIN_REGISTRS_TOKEN`, `CSDD_TTR_ENV_FILE`, `CSDD_TTR_ENV_FILE_DZA`, `REGISTRS_DZA_KIEST_ID`, `CSDD_USER_VAR`, `CSDD_PASS_VAR`, `REGISTRS_BASE_URL`, `REGISTRS_OWNERS`, `REGISTRS_IGNORE_TLS`, `REGISTRS_MAX_PAGES`, `REGISTRS_LOGIN_POST_RE`, `REGISTRS_READ_POST_RE`, `VPN_CTL_URL`
  - `provin-ctr-inbox`: `CTR_INGEST_URL`, `CTR_INGEST_TOKEN`, `CTR_IMAP_HOST`, `CTR_IMAP_USER`, `CTR_OP_CMD`, `CTR_OP_ITEM`, `CTR_OP_VAULT`, `CTR_STATE_DIR`, `CTR_LOOKBACK_DAYS`
  - `scripts/iriss-ttr`: `IRISS_API_BASE`, `IRISS_TTR_DIR`, `IRISS_TTR_DATE_FORMAT`, `IRISS_VPN_HOLD`, `IRISS_VPN_HOLD_247`, `IRISS_VPN_IDLE_MIN`, `IRISS_CSDD_SYNC_PERIODIC`, `IRISS_WAYBILL_WORKER_LIVE`, `IRISS_WAYBILL_WARM_BROWSER`, `IRISS_WAYBILL_WARM_IDLE_MIN`, `IRISS_WAYBILL_REPLACE_STOP`, `IRISS_WAYBILL_LEDGER_DIR`, `IRISS_CANCEL_PROBE`

### 5.10. IRISS glabātuve, sludinājumi, Apify, Cron un izmaksas
- `ADMIN_IRISS_PASUTIJUMI_DIR`, `ADMIN_IRISS_PASUTIJUMI_VERCEL_FS`, `IRISS_PASUTIJUMI_BLOB_LIST_CACHE_TTL_MS`, `IRISS_PASUTIJUMI_BLOB_RECORD_CACHE_TTL_MS`, `IRISS_PASUTIJUMI_BLOB_WRITE_BACKUPS`, `IRISS_PASUTIJUMI_BLOB_BACKUP_TRIM_MIN_INTERVAL_MS`, `IRISS_PASUTIJUMI_LOCAL_MIRROR_DIR`, `IRISS_PASUTIJUMI_LOCAL_FULL_BUNDLE`
- `ADMIN_IRISS_SCAN_DIR`, `ADMIN_IRISS_SCAN_VERCEL_FS`, `IRISS_SCAN_BLOB_LIST_CACHE_TTL_MS`
- `ADMIN_IRISS_LOGISTICS_DIR`, `ADMIN_IRISS_LOGISTICS_BLOB_PREFIX`, `ADMIN_IRISS_LIMITS_DIR`, `ADMIN_IRISS_LIMITS_BLOB_PREFIX`, `ADMIN_PKD_INVOICE_DIR`, `IRISS_TAME_COMMISSION_DIR`, `IRISS_TAME_COMMISSION_ALLOW_BLOB`
- `ADMIN_IRISS_LISTINGS_DIR`, `ADMIN_IRISS_LISTINGS_BLOB_PREFIX`, `IRISS_LISTINGS_READ_CACHE_TTL_MS`, `IRISS_LISTINGS_AUTOBID_MAX_PAGES`, `IRISS_LISTINGS_ECARSTRADE_MAX_PAGES`, `IRISS_LISTINGS_FETCH_TIMEOUT_MS`, `IRISS_LISTINGS_TIME_BUDGET_MS`, `IRISS_LISTINGS_FETCH_CONCURRENCY`, `IRISS_LISTINGS_MAX_SOURCES_PER_RUN`, `IRISS_LISTINGS_STORE_RAW`, `IRISS_LISTINGS_VIN_OCR`, `IRISS_LISTINGS_AUTOBID_VIA_RELAY`, `IRISS_LISTINGS_ECARSTRADE_VIA_RELAY`
- `MARKETPLACE_LOADS_ENABLED`, `MARKETPLACE_AUTO_ENABLED`, `APIFY_TOKEN`, `MARKETPLACE_APIFY_MOBILEDE_ACTOR`, `MARKETPLACE_APIFY_AUTOSCOUT24_ACTOR`, `MARKETPLACE_APIFY_WAIT_SECONDS`, `MARKETPLACE_PROVIDER_MOBILEDE`, `MARKETPLACE_PROVIDER_AUTOSCOUT24`, `CARAPIS_API_KEY`, `MARKETPLACE_MONTHLY_USD_CAP`, `MARKETPLACE_PER_RUN_USD_CAP`, `MARKETPLACE_MAX_ITEMS_PER_PROVIDER`, `MARKETPLACE_AUTO_INTERVAL_DAYS`, `MARKETPLACE_AUTO_MAX_ITEMS_PER_PROVIDER`, `MARKETPLACE_AUTO_MONTHLY_USD_CAP`, `MARKETPLACE_USE_FIXTURES`, `MOBILE_DE_EGRESS_MODE`, `MOBILE_DE_EGRESS_PROXY_URL`, `MOBILE_DE_MAX_ACTOR_STARTS_PER_HOUR`, `MOBILE_DE_AKAMAI_PAUSE_HOURS`, `ADMIN_IRISS_MARKETPLACE_DIR`, `ADMIN_IRISS_MARKETPLACE_BLOB_PREFIX`
- **Cron autorizācija:** `CRON_SECRET`, `ADMIN_DRAFT_BACKUP_CRON_SECRET`, `ADMIN_DEALER_DATA_CRON_SECRET`, `ADMIN_IRISS_LISTINGS_CRON_SECRET`
- **Izmaksu uzskaite (`/admin/izmaksas`):** `VERCEL_API_TOKEN`, `VERCEL_TEAM_ID`, `ADMIN_COSTS_EUR_TO_USD`, `COST_UNIT_USD_AUTODNA`, `COST_UNIT_USD_CARVERTICAL`, `COST_UNIT_USD_CARFAX`, `COST_UNIT_USD_STATVIN`, `COST_UNIT_USD_ONEAUTO`

---

## 6. Cron darbi

### 6.1. Plānotie Vercel Cron darbi (`vercel.json`, kopā 25)

Visi laiki `vercel.json` ir **UTC**; autorizācija notiek ar `Authorization: Bearer <CRON_SECRET>` (daļai atļauts arī sekundārais projekta cron secrets).

| Ceļš (`/api/cron/...`) | Grafiks (UTC) | `maxDuration` | Ko dara |
| --- | --- | --- | --- |
| `admin-audit-sla-warning` | `*/15 * * * *` | 120 s | Brīdina 3 h pirms sagatavošanas termiņa (audits 48 h, dīlera dati 24 h) pa e-pastu/Telegram. |
| `admin-drafts-daily-backup` | `0 2 * * *` | 120 s | Ikdienas PRO + IRISS melnrakstu backup momentuzņēmums (FS un/vai Blob). |
| `auction-archive-remind` | `20 6 * * *` | nokl. | Izsoļu arhīva piedāvājums: ja klients 3 dienas nav izvēlējies, sūta vienreizēju atgādinājumu klientam (e-pasta gadījumā) + push/e-pastu adminam. |
| `business-poga-digest` | `15 5 * * *` | nokl. | PROVIN Business pogas vakardienas kopsavilkums e-pastā. |
| `contradiction-feedback-weekly` | `37 5 * * 1` | nokl. | Pirmdienās push par top 5 noraidītajiem pretrunu noteikumiem un automātiski pazeminātajiem noteikumiem. |
| `csdd-paid-auto` | `*/5 4-21 * * *` | nokl. | Apstrādā atvērtos maksas CSDD izziņas darbus (SMS palaišana un aptauja). |
| `dealer-coverage-refresh` | `23 2 1 * *` | nokl. | Katra mēneša 1. datumā pārrēķina dīlera pārklājuma zināšanu bāzi (`dealer_coverage/kb.json`). |
| `dealer-data-sweep` | `*/5 * * * *` | 300 s | Izslauka nepabeigtās dīlera datu ielases (OneAuto `202` un `retry_wait` atkārtojumi). |
| `iriss-autoparks-registrs` | `40 4 * * *` | 60 s | Importē CSDD tirdzniecības reģistra JSON no Dropbox uz Autoparka kartītēm pēc VIN. |
| `iriss-listings-daily-sync` | `*/6 6,7,10,11,14,15 * * *` | 300 s | Partijās sinhronizē aktīvo IRISS pasūtījumu izsoļu meklējumus (Autobid, eCarsTrade, Openlane, Auto1). |
| `iriss-marketplace-auto` | `0,10,20,30 7 * * 1-6` | 300 s | Automātiski ielādē mobile.de / AutoScout24 sludinājumus IRISS pasūtījumiem (ar USD griestiem). |
| `iriss-marketplace-ttl` | `20 3 * * *` | 60 s | Tīra novecojušos tirgus sludinājumus pēc TTL (jaunu maksas ielādi nesāk). |
| `iriss-offer-deadlines` | `*/15 * * * *` | nokl. | Push adminam par IRISS piedāvājumiem, kuru termiņš beidzies bez klienta atbildes. |
| `iriss-waybill-reminders` | `*/15 * * * *` | nokl. | Push atgādinājumi par pavadzīmēm («drīz beigsies», «beigusies», «vēl gaida») + atkārtoti saglabā iztrūkstošos PDF Dropbox. |
| `izmaksas-snapshots` | `0 3,4 * * *` | 60 s | ~06:00 Rīgā saglabā Stripe, Vercel, Anthropic un Apify izmaksu momentuzņēmumus. |
| `morning-summary` | `0 5,6 * * *` | 60 s | ~08:00 Rīgā sūta rīta kopsavilkuma e-pastu uz `MORNING_SUMMARY_TO`. |
| `quick-eval-cleanup` | `30 3 * * *` | nokl. | Pēc 30 dienām dzēš nekonvertēto ātro vērtējumu darba zonas datus (saglabājot statistiku). |
| `review-ask` | `17 7-15 * * 1-5` | nokl. | Darba dienās 10:00-18:00 Rīgā sūta Google atsauksmes lūgumu nākamajā darba dienā pēc atskaites. |
| `termini-atgadinajumi` | `0 6 * * *` | 60 s | Push atgādinājumi 7, 3 un 1 dienu pirms PVN/CSDD termiņiem (`data/termini-kalendars.json`). |
| `unpaid-orders-remind` | `0 7 * * *` | 60 s | Atgādinājums par neapmaksātiem pasūtījumiem tikai adminam (push, nekad klientam). |
| `vin-memory-auction-ingest` | `*/10 0-4 * * *` | 120 s | Masveidā vāc Autobid un Openlane lotes uz VIN atmiņu. |
| `vin-memory-lot-vins` | `3-59/5 0-4 * * *` | 300 s | Caur `provin-listings` `/lot-vins` pa partijām iegūst VIN lotēm, kurām sarakstā VIN nebija. |
| `vin-memory-sync` | `40 3 * * *` | 120 s | Reizi dienā papildina VIN atmiņu no izsoļu ielasēm un pasūtījumu CSDD modeļiem. |
| `vin-model-learn` | `10 4 * * 0` | 120 s | Svētdienās pārrēķina VIN modeļu pašmācības tabulu (`vin_memory/_learned.json`). |
| `vin-scan-canary` | `30 3 * * *` | 300 s | Ikdienas VIN SCAN avotu veselības pārbaude ar zelta VIN; sabrukušam avotam sūta push. |

### 6.2. `/api/cron/*` maršruti ārpus `vercel.json` (on-demand / ārējs izsaukums)

| Ceļš (`/api/cron/...`) | Kā tiek izsaukts | Ko dara |
| --- | --- | --- |
| `order-auto-intake` | Izsauc Stripe webhook (`Bearer CRON_SECRET`), ja nepietiek 300 s budžeta | Fona darbs `after()`: VIN SCAN pēc CSDD + bezmaksas imports blokos + push adminam (bez pirkumiem). |
| `order-listing-history-retry` | Izsauc fona darbs pēc apmaksas (`Bearer CRON_SECRET`) | 2 atkārtoti mēģinājumi ar pauzi ielasīt sludinājuma vēsturi (ja Adify bloķēja pirmo mēģinājumu). |
| `contradiction-dismissed-digest` | Ārējs/plānots GET (`Bearer CRON_SECRET`) | Tikai lasāms «Nav pretruna» nedēļas kopsavilkums (bez VIN un personas datiem) noteikumu uzlabošanai. |

### 6.3. Hetzner servera `systemd` taimeri

- `csdd-registrs.timer` (`relay/csdd-registrs/systemd/`) - katru dienu no 09:30 Europe/Riga (atkārto ik 20 min līdz 12:50) nolasa CSDD tirdzniecības reģistru un sūta uz `/api/iriss/csdd-registrs`.
- `provin-ctr-inbox.timer` (`relay/provin-ctr-inbox/systemd/`) - ik 10 min pārbauda CheckThisReg e-pastus un sūta PDF uz `/api/ctr/ingest`.
- `iriss-vpn-ctl` + `iriss-waybill-worker` (`scripts/iriss-ttr/`) - periodiska CSDD tranzīta numuru sinhronizācija darba laikā 08:00-19:00 Rīgā (`csdd-sync-schedule.mjs`).
