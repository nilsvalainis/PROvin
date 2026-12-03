# Veco un atvērto PR pārskats (2026-12)

Sagatavots: 2026-12-03 (pārbaudīts pret `origin/main` komitu `b7037e2d`).
Modelis: Gemini 4 Neon. Koordinatoram (Claude «galvenais») lēmumu pieņemšanai - neviens PR šī darba laikā nav sapludināts, aizvērts vai komentēts.

## Kopsavilkums

- Kopā atvērti **21 PR** (pēc `gh pr list --state open --limit 100`).
- **15 PR** jau ir pilnībā sapludināti `main` zarā caur `pakete/*` apvienotajiem PR (`#1376`, `#1380`, `#1384`, `#1450`), bet atsevišķie PR GitHub pusē palikuši atvērti -> ieteikums: **aizvērt**.
- **1 vecs nesapludināts PR** (`#1238`, 2026-11-25) nav ieviests `main` un satur 3 konfliktu failus izsoļu PDF kodā -> ieteikums: **atjaunot** (ja funkcija joprojām vajadzīga; citādi aizvērt).
- **4 svaigi 2026-12-03 PR** (`#1487`, `#1488`, `#1491`, `#1493`) nav `main` un tiem nav konfliktu -> ieteikums: **sapludināt** (pēc aprakstos norādītās pārbaudes/Nila apstiprinājuma un zaļa CI).
- **1 svaigs 2026-12-03 PR** (`#1489`) nav `main`, koda failos konfliktu nav, bet ir 1 konflikts `docs/komandu-zinojumi.md` -> ieteikums: **atjaunot** (atrisināt konfliktu, sagaidīt zaļu CI un Nila apstiprinājumu, tad sapludināt).

### Piezīme par uzdevumā minētajiem vecākajiem PR (#460, #555, #691, #762)

Šie četri PR pārbaudes brīdī vairs **nav atvērti**:

| PR | Statuss | Datums | Virsraksts |
| --- | --- | --- | --- |
| [#460](https://github.com/nilsvalainis/PROvin/pull/460) | `MERGED` | 2026-11-17 | feat(autoparks): CSDD reģistra svaigums + integrācijas stāvokļa dokuments |
| [#555](https://github.com/nilsvalainis/PROvin/pull/555) | `CLOSED` | 2026-11-19 | docs: komandu ziņojums par j23 mobilajiem pieskārieniem (PR #552) |
| [#691](https://github.com/nilsvalainis/PROvin/pull/691) | `CLOSED` | 2026-11-19 | fix(checkout): pieņemt NZ VIN bez ISO 3779 kontrolcipara |
| [#762](https://github.com/nilsvalainis/PROvin/pull/762) | `CLOSED` | 2026-11-19 | docs: CSDD numurzīme->VIN uzdevums Claude nodošanai |

## Kopsavilkuma tabula (visi 21 atvērtie PR)

| PR | Datums | Zars -> Bāze | Jau ieviests `main`? | Konflikti pret `main` | CI (`test`) | Ieteikums |
| --- | --- | --- | --- | --- | --- | --- |
| [#1238](https://github.com/nilsvalainis/PROvin/pull/1238) | 2026-11-25 | `feat/izsoles-bojajumu-foto` -> `main` | Nē | Jā (3 faili) | Zaļš (novecojis) | **atjaunot** |
| [#1370](https://github.com/nilsvalainis/PROvin/pull/1370) | 2026-11-28 | `fix/signali-bez-dilera-datiem` -> `main` | Jā (`#1376`, `f4793490`) | Jā (5 faili) | Zaļš | **aizvērt** |
| [#1371](https://github.com/nilsvalainis/PROvin/pull/1371) | 2026-11-28 | `fix/apskate-tuksa-nerada` -> `main` | Jā (`#1376`, `f4793490`) | Nav | Zaļš | **aizvērt** |
| [#1372](https://github.com/nilsvalainis/PROvin/pull/1372) | 2026-11-28 | `fix/audits-forma-atsauksme` -> `main` | Jā (`#1376`, `f4793490`) | Jā (4 faili) | Zaļš | **aizvērt** |
| [#1373](https://github.com/nilsvalainis/PROvin/pull/1373) | 2026-11-28 | `fix/checkcar-blur` -> `main` | Jā (`#1376`, `f4793490`) | Nav | Zaļš | **aizvērt** |
| [#1374](https://github.com/nilsvalainis/PROvin/pull/1374) | 2026-11-28 | `feat/faktu-parbaude-v2` -> `main` | Jā (`#1376`, `f4793490`) | Jā (6 faili) | Zaļš | **aizvērt** |
| [#1375](https://github.com/nilsvalainis/PROvin/pull/1375) | 2026-11-28 | `feat/signali-zetoni` -> `main` | Jā (`#1376`, `f4793490`) | Jā (3 faili) | Zaļš | **aizvērt** |
| [#1378](https://github.com/nilsvalainis/PROvin/pull/1378) | 2026-11-28 | `fix/audita-info-atstarpe` -> `main` | Jā (`#1380`, `d7790d1b`) | Nav | Zaļš | **aizvērt** |
| [#1379](https://github.com/nilsvalainis/PROvin/pull/1379) | 2026-11-28 | `feat/checkcar-visas-sadalas` -> `main` | Jā (`#1380`, `d7790d1b`) | Jā (3 faili) | Zaļš | **aizvērt** |
| [#1381](https://github.com/nilsvalainis/PROvin/pull/1381) | 2026-11-28 | `fix/checkcar-pdf-bez-servisiem` -> `main` | Jā (`#1384`, `914f5f5c`) | Jā (1 fails) | Zaļš | **aizvērt** |
| [#1382](https://github.com/nilsvalainis/PROvin/pull/1382) | 2026-11-28 | `fix/copilot-avoti-dileris` -> `main` | Jā (`#1384`, `914f5f5c`) | Nav | Zaļš | **aizvērt** |
| [#1383](https://github.com/nilsvalainis/PROvin/pull/1383) | 2026-11-28 | `feat/ctr-uzdevums` -> `main` | Jā (`#1384`, `914f5f5c`) | Jā (4 faili) | Zaļš | **aizvērt** |
| [#1445](https://github.com/nilsvalainis/PROvin/pull/1445) | 2026-12-02 | `feat/fona-darbi-2` -> `main` | Jā (`#1450`, `a09672c5`) | Jā (16 faili) | Zaļš | **aizvērt** |
| [#1446](https://github.com/nilsvalainis/PROvin/pull/1446) | 2026-12-02 | `feat/fona-darbi-3` -> `feat/fona-darbi-2` | Jā (`#1450`, `a09672c5`) | Jā (19 pret `main`; 0 pret bāzi) | Nav palaists (bāze nav `main`) | **aizvērt** |
| [#1448](https://github.com/nilsvalainis/PROvin/pull/1448) | 2026-12-02 | `feat/fona-darbi-4` -> `feat/fona-darbi-3` | Jā (`#1450`, `a09672c5`) | Jā (17 pret `main`; 0 pret bāzi) | Nav palaists (bāze nav `main`) | **aizvērt** |
| [#1449](https://github.com/nilsvalainis/PROvin/pull/1449) | 2026-12-02 | `feat/fona-darbi-5` -> `feat/fona-darbi-4` | Jā (`#1450`, `a09672c5`) | Jā (11 pret `main`; 0 pret bāzi) | Nav palaists (bāze nav `main`) | **aizvērt** |
| [#1487](https://github.com/nilsvalainis/PROvin/pull/1487) | 2026-12-03 | `feat/parklajums-apkopes` -> `main` | Nē | Nav | Zaļš | **sapludināt** |
| [#1488](https://github.com/nilsvalainis/PROvin/pull/1488) | 2026-12-03 | `fix/pdf-nav-datu-neitrals` -> `main` | Nē | Nav | Zaļš | **sapludināt** |
| [#1489](https://github.com/nilsvalainis/PROvin/pull/1489) | 2026-12-03 | `feat/admin-augsa-atsauksme` -> `main` | Nē | Jā (1 fails: `docs/komandu-zinojumi.md`) | Nav palaists (konflikts) | **atjaunot** |
| [#1491](https://github.com/nilsvalainis/PROvin/pull/1491) | 2026-12-03 | `fix/termins-skaidrojums-saliktam` -> `main` | Nē | Nav | Zaļš | **sapludināt** |
| [#1493](https://github.com/nilsvalainis/PROvin/pull/1493) | 2026-12-03 | `fix/mileage-country-carinfo` -> `main` | Nē | Nav | Procesā | **sapludināt** |

---

## Detalizēts izvērtējums pa PR

### 1. Vecs nesapludināts PR

#### [#1238](https://github.com/nilsvalainis/PROvin/pull/1238) - Izsoles bojājumu foto pie konkrētā bojājuma - PDF un admins
- **Zars:** `feat/izsoles-bojajumu-foto` -> `main` (2026-11-25, 8 faili, +349/-18).
- **Ko dara:** Piesaista izsoļu bojājumu fotogrāfijas konkrētajam bojājumam (zona/detaļa/veids), ja avota datos ir saite (piem., AUTO1 `DamagesV3[].subAreaImages` vai ligzdotas `http(s)` saites). Pievieno `ThecarapiPdfDamage.photoUrls?`, sīktēlu joslu zem bojājuma rindas klienta PDF (`lib/auction-lot-cards-html.ts`), bojājumu sīktēlus ar lightbox adminā (`components/admin/AdminThecarapiRecords.tsx`), kā arī `AuctionArchivePhoto.sourceUrl?` un 10 testus (`lib/auction-damage-photos.test.ts`).
- **Vai jau ieviests `main`:** **Nē.** `lib/auction-damage-photos.test.ts` neeksistē `main`, un `lib/thecarapi-pdf-model.ts` laukā `subAreaImages` šobrīd ir tikai ignorēto/izslēgto lauku sarakstā. Tikai 6% pievienoto rindu sakrīt ar `main`.
- **Konflikti:** **Jā (3 faili):** `lib/auction-lot-cards-html.ts`, `lib/cc-vin-pdf-html.ts`, `lib/thecarapi-pdf-model.ts`. Pēc 25.11 izsoļu PDF kartītes ir būtiski pārstrādātas (`#1357`, `#1358`, `#1402`, `#1468`).
- **Ieteikums:** **atjaunot** (ja sīktēlu piesaiste pie konkrētā bojājuma joprojām ir vēlama, jāpārbāzē un jāpielāgo pašreizējam izsoļu PDF maketam; ja nav prioritāte, var aizvērt).

---

### 2. PR, kas jau 100% sapludināti caur Paketi #1376 (`f4793490`, 2026-11-28)

Visi seši PR tika apvienoti un squash-sapludināti `main` zarā ar komitu `f4793490` («Pakete 28.11: signāli, faktu pārbaude v2, CheckCar blur, atsauksmes ķeksis (#1370-#1375) (#1376)»). Koda rindu salīdzinājums pret `f4793490` rāda **100% iekļaušanu** katram no sešiem PR.

#### [#1370](https://github.com/nilsvalainis/PROvin/pull/1370) - Signāli arī tad, kad dīlera dati nav pieejami
- **Zars:** `fix/signali-bez-dilera-datiem` -> `main` (2026-11-28, 5 faili, +225/-4).
- **Ko dara:** Ļauj dīlera pasūtījumā «Datu nav (atmaksa)» iekļaut atzīmētos signālus klienta e-pastā/ziņā (`dealerSignalsMessageBlock`, `AdminDealerSendDialog.tsx`, `lib/dealer-send-message.ts`).
- **Vai jau ieviests `main`:** **Jā** - 100% iekļauts `f4793490` (`#1376`), vēlāk papildināts `#1394` un `#1397`.
- **Konflikti:** **Jā (5 faili):** `components/admin/AdminDealerSendDialog.tsx`, `components/admin/OrderDetailWorkspace.tsx`, `lib/dealer-send-message.ts`, `lib/dealer-signals-bez-dilera-datiem.test.ts` (add/add), `lib/dealer-signals.ts`.
- **Ieteikums:** **aizvērt**.

#### [#1371](https://github.com/nilsvalainis/PROvin/pull/1371) - fix(pdf): dīlera datu pasūtījumam bez apskates ieteikumiem arī pilnajā PDF
- **Zars:** `fix/apskate-tuksa-nerada` -> `main` (2026-11-28, 5 faili, +22/-9, 3 komiti).
- **Ko dara:** Paslēpj «Ieteikumi klātienes apskatei» dīlera datu pasūtījumam arī pilnā PDF ceļā, pārdēvē «EXTRA · Papildu dati» par «Citi avoti» un izņem «eksperta slēdziens» no `messages/lv/meta.json`.
- **Vai jau ieviests `main`:** **Jā** - 100% iekļauts `f4793490` (`#1376`) un joprojām 100% sakrīt ar `origin/main` (19/19 pievienotās rindas).
- **Konflikti:** **Nav** (tīrs nulles izmaiņu apvienojums).
- **Ieteikums:** **aizvērt**.

#### [#1372](https://github.com/nilsvalainis/PROvin/pull/1372) - AUDITS forma: «Lūgt Google atsauksmi» kā vecajā formā
- **Zars:** `fix/audits-forma-atsauksme` -> `main` (2026-11-28, 8 faili, +146/-15).
- **Ko dara:** Pievieno jaunajai AUDITS sūtīšanas formai nākamās darba dienas Google atsauksmes rindas kontroli, nevis e-pasta tekstu atskaitē (`AdminAuditSendDialog.tsx`, `notify-report-ready`, `order-client-marks`).
- **Vai jau ieviests `main`:** **Jā** - 100% iekļauts `f4793490` (`#1376`), vēlāk attīstīts `#1432`.
- **Konflikti:** **Jā (4 faili):** `app/api/admin/notify-report-ready/route.ts`, `components/admin/AdminAuditSendDialog.test.tsx`, `components/admin/AdminAuditSendDialog.tsx`, `components/admin/OrderDetailWorkspace.tsx`.
- **Ieteikums:** **aizvērt**.

#### [#1373](https://github.com/nilsvalainis/PROvin/pull/1373) - fix(checkcar): ūdenszīmes josla izpludināta (blur)
- **Zars:** `fix/checkcar-blur` -> `main` (2026-11-28, 2 faili, +23/-10).
- **Ko dara:** Nomaina CheckCar ūdenszīmes slēpšanas mozaīku uz Gaussian blur joslu (`lib/checkcar-watermark-cover.ts`).
- **Vai jau ieviests `main`:** **Jā** - 100% iekļauts `f4793490` (`#1376`) un 100% sakrīt ar `origin/main` (20/20 rindas).
- **Konflikti:** **Nav**.
- **Ieteikums:** **aizvērt**.

#### [#1374](https://github.com/nilsvalainis/PROvin/pull/1374) - Faktu pārbaude v2: PDF teksti un tulkojumi, papildu fakti, AI pārbaude, nedēļas kopsavilkums
- **Zars:** `feat/faktu-parbaude-v2` -> `main` (2026-11-28, 23 faili, +1382/-46).
- **Ko dara:** Pievieno PDF tulkojumu salīdzināšanu pret LV (`lib/pdf-translation-fact-check.ts`), papildu faktu pārbaudi (`lib/fact-check-extra-facts.ts`), AI pārbaudi, pretrunu atgriezeniskās saites API un nedēļas kopsavilkuma maršrutu (`/api/cron/contradiction-dismissed-digest`).
- **Vai jau ieviests `main`:** **Jā** - 100% iekļauts `f4793490` (`#1376`), vēlāk papildināts `#1386` u.c.
- **Konflikti:** **Jā (6 faili):** `components/admin/AdminFactCheckPanel.test.tsx`, `components/admin/AdminFactCheckPanel.tsx`, `components/admin/OrderDetailWorkspace.tsx`, `lib/fact-check-extra-facts.ts` (add/add), `lib/fact-check-suggested-fix.ts`, `lib/unit-facts/types.ts`.
- **Ieteikums:** **aizvērt**.

#### [#1375](https://github.com/nilsvalainis/PROvin/pull/1375) - Dīlera PDF: signālu žetoni 1. lapā (makets B)
- **Zars:** `feat/signali-zetoni` -> `main` (2026-11-28, 4 faili, +230/-1).
- **Ko dara:** Izvada ķeksēto signālu žetonus dīlera PDF 1. lapas vāka kartītē ar krāsu toņiem un ikonām (`lib/client-report-html.ts`, `lib/dealer-signals.ts`, `lib/pdf-dealer-section-cover.ts`).
- **Vai jau ieviests `main`:** **Jā** - 100% iekļauts `f4793490` (`#1376`), vēlāk pielāgots `#1390`/`#1394`.
- **Konflikti:** **Jā (3 faili):** `lib/client-report-html.ts`, `lib/dealer-signals-hero-chips.test.ts` (add/add), `lib/dealer-signals.ts`.
- **Ieteikums:** **aizvērt**.

---

### 3. PR, kas jau 100% sapludināti caur Paketi #1380 (`d7790d1b`, 2026-11-28)

Abi PR tika apvienoti un squash-sapludināti `main` zarā ar komitu `d7790d1b` («Pakete 28.11 vakars: CheckCar pilnā ielase + audita rindas atstarpes (#1378, #1379) (#1380)»).

#### [#1378](https://github.com/nilsvalainis/PROvin/pull/1378) - fix(dilera-pdf): audita info rindai lielākas atstarpes
- **Zars:** `fix/audita-info-atstarpe` -> `main` (2026-11-28, 1 fails, +1/-1).
- **Ko dara:** Palielina augšējo un apakšējo atstarpi rindai «Detalizētu pārbaudi piedāvā PROVIN AUDITS» dīlera PDF (`lib/client-report-html.ts`).
- **Vai jau ieviests `main`:** **Jā** - 100% iekļauts `d7790d1b` (`#1380`) un 100% sakrīt ar `origin/main`.
- **Konflikti:** **Nav**.
- **Ieteikums:** **aizvērt**.

#### [#1379](https://github.com/nilsvalainis/PROvin/pull/1379) - feat(checkcar): pilna atskaite - servisi, «Citi dati», visi nobraukumi un izsoles
- **Zars:** `feat/checkcar-visas-sadalas` -> `main` (2026-11-28, 13 faili, +3212/-10).
- **Ko dara:** Paplašina `/api/admin/checkcar-import` un `cc_vin` bloku ar pilnu CheckCar `__NUXT__` datu nolasīšanu (visi nobraukumi, servisa ieraksti, tehniskā specifikācija, izsoļu vēsture, fixtūras un testi).
- **Vai jau ieviests `main`:** **Jā** - 100% iekļauts `d7790d1b` (`#1380`), vēlāk koriģēts `#1381`/`#1384` un `#1440`.
- **Konflikti:** **Jā (3 faili):** `lib/cc-vin-pdf-html.ts`, `lib/checkcar-report-data.test.ts` (add/add), `lib/checkcar-report-data.ts` (add/add).
- **Ieteikums:** **aizvērt**.

---

### 4. PR, kas jau 100% sapludināti caur Paketi #1384 (`914f5f5c`, 2026-11-28)

Visi trīs PR tika apvienoti un squash-sapludināti `main` zarā ar komitu `914f5f5c` («Pakete 28.11 nakts: CheckThisReg uzdevums, Copilot avoti, izsoļu PDF (#1381-#1383) (#1384)»).

#### [#1381](https://github.com/nilsvalainis/PROvin/pull/1381) - fix(izsoļu arhīvs PDF): bez servisa ierakstiem un tehniskās specifikācijas
- **Zars:** `fix/checkcar-pdf-bez-servisiem` -> `main` (2026-11-28, 2 faili, +8/-19).
- **Ko dara:** Izslēdz CheckCar servisa ierakstus un «Citi dati» sadaļu no klienta PDF (atstājot datus tikai adminā).
- **Vai jau ieviests `main`:** **Jā** - 100% iekļauts `914f5f5c` (`#1384`), vēlāk papildināts `#1440` (lauku ķekši PDF izvēlei).
- **Konflikti:** **Jā (1 fails):** `lib/cc-vin-pdf-html.ts`.
- **Ieteikums:** **aizvērt**.

#### [#1382](https://github.com/nilsvalainis/PROvin/pull/1382) - fix(copilot): mērķa avoti pēc noklusējuma tikai Dīleris + «Visi»
- **Zars:** `fix/copilot-avoti-dileris` -> `main` (2026-11-28, 2 faili, +24/-7).
- **Ko dara:** Iestata Copilot mērķa avotiem noklusējumu tikai uz dīlera datiem un pievieno ķeksi «Visi» (`AdminOrderCopilotPanel.tsx`, `lib/admin-copilot-types.ts`).
- **Vai jau ieviests `main`:** **Jā** - 100% iekļauts `914f5f5c` (`#1384`) un 100% sakrīt ar `origin/main`.
- **Konflikti:** **Nav**.
- **Ieteikums:** **aizvērt**.

#### [#1383](https://github.com/nilsvalainis/PROvin/pull/1383) - CheckThisReg uzdevums adminā - pasūtījuma kartīte + saraksta josla (makets C)
- **Zars:** `feat/ctr-uzdevums` -> `main` (2026-11-28, 13 faili, +1035/-15).
- **Ko dara:** Pievieno automātisku CheckThisReg uzdevuma kartīti pasūtījuma lapā un joslu sarakstā, ja dīlera ielase atgriež «datu nav» stiprai markai (`AdminCheckThisRegTask.tsx`, `lib/checkthisreg-task*.ts`, `/api/admin/dealer-data/checkthisreg`).
- **Vai jau ieviests `main`:** **Jā** - 100% iekļauts `914f5f5c` (`#1384`), vēlāk pilnveidots `#1385` (`ea8697c9`).
- **Konflikti:** **Jā (4 faili):** `components/admin/AdminCheckThisRegChip.tsx`, `components/admin/AdminCheckThisRegTask.tsx` (add/add), `components/admin/AdminOrdersTable.tsx`, `lib/checkthisreg-task.ts` (add/add).
- **Ieteikums:** **aizvērt**.

---

### 5. Stacked PR sērija, kas jau sapludināta caur Paketi #1450 (`a09672c5`, 2026-12-03)

Visi četri fona darbu PR veido stacked ķēdi (`feat/fona-darbi-2` -> `-3` -> `-4` -> `-5`) un jau ir apvienoti un squash-sapludināti `main` zarā ar PR `#1450` (`a09672c5`, «Fona darbi 2-5 (#1445, #1446, #1448, #1449)»). Salīdzinājums pret `a09672c5` un `origin/main` apstiprina, ka visa funkcionalitāte ir `main` (nelielās atšķirības `#1445`/`#1446` pret `a09672c5` ir tikai nākamie stacked soļi no `#1448`/`#1449`, kuri paši ir 100% `main`, kā arī vēlāks labojums `#1476`).

#### [#1445](https://github.com/nilsvalainis/PROvin/pull/1445) - Fona darbi 2: OneAuto, ASV un Speckr ielāde serverī
- **Zars:** `feat/fona-darbi-2` -> `main` (2026-12-02, 28 faili, +1532/-250).
- **Ko dara:** Pārnes OneAuto, ASV un Speckr ielādi uz servera fona darbiem (`bg-jobs`) ar drošu bloka ierakstu melnrakstā (`lib/admin-order-draft-block-write*.ts`).
- **Vai jau ieviests `main`:** **Jā** (`#1450`, `a09672c5`; OneAuto fona darbs vēlāk papildināts `#1476`).
- **Konflikti:** **Jā (16 faili pret `main`)**, t.sk. `bg-jobs`, `OrderDetailWorkspace.tsx`, `docs/komandu-zinojumi.md` un `add/add` uz jaunajiem failiem.
- **Ieteikums:** **aizvērt**.

#### [#1446](https://github.com/nilsvalainis/PROvin/pull/1446) - Fona darbi 3: PDF parsēšana, CSDD, VIN SCAN bildes, AI komentāri, TheCarApi un JoJ serverī
- **Zars:** `feat/fona-darbi-3` -> `feat/fona-darbi-2` (2026-12-02, 23 faili, +2388/-389).
- **Ko dara:** Pārnes 9 papildu darbības (avotu PDF parsēšana, CSDD, VIN SCAN foto, AI komentāri, TheCarApi, JoJ) uz servera fona darbiem (`lib/admin-bg-jobs-order-tasks*.ts`, `lib/vendor-pdf-parse-core.ts`).
- **Vai jau ieviests `main`:** **Jā** (`#1450`, `a09672c5`).
- **Konflikti:** Pret savu stacked bāzi `feat/fona-darbi-2` **nav**, bet pret `main` **19 konfliktu faili**.
- **Ieteikums:** **aizvērt**.

#### [#1448](https://github.com/nilsvalainis/PROvin/pull/1448) - Fona darbi 4: orderEdits droša apvienošana un pārējie AI lauki serverī
- **Zars:** `feat/fona-darbi-4` -> `feat/fona-darbi-3` (2026-12-02, 15 faili, +1139/-187).
- **Ko dara:** Ievieš lauku līmeņa `orderEdits` apvienošanu (`lib/admin-order-edits-merge.ts`) un pārnes atlikušos AI laukus uz servera fona darbiem.
- **Vai jau ieviests `main`:** **Jā** (`#1450`, `a09672c5`).
- **Konflikti:** Pret savu stacked bāzi `feat/fona-darbi-3` **nav**, bet pret `main` **17 konfliktu faili**.
- **Ieteikums:** **aizvērt**.

#### [#1449](https://github.com/nilsvalainis/PROvin/pull/1449) - Fona darbi 5: FlashMax fonā kā soļu ķēde
- **Zars:** `feat/fona-darbi-5` -> `feat/fona-darbi-4` (2026-12-02, 15 faili, +1602/-19).
- **Ko dara:** Pārnes FlashMax secīgos AI soļus uz servera `flashmax_chain` fona darbu (`lib/admin-bg-jobs-flashmax*.ts`).
- **Vai jau ieviests `main`:** **Jā** (`#1450`, `a09672c5`, 100% sakrīt ar `origin/main`).
- **Konflikti:** Pret savu stacked bāzi `feat/fona-darbi-4` **nav**, bet pret `main` **11 konfliktu faili**.
- **Ieteikums:** **aizvērt**.

---

### 6. Svaigi 2026-12-03 PR (nav `main`)

#### [#1487](https://github.com/nilsvalainis/PROvin/pull/1487) - Dīlera pārklājums: «no X. gada» pēc APKOPJU ierakstiem
- **Zars:** `feat/parklajums-apkopes` -> `main` (2026-12-03, 8 faili, +636/-55).
- **Ko dara:** Pievieno dīlera pārklājuma zināšanu bāzei tiešo apkopju pazīmi `svc` un `svcFromYear` (nobraukums/komplektācija bez apkopes neskaitās), atjauno klienta tekstus LV/EN/RU/DE, admina «Pieredze» rindu un pārrēķina `data/dealer-coverage-kb.json`.
- **Vai jau ieviests `main`:** **Nē** (tikai daļēja pārklāšanās ar bāzes JSON).
- **Konflikti:** **Nav** (`MERGEABLE`, jau atjaunots pret `origin/main`).
- **Ieteikums:** **sapludināt** (CI `test: SUCCESS`; jāsaņem Nila apstiprinājums tekstiem - PR aprakstā norādīts «NESAPLUDINĀT - gaida Nila skatu uz tekstiem»).

#### [#1488](https://github.com/nilsvalainis/PROvin/pull/1488) - Klienta PDF: «Nav datu» neitrāli pelēkā (sarkans tikai riskam)
- **Zars:** `fix/pdf-nav-datu-neitrals` -> `main` (2026-12-03, 5 faili, +25/-7).
- **Ko dara:** Nomaina datu trūkuma bez riska šūnas klienta PDF (dīlera kopsavilkuma «Nav datu», izsoļu vēstures trūkstošie lauki) uz neitrāli pelēku fonu (`#EEF0F3` / `ah-gray`), atstājot sarkano tikai reāliem riskiem.
- **Vai jau ieviests `main`:** **Nē.**
- **Konflikti:** **Nav** (`MERGEABLE/CLEAN`, CI `test: SUCCESS`).
- **Ieteikums:** **sapludināt** (tīrs un zaļš; aprakstā aģenta atzīme «NESAPLUDINĀT» koordinatora apvienošanai/apstiprināšanai).

#### [#1489](https://github.com/nilsvalainis/PROvin/pull/1489) - PRO admins: pasūtījuma augša trīs rindās, atsauksmes kartīte minimāla, saraksta rīkjosla kompaktāka
- **Zars:** `feat/admin-augsa-atsauksme` -> `main` (2026-12-03, 15 faili, +492/-255).
- **Ko dara:** Pārkārto PRO pasūtījuma desktop augšu 3 rindās, padara «Atsauksme un audits» kartīti minimālu (2 rindas + izvēršamas «Detaļas») un sablīvē pasūtījumu saraksta rīkjoslu pēc Nila apstiprinātajiem maketiem (03.12). Pievieno testus (`AdminOrderTopBar.test.tsx` u.c.).
- **Vai jau ieviests `main`:** **Nē.**
- **Konflikti:** **Jā (1 fails):** tikai `docs/komandu-zinojumi.md`. Nevienā koda vai testa failā konfliktu nav. Konflikta dēļ CI `test` darbplūsma netika palaista.
- **Ieteikums:** **atjaunot** (atrisināt vienīgo konfliktu `docs/komandu-zinojumi.md`, palaist CI un pēc Nila apstiprinājuma sapludināt).

#### [#1491](https://github.com/nilsvalainis/PROvin/pull/1491) - Servisa termina skaidrojums arī saliktā darbu rindā
- **Zars:** `fix/termins-skaidrojums-saliktam` -> `main` (2026-12-03, 4 faili, +128/-12).
- **Ko dara:** Papildina `lib/service-term-meanings.ts` ar `serviceTermNoteSegments`, lai servisa terminu skaidrojumi PDF (`lib/pdf-dealer-service-visits.ts`) parādītos arī saliktās darbu rindās (atdalītāji `,`, `;`, ` / `), bez dublēšanās vienā vizītē un saderīgi ar tikko sapludināto BEV parametru (`#1484`).
- **Vai jau ieviests `main`:** **Nē.**
- **Konflikti:** **Nav** (`MERGEABLE/CLEAN`, CI `test: SUCCESS`, jau ietver `#1484` `bev` parametru).
- **Ieteikums:** **sapludināt** (pēc koordinatora pārbaudes; gatavs sapludināšanai).

#### [#1493](https://github.com/nilsvalainis/PROvin/pull/1493) - PDF rādījuma valsts: car.info nav Zviedrijas avots
- **Zars:** `fix/mileage-country-carinfo` -> `main` (2026-12-03, 3 faili, +24/-4).
- **Ko dara:** Papildinājums tikko sapludinātajiem `#1482` un `#1485`: `lib/mileage-row-country.ts` vairs nepiešķir Zviedriju (`SE`) tikai pēc avota nosaukuma `car.info` / `biluppgifter` (jo `car.info` tirgus var būt arī DK/NO/FI), atstājot `SE` pēc avota tikai `Transportstyrelsen`.
- **Vai jau ieviests `main`:** **Nē.**
- **Konflikti:** **Nav** (`MERGEABLE`, jau atjaunots pret `origin/main`).
- **Ieteikums:** **sapludināt** (tiklīdz CI `test` pabeigsies zaļš un koordinators būs pārbaudījis).
