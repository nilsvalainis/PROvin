# Vercel Cron darbu analīze (2026-12)

Dokuments balstīts uz `vercel.json` un `app/api/cron/**` avotu **bez** produkcijas vai maksas API izsaukumiem šīs sesijas laikā. Cron grafiki Vercel ir **UTC**. Lēmumus (grafika maiņa, apvienošana, izmaksu limits) pieņem koordinators / Nils.

## Kopsavilkums

| Rādītājs | Vērtība |
| --- | --- |
| Reģistrēti cron `vercel.json` | **25** maršruti |
| Papildu cron maršruti repozitorijā (bez Vercel grafika) | **3** (`order-auto-intake`, `order-listing-history-retry`, `contradiction-dismissed-digest`) |
| Aptuveni cron HTTP izsaukumi mēnesī (30 d.) | **~29 000-31 000** |
| Augstākā frekvence | `dealer-data-sweep` (**ik 5 min**, 24/7) ~**8 640**/mēn.; `csdd-paid-auto` (**ik 5 min**, 04-21 UTC) ~**6 480**/mēn. |
| Vislielākais `maxDuration` | **300 s** (`dealer-data-sweep`, `csdd-paid-auto`, `iriss-listings-daily-sync`, `iriss-marketplace-auto`, `vin-memory-lot-vins`, `dealer-coverage-refresh`, `vin-scan-canary`) |
| Auth standarts | `Authorization: Bearer` + `CRON_SECRET` (Vercel Cron sūta automātiski); dažiem arī projekta papildu noslēpumi |

## Autentifikācija (`CRON_SECRET`)

- Kopīgais modulis: `lib/cron-bearer.ts` (`bearerMatchesAnySecret`, `cronSecretGate`) ar `timingSafeEqual`.
- Ja noslēpums nav iestatīts, atbilde parasti **503** `missing_cron_secret`.
- Neatļauts pieprasījums: **401** / **403**.
- Papildu noslēpumi (manuāliem curl): `ADMIN_DRAFT_BACKUP_CRON_SECRET`, `ADMIN_DEALER_DATA_CRON_SECRET`, `ADMIN_IRISS_LISTINGS_CRON_SECRET`.
- **Izņēmums:** `iriss-listings-daily-sync`, `iriss-marketplace-auto`, `iriss-marketplace-ttl` salīdzina `Bearer` ar parastu virknes vienādību (ne `timingSafeEqual`).

## Pārklāšanās (overlap)

Vercel **neaptur** nākamo cron tick, ja iepriekšējā funkcija vēl darbojas. Aizsardzība ir **domēna līmenī**:

| Mehanisms | Kur |
| --- | --- |
| Darba noma `leaseId` / `leaseUntil` (2 min) | `csdd-paid-auto` (`lib/csdd-paid-auto.ts`) |
| CAS `claimDealerDataJobRun` + `runId`, `nextRetryAt` | dīlera datu darbi (`lib/dealer-data-job-store.ts`) |
| Viena SMS uz pasūtījumu, dienas slots | CSDD auto (`reserveCsddPaidAutoDailySlot`, `smsStartedAt`) |
| Cron notify dedupe | neapmaksātie pasūtījumi (`lib/cron-notify-dedupe-store.ts`) |
| Laika logs / slots | `morning-summary`, `izmaksas-snapshots`, `iriss-listings-daily-sync` |

**Risks:** `csdd-paid-auto` var **gulēt līdz ~280 s** (`runCsddPaidAutoSweep` + 30 s aptaujas intervāls). Ja izpilde pārsniedz 5 min, **var darboties divas instances**; noma samazina dubultu apstrādi **vienam** pasūtījumam, bet Vercel laiks paaugstinās.

---

## Pilna tabula (Vercel cron)

Aptuvenie izsaukumi = 30 dienu mēnesis. «Tukšs» = īsa atbilde bez smaga darba (Blob/FS lasīšana).

| # | Maršruts | Cron (UTC) | ~Izsauk./mēn. | maxDuration (s) | CRON auth | Ko dara | Ārējie pakalpojumi (maksas?) | Idempotents | Overlap / dedupe | Vercel laika piezīmes |
| --- | --- | --- | ---: | ---: | --- | --- | --- | --- | --- | --- |
| 1 | `/api/cron/dealer-data-sweep` | `*/5 * * * *` | **8 640** | 300 | `CRON_SECRET` vai `ADMIN_DEALER_DATA_CRON_SECRET` | Nepabeigti dīlera datu darbi (max **1**/palaišanu, līdz ~270 s); Smart-ID ātro vērtējumu slaucītājs; TheCarApi bilžu gaidīšana; Dropbox foto atkārtojums; neveiksmju alerti | **Jā:** OneAuto API, CSDD numurzīme→VIN, TheCarApi, AI komentāri/Opus (`runDealerDataJob`); relejs e.csdd/LTAB; Dropbox | Darba līmenī jā (retry, CAS); slaucītāji daļēji | CAS noma darbam; **nav** globāla cron lock | **Augsts:** pat bez rindas katrā tick iet 3vie slaucītāji; ar darbu līdz **300 s** |
| 2 | `/api/cron/csdd-paid-auto` | `*/5 4-21 * * *` | **6 480** | 300 | `CRON_SECRET` | CSDD maksas izziņa (1,50 €/izziņa): rinda, SMS e-pasts uz Īsceļu, releja aptauja 30 s līdz 30 min; `CSDD_PAID_AUTO_ENABLED` izslēgts = tikai manuālie watch | **Jā:** e.csdd relejs (`fetchEcsddPaidReport`, SMS links); SMTP trigger; CSDD maksa caur Nila telefonu | Enqueue idempotents; viena SMS | **Lease** 2 min uz darbu | **Augsts:** tukšs ≈ tūlīt; aktīvs var **aizņemt gandrīz visu 300 s** un apturēt nākamos tick overlap |
| 3 | `/api/cron/admin-audit-sla-warning` | `*/15 * * * *` | 2 880 | 120 | `CRON_SECRET` vai `ADMIN_DRAFT_BACKUP_CRON_SECRET` | SLA brīdinājums ~3 h pirms audita/dīlera termiņa | SMTP, Telegram, admin push (bez jaunām API atslēgām) | Paziņojumu dedupe atkarīgs no implementācijas | Nav | Parasti īss; 120 s griesti |
| 4 | `/api/cron/iriss-waybill-reminders` | `*/15 * * * *` | 2 880 | 60 | `CRON_SECRET` | Pavadzīmju push; Dropbox PDF sweep | Dropbox API; admin push | Sweep idempotents (fails pēc numura) | Nav globāla lock | Līdz 60 s |
| 5 | `/api/cron/iriss-offer-deadlines` | `*/15 * * * *` | 2 880 | 60 | `CRON_SECRET` vai `ADMIN_DRAFT_BACKUP_CRON_SECRET` | Piedāvājumu termiņu push | Admin push | Vienreizēji paziņojumi (loģika `iriss-offer-expiry-run`) | Nav | Īss |
| 6 | `/api/cron/iriss-listings-daily-sync` | `*/6 6,7,10,11,14,15 * * *` | **1 800** | 300 | `CRON_SECRET` vai `ADMIN_IRISS_LISTINGS_CRON_SECRET` | IRISS sludinājumu sinhronizācija (~92 avoti); skip ārpus slot | Autobid GET, eCarsTrade, **Hetzner relejs** (Openlane u.c.); iespējams Vercel fallback | Run ieraksti Blob | Slot + continuation logs | **Smags:** līdz **300 s**, paralēlais fetch |
| 7 | `/api/cron/vin-memory-lot-vins` | `3-59/5 0-4 * * *` | **1 800** | 300 | `CRON_SECRET` (+ backup secret) | Lotu VIN caur releju `/lot-vins` | Relejs (Openlane/Autobid login); dienas limits `LISTINGS_LOTVIN_MAX_PER_DAY` | Rinda + limits | Partijas | Nakts logs; līdz 300 s |
| 8 | `/api/cron/vin-memory-auction-ingest` | `*/10 0-4 * * *` | 900 | 120 | `CRON_SECRET` (+ backup) | Autobid + Openlane saraksti -> VIN atmiņa | Autobid publisks HTTP; relejs Openlane | Dienas limits kopā ar listings | Nav | Nakts; 120 s |
| 9 | `/api/cron/review-ask` | `17 7-15 * * 1-5` | ~198 | 60 | `CRON_SECRET` | Google atsauksmes e-pasts klientam | SMTP; lasa pasūtījumu datus (nav jaunu pirkumu) | `REVIEW_ASK_AUTO_DISABLED`; max 10 sūtījumi/run | Atkārtojumi caur `review-ask` store | Darba dienās; logs 7-15 UTC |
| 10 | `/api/cron/morning-summary` | `0 5,6 * * *` | 60 (efektīvi **~30** sūt.) | 60 | `CRON_SECRET` | Rīta kopsavilkums e-pasts + push | SMTP, Web Push (VAPID) | Otra stunda skip (`isMorningSummarySendSlot`) | Nav | 1. tick bieži skip |
| 11 | `/api/cron/izmaksas-snapshots` | `0 3,4 * * *` | 60 (efektīvi **~30** refresh) | 60 | `CRON_SECRET` | Izmaksu momentuzņēmumi adminam | **Stripe**, **Vercel**, **Anthropic Admin**, **Apify** billing API (bez Actor palaišanas) | Mēneša atslēga | Rīgas 06:00 slots | 2. tick skip |
| 12 | `/api/cron/iriss-marketplace-auto` | `0,10,20,30 7 * * 1-6` | ~**104** | 300 | `CRON_SECRET` vai `ADMIN_IRISS_LISTINGS_CRON_SECRET` | mobile.de / AutoScout24 caur **Apify** (ar mēneša/tukša budžeta griestiem) | **Apify** (maksas pēc konfigurācijas); skip bez token | Budžeta caps `marketplace/*` | Cron state store | Līdz 300 s; reti, bet dārgi kad skrien |
| 13-24 | Dienas / nedēļas uzdevumi | skat. zemāk | ~30-35 katrs | 60-300 | `CRON_SECRET` (dažiem + backup) | Skat. sadaļu «Pārējie» | Atkarīgs | Parasti jā | Dažiem dedupe | Zems kopējais tilpums |

### «Pārējie» retāki cron (rindā #13-24 tabulā)

| Maršruts | Cron (UTC) | ~/mēn. | maxDuration | Ārējie / maksas | Īsumā |
| --- | --- | ---: | ---: | --- | --- |
| `admin-drafts-daily-backup` | `0 2 * * *` | 30 | 120 | Vercel Blob / FS kopijas | Admin melnrakstu dienas backup |
| `quick-eval-cleanup` | `30 3 * * *` | 30 | 120 | Nav | Dzēš 30 d.+ ātro vērtējumu avotu datus |
| `vin-scan-canary` | `30 3 * * *` | 30 | 300 | VIN SCAN avoti (relejs, TheCarApi u.c.) | Uzraudzības skenējumi; push pie sabrukuma |
| `iriss-marketplace-ttl` | `20 3 * * *` | 30 | 60 | Nav | Dzēš novecojušos marketplace ierakstus |
| `unpaid-orders-remind` | `0 7 * * *` | 30 | 60 | Admin push | Neapmaksātie - tikai Nilam |
| `iriss-autoparks-registrs` | `40 4 * * *` | 30 | 60 | Dropbox | CSDD tirdzniecības reģistrs (bez jauna CSDD API) |
| `termini-atgadinajumi` | `0 6 * * *` | 30 | 60 | Admin push | PVN/CSDD termiņi no `data/termini-kalendars.json` |
| `business-poga-digest` | `15 5 * * *` | 30 | 60 | SMTP | B2B pogas dienas kopsavilkums |
| `auction-archive-remind` | `20 6 * * *` | 30 | 60 | SMTP, push | Izsoļu arhīva atgādinājumi |
| `vin-memory-sync` | `40 3 * * *` | 30 | 120 | Nav ārēju pirkumu | VIN atmiņa no pasūtījumiem/listings |
| `contradiction-feedback-weekly` | `37 5 * * 1` | ~4 | 60 | Admin push | Pretrunu nedēļas kopsavilkums |
| `dealer-coverage-refresh` | `23 2 1 * *` | ~1 | 300 | Nav | Dīlera pārklājuma KB -> Blob |
| `vin-model-learn` | `10 4 * * 0` | ~4 | 120 | Nav | VIN modelu pašmācība |

---

## Maršruti bez Vercel cron grafika

| Maršruts | Kā tiek izsaukts | Piezīmes |
| --- | --- | --- |
| `/api/cron/order-auto-intake` | Fona maršruts pēc checkout (`after()`), ar to pašu `CRON_SECRET` | Pasūtījumu automātiskā ievade; nav ikdienas Vercel tick |
| `/api/cron/order-listing-history-retry` | Fona / manuāli | Sludinājuma vēsture; bez pirkumiem |
| `/api/cron/contradiction-dismissed-digest` | Manuāli / cits plānotājs | Tikai lasa un atgriež digest; neveic `vercel.json` cron |

---

## Dziļāka analīze: `dealer-data-sweep` un `csdd-paid-auto`

### `dealer-data-sweep` (ik 5 min, 24/7)

**Kods:** `app/api/cron/dealer-data-sweep/route.ts`, `lib/dealer-data-job.ts`.

1. **Vienmēr** (pat ja nav nepabeigtu dīlera darbu) palaiž:
   - `sweepQuickEvalSmartId` - releja sesijas pārbaude; ja aktīva Smart-ID, līdz 20 listing peek;
   - `sweepThecarapiPhotoWait` - max 1 pasūtījums, 60 s budžets;
   - `sweepOrderPhotoDropbox` - max 2 pasūtījumi, 45 s budžets.
2. Tikai tad pārbauda nepabeigtos dīlera darbus; apstrādā **max 1** ar `nextRetryAt` / retry_wait noteikumiem.
3. Maksas darbība notiek tikai, ja ir atbilstošs darbs rindā: **OneAuto**, iespējams **AI** komentāri, CSDD plate→VIN.

**Izsaukumu skaits:** 12 × 24 × 30 = **8 640** mēnesī (visvairāk no visiem cron).

**Vercel izmaksu risks:**

- **Invokācijas:** ~29% no visa cron apjoma tikai šim maršrutam.
- **Ilgums:** tukšs tick joprojām maksā **vairākas sekundes** (Blob saraksti + iespējams relejs); pilns tick līdz **300 s**.
- **Overlap:** ja darbs ilgst >5 min, nākamais tick sākas paralēli; CAS samazina dubultu OneAuto, bet **funkciju sekundes summējas**.

### `csdd-paid-auto` (ik 5 min, 04-21 UTC)

**Kods:** `app/api/cron/csdd-paid-auto/route.ts`, `lib/csdd-paid-auto.ts`.

1. Bez atvērtiem darbiem `runCsddPaidAutoSweep` ātri atgriežas (`open: 0`).
2. Ar `sms_sent` darbiem **gulēšana** līdz nākamajai 30 s aptaujai - viena cron instance var aizņemt **līdz ~280 s**.
3. `CSDD_PAID_AUTO_ENABLED` izslēgts: automātiskie SMS netiek sūtīti, bet **manuālie** watch (`manual: true`) joprojām var pollēt.
4. Maksa: CSDD izziņa **1,50 €**; dienas limits `CSDD_PAID_AUTO_DAILY_MAX` (noklusējums 10); nakts (23:00-07:30 Rīgā) un «viena SMS uz pasūtījumu».

**Izsaukumu skaits:** 12 × 18 st. × 30 = **6 480** mēnesī.

**Vercel izmaksu risks:**

- Daudz tick **īsi**, bet **aktīvās aptaujas logs** var saturēt ilgus skrējienus un **paralēlus** skrējienus pie overlap.
- Maksa CSDD kontrolēta ar dienas slotu; **Vercel GB-s** kontrolēta ar grafiku un aptaujas dizainu.

---

## Citi ievērojami izmaksu / limitu punkti

| Joma | Cron | Piezīme |
| --- | --- | --- |
| Apify | `iriss-marketplace-auto` | Palaiž Actorus tikai ar token un zem budžeta; ar caps |
| Relejs / Hetzner | listings, vin-memory, e.csdd | Nakts logs listings+lot-vins samazina sadursmi; dienas `dealer-data-sweep` releju tačina |
| VIN SCAN canary | `vin-scan-canary` | Reāli avotu pieprasījumi (testa VIN); 270 s budžets |
| Izmaksu lasīšana | `izmaksas-snapshots` | Tikai billing API; dokumentēts «nekad nepalaiz Actorus» |
| Admin backup | `admin-drafts-daily-backup` | Liels Blob I/O; 120 s |

---

## Ieteikumi (prioritāte koordinatoram)

### 1. Sadalīt «vieglu sirdsdarbību» un smago `dealer-data-sweep`

- **Problēma:** 8 640 izsaukumi/mēn., un **katrā** tick tiek palaisti Smart-ID / TheCarApi / Dropbox slaucītāji pat bez dīlera rindas.
- **Alternatīvas (koda izmaiņas vēlāk):**
  - Atsevišķs **retāks** cron (piem. ik 15 min) tikai `sweepQuickEvalSmartId` + foto slaucītājiem; dīlera `runDealerDataJob` atstāt ik 5 min vai pāriet uz **notikumu** balstītu (webhook turpina būt galvenais).
  - **Early-exit:** vispirms lēts `listUnfinishedDealerDataJobs` + indeksu pārbaude foto/TheCarApi rindām; ja tukšs, atgriezties **pirms** releja sesijas vaicājuma.
  - Nakts (UTC) retāks grafiks, ja bizness to atļauj.

### 2. `csdd-paid-auto`: nesleepēt 5 min cron iekšā; samazināt overlap

- **Problēma:** viena instance var aizņemt gandrīz **visu** `maxDuration`; nākamais `*/5` tick var startēt otro funkciju.
- **Alternatīvas:**
  - Īsāks tick: viens `runCsddPaidAutoOnce` uz izsaukumu, **bez** `setTimeout` cilpas cron funkcijā (aptauju turēt ar biežāku grafiku vai admin long-poll atsevišķi).
  - Grafiks **ik 10 min** ārpus pīķa, ja SLA atļauj (izziņa joprojām ~30 min logs).
  - Skaidrs **globāls** «sweep jau darbojas» flags Blob (tāpat kā marketplace cron state), lai otra instance uzreiz 409/skip.

### 3. Kopējais cron apjoms un monitorings (~31k tick/mēn.)

- **Problēma:** trīs `*/15` (~8 640 kopā) + divi `*/5` (~15 120) dominē invokācijās un rada «rūkenu» pat ar tukšiem skrējieniem.
- **Alternatīvas:**
  - Apvienot admin atgādinājumus vienā maršrutā ar iekšējiem moduļiem (retāk nekā ik 15 min, ja SLA atļauj).
  - Izmantot `izmaksas-snapshots` Vercel rindu jau esošajam admin panelim, lai **reāli** sekotu cron-associated funkciju sekundēm (bez jauniem noslēpumiem dokumentā).
  - Saglabāt «smagos» darbus nakts logā (jau daļēji: `vin-memory-*`, listings sync dienas logos).

---

## Atsauce: faili

- Cron saraksts: `vercel.json` sadaļa `"crons"`.
- Ilgums: `vercel.json` `"functions"` un `export const maxDuration` katrā route.
- CSDD auto: `lib/csdd-paid-auto.ts`, `lib/csdd-paid-auto-logic.ts`.
- Dīlera slaucītājs: `app/api/cron/dealer-data-sweep/route.ts`, `lib/dealer-data-job.ts`.

*Dokuments sagatavots 2026-12-04. Nav produkcijas izsaukumu.*