# IRISS CSDD (TTR) servera skripti - Hetzner 37.27.149.106

Repo kopija servera skriptiem pavadzīmju automātikai. Bez piekļuves datiem: tokeni tikai `/etc/iriss-ttr/env` (root 600).
Neaiztiek: `provin-csdd-vpn`, `provin-csdd-relay`, `provin-listings*`, `provin-mnt*`, caddy.

Dežūra (uzraugs un Claude aģents, noklusējumā izslēgta): `README-dezura.md`.

## Esošais (serverī, ne repo)

- `iriss-vpn` (systemd, openconnect, `tun-iriss`, disabled). Līdz 19.11 VPN konts bija kopīgs ar Nilu; kopš 19.11 serverim ir savs konts (sk. «Servera VPN konts»).
- Playwright serveris `/root/iriss-ttr/srv.js` (127.0.0.1:9333), `main.js`, `jx.js`, `probe.js` (22.10 pārbaude: `refill.js`/`save.js` serverī NAV, tie ir šajā mapē).

## CSDD pieslēgšanās drošinātājs (22.12)

Incidents 19.-22.12: serverī palika veca parole, un abi servisi to sūtīja 20-31 reizi dienā - konts bloķējās atkārtoti.
Tagad `iriss-waybill-worker` un `csdd-registrs` lieto vienu failu `ctl/csdd-login-guard.cjs` un vienu stāvokļa mapi
`/var/lib/csdd-login-guard/` (`IRISS.json`, `DZA.json`; root 600). Konti ir neatkarīgi.

- **Viens noraidījums = konts apturēts abos servisos.** Pats neatsākas: ne pēc laika, ne pēc restarta, ne pēc paroles faila maiņas.
- Mēģinājums tiek ierakstīts diskā PIRMS formas nosūtīšanas; divi servisi vienlaikus vienam kontam nepieslēdzas.
- Avārija, taimauts vai sakaru kļūda pēc nosūtīšanas = neskaidrs rezultāts = apturēts.
- Stāvokļa faila nav, tas ir bojāts vai nav ierakstāms = pieslēgšanās nenotiek. **Tāpēc arī pēc pirmās uzstādīšanas abi konti ir
  apturēti**, līdz katram dod `allow-once`.
- Apturētam kontam: periodiskā sinhronizācija un `csdd-registrs` pārlūku nepalaiž (ja apturēti abi - arī VPN neprasa); pavadzīmes
  darbs uzreiz beidzas ar kļūdu latviski, kāpēc un ka pavadzīme NAV izveidota.
- Žurnālā vienreiz `csdd_konts_apturets`: konts, veids (`rejected` noraidīts, `password_change` CSDD prasa paroles maiņu,
  `unexpected_page` neparedzēta lapa, `unclear` neskaidrs) un CSDD redzamais kļūdas teksts bez lietotājvārda, paroles un lauku vērtībām.
  Nilam to paziņo worker caur serveri (sk. «Darba rezultāts un drošība»).
- `CSDD_LOGIN_GUARD_DIR` ir tikai testiem: ja to iestata vienam servisam, drošinātājs vairs nav kopīgs.
- Drošinātājs neattiecas uz cilvēka pieslēgšanos un uz vecajiem ar roku palaižamajiem skriptiem, kas paši lasa paroles failu.

```
node /root/iriss-ttr/ctl/csdd-login-ctl.mjs status                  # stāvoklis, piekļuves fails, liekās kopijas (bez vērtībām)
node /root/iriss-ttr/ctl/csdd-login-ctl.mjs allow-once IRISS|DZA    # atļauj tieši VIENU mēģinājumu vienam kontam
node /root/iriss-ttr/ctl/csdd-login-ctl.mjs stop IRISS|DZA          # aptur kontu abos servisos
```

`allow-once`: izdodas -> konts atkal darbojas; neizdodas -> atkal apturēts.

### Viens piekļuves avots

Abi servisi failu izvēlas vienādi (`credentialSource`):

| Konts | Vienīgais fails (root 600, `CSDD_USER=` / `CSDD_PASS=`) | Mainīgais (ja iestatīts, lieto tikai to) | Vecās vietas (tikai, ja augšējā nav) |
| --- | --- | --- | --- |
| IRISS | `/etc/iriss-ttr/csdd-iriss.env` | `CSDD_TTR_ENV_FILE` | `/root/iriss-ttr/.env`, `/root/iriss-ttr/creds` |
| DZA | `/etc/iriss-ttr/csdd-dza.env` | `CSDD_TTR_ENV_FILE_DZA` | `/root/iriss-ttr/creds-autoapkope-dza` |

Mainīgie `/etc/iriss-ttr/env` un `/etc/csdd-registrs.env` drīkst būt vai nebūt, bet tiem jārāda uz vienu un to pašu failu.
`CSDD_USER`/`CSDD_PASS` tieši servisa vidē vairs netiek lasīti. Paroli maina TIKAI šajā vienā failā.

### Droša atsākšana (pēc apturēšanas vai pirmās uzstādīšanas)

1. Servisi izslēgti: `systemctl disable --now iriss-waybill-worker csdd-registrs.timer` un `systemctl stop csdd-registrs.service`.
2. Cilvēks pārlūkā pārliecinās, ka konts nav bloķēts un parole der; ja CSDD prasa jaunu paroli - nomaina.
3. Jauno paroli ieraksta vienā avotā (tabula augstāk). `csdd-login-ctl.mjs status`: pareizais fails, svaigs maiņas laiks; liekās kopijas izdzēš.
4. VPN vadība bez automātikas: `systemctl start iriss-vpn-ctl` (pats CSDD kontā nepieslēdzas).
5. Viens mēģinājums VIENAM kontam (otrs paliek apturēts), 08:00-19:00 Rīgas laikā:

   ```
   node /root/iriss-ttr/ctl/csdd-login-ctl.mjs allow-once IRISS
   systemd-run --wait --collect --pipe -p EnvironmentFile=/etc/iriss-ttr/env /usr/bin/node /root/iriss-ttr/ctl/plates-sync-now.mjs
   node /root/iriss-ttr/ctl/csdd-login-ctl.mjs status
   ```

6. `IRISS: drīkst pieslēgties` -> tālāk. `APTURĒTS` -> STOP: izlasa CSDD tekstu, `allow-once` nedod, kamēr cēlonis nav novērsts ar roku.
   `atļauts VIENS mēģinājums` -> forma nav nosūtīta (piem. nav VPN); atļauja vēl spēkā.
7. 3.-6. solis kontam DZA.
8. Tikai tad automātika: `systemctl enable --now iriss-vpn-ctl iriss-waybill-worker`; pēc stundas bez kļūdām `systemctl enable --now csdd-registrs.timer`.

## Darba rezultāts un drošība bez cilvēka blakus (22.12, 1. posms)

Katrs paņemtais darbs beidzas ar vienu no šiem (`result` laukā `outcome`), un worker neko automātiski neatkārto:

| Rezultāts | Kad drīkst to teikt | Lietotājam |
| --- | --- | --- |
| izdota | numurs nolasīts lapā vai atrasts CSDD pēc numura (numurzīme, VIN, derīgums) | numurs, PDF |
| `not_created` | Saglabāt nav spiests, VAI CSDD pateica atteikumu + nākamie 3 numuri neeksistē + tajā pašā brīdī meklēšana atrod zināmu numuru | «Pavadzīme NAV izveidota: ...»; drīkst «Atkārtot» |
| `unknown` | viss pārējais: taimauts, pazudusi atbilde, avārija pēc Saglabāt vai «Pārtraukt» vidū | «NAV ZINĀMS, vai ... Pārbaudi CSDD»; lock paliek |
| `stopped_not_created` | vecā pārtraukta, jaunās nav | «STEIDZAMI: P0... ir pārtraukta, jaunā NAV izveidota» |

- **Aizstāšana:** `stop.js` vispirms (`preflightNew`) atrod visu jaunajai - aktu vai marku, modeli, maršrutu, pārstāvi, tirdzniecības vietu,
  CSDD nodaļu - un pārbauda 30 min dublikātu sargu. Kaut kā nav -> vecā paliek spēkā. Vienīgais, ko pirms tam nevar pārbaudīt:
  vai CSDD atbrīvos pašu numurzīmi.
- **Avārija, restarts, servera 500:** `state/waybill-jobs/<jobId>.job.json` glabā paņemto darbu un rezultātu, līdz serveris to apstiprina.
  Pēc palaišanas un ik minūti `recoverJobs` nosūta nenosūtīto, CSDD nepieslēdzoties. SIGTERM ļauj solim beigties (līdz 80 s).
- **Poga «Pārtraukt»** (`action: stop_waybill`): tas pats `stop.js` ar `stopOnly` tikai apstiprinātajam numuram. B192-7 - cilvēks.
- **CSDD konts apturēts:** worker ik ciklā nolasa drošinātāja failu un ziņo `POST /api/iriss/aivars/ttr {csddAccountStopped}`; serveris Nilam
  sūta push un e-pastu vienreiz uz apturēšanu. Neizdevušos ziņojumu atkārto ik minūti; pieslēgšanos tas neizraisa. Ja worker ir izslēgts,
  ziņojuma nav.
- **Bez periodiskas CSDD lasīšanas un VPN turēšanas** (noklusējums): CSDD lasa pirms/pēc darba un ar `plates-sync-now.mjs`. Ja kāds
  izraksta tieši CSDD, portāls to redz tikai pēc nākamās nolasīšanas; pirms Saglabāt to vienalga pārbauda.
- **VPN:** neizdevusies ieslēgšana -> 30 min pauze, pēc otrās pēc kārtas `409 vpn_start_blocked`, līdz cilvēks pārstartē `iriss-vpn-ctl`.
  systemd pats VPN nepārstartē (`Restart=no` abos drop-in).

### Uzstādīšana (cilvēks; servisi pirms tam izslēgti)

1. Vispirms Vercel production ar servera daļu (portāls saprot `outcome`, `stop_waybill`, `csddAccountStopped`), tikai tad šie skripti.
2. `/etc/iriss-ttr/env`: izdzēs `IRISS_VPN_HOLD`, `IRISS_VPN_HOLD_247`, `IRISS_CSDD_SYNC_PERIODIC` (noklusējums ir drošais).
3. `bash install-vpn-ctl.sh`, `bash install-waybill-scripts.sh`, `bash install-waybill-worker.sh` (izslēgtus servisus neieslēdz).
4. `systemctl show iriss-vpn -p Restart` = `no`; `systemctl show iriss-waybill-worker -p Restart` = `always`.
5. Tālāk «Droša atsākšana».

## VPN lease (`iriss-vpn-ctl`)

- `iriss-vpn` saņem `Restart=no` (drop-in `iriss-vpn-no-restart.conf`): ja Nils pieslēdzas, serveris tiek izmests un neatkārto.
- `vpn-ctl.mjs` (127.0.0.1:9334, tikai lokāli):
  - `POST /lease` - ieslēdz VPN (ja nav) un pagarina lease līdz now + idle. 409 `vpn_blocked_manual`, ja pēdējās 30 min Nils paņēma VPN.
  - `POST /release` - darbs beidzies (worker to sauc `finally` blokā pēc katra darba): lease saīsina līdz ~1 min, tad idle stop.
  - `POST /stop` - atslēdz uzreiz.
  - `GET /status`.
- Noklusējums (22.12): VPN tikai darbam - idle autostop `IRISS_VPN_IDLE_MIN` (15-30, noklusējums 20) min, pēc worker darba ~1 min.
- **Hold (tikai ar `IRISS_VPN_HOLD=1`; Nils 23.10)**: VPN tiek turēts pastāvīgi, lai sistēma vienmēr redz CSDD stāvokli
  (j13: CSDD numuru `sync.js` tieši pirms un pēc katra pavadzīmes darba + periodiski TIKAI 08:00-19:00 Europe/Riga ik ~60-75 min
  ar nejaušu nobīdi, ne uz apaļām minūtēm, tikai ja VPN jau ieslēgts (`csdd-sync-schedule.mjs`). Naktī neko. `IRISS_CSDD_SYNC_MIN` vairs nav.)
  **Nakts (19:00-08:00)**: hold netiek turēts. Mūsu turētu VPN pēc lease beigām `vpn-ctl` atslēdz (`lastStopReason` `night`, bez 30 min
  bloķējuma); pavadzīmes pieprasījums naktī strādā (pieslēdz, pēc darba `/release` ~1 min, tad atslēdz). Ārēji ieslēgtu VPN neaiztiek.
  Atlaiž TIKAI: admin "Man vajag VPN" / `POST /stop` / Aivara `vpnoff.sh` (vai `run.sh` autostop), vai ja Nils pieslēdzas
  pats un izmet serveri (`lastStopReason` `kicked`; systemd Result nav "success"). Tad serveris pats NEPIESLĒDZAS (nav cilpas):
  nākamais pavadzīmes pieprasījums (`POST /lease {"purpose":"waybill"}`) pieslēdz un tur atkal (numuru pārbauda pirms darba).
  Citi `/lease` (nakts reģistrs) pēc atslēgšanas/izmešanas gaida 30 min (`blocked`); worker skatās `blockedForWaybill`.
  `POST /release` hold režīmā dienā VPN neatlaiž (naktī - atlaiž). Aivara `run.sh`/`run2.sh`/`vpnoff.sh` strādā kā līdz šim (ja tie VPN aptur -
  serveris to neatjauno līdz nākamajam pavadzīmes pieprasījumam).
- `IRISS_VPN_HOLD_247=1`: hold arī naktī; bez `IRISS_VPN_HOLD=1` neko nemaina.
- Admin poga "Man vajag VPN" (`/admin/iriss/pavadzimes`) -> `POST /api/admin/iriss/vpn` -> serveris to nolasa ik 10 s (`GET /api/iriss/aivars/ttr`, Aivara Bearer) un atslēdz VPN. Statusu serveris ziņo `POST /api/iriss/aivars/ttr` (pie izmaiņām un ik 5 min).
- Serveris nav publiski sasniedzams: jauns caddy maršruts nav vajadzīgs.

`/etc/iriss-ttr/env`:

```
IRISS_API_BASE=https://www.provin.lv
IRISS_AIVARS_API_TOKEN=<tas pats, kas Vercel IRISS_AIVARS_API_TOKEN>
IRISS_VPN_IDLE_MIN=20
# IRISS_WAYBILL_ANNUL_LIVE=0 vienmēr (anulēšana izslēgta)
# 22.12: IRISS_VPN_HOLD, IRISS_VPN_HOLD_247 un IRISS_CSDD_SYNC_PERIODIC nav (VPN un CSDD lasīšana tikai darbam)
```

### Servera VPN konts (19.11)

Serverim ir savs ĪRISS VPN konts (vairs neizmet Nilu/Tomu un otrādi). Vērtības repo nav un netiek drukātas.
- Piekļuve: `/root/iriss-vpn/creds-server` (root 600).
- Drop-in `/etc/systemd/system/iriss-vpn.service.d/20-servera-konts.conf` (paraugs `iriss-vpn-servera-konts.conf`): `StandardInput=file:/root/iriss-vpn/creds-server`
  (openconnect parole no stdin) + `Restart=no` (22.12; agrāk `on-failure` ar nederīgu paroli pieslēgtos bez gala).
- Pēc maiņas: `systemctl daemon-reload && systemctl restart iriss-vpn-ctl`; pārbaude `curl -s http://127.0.0.1:9334/status`.
- Atcelšana: dzēš drop-in `20-servera-konts.conf`, `systemctl daemon-reload`, restart `iriss-vpn-ctl`.

### Lokālo portu aizsargs (`iriss-srv-guard`, 18.11)

`srv.js` (127.0.0.1:9333) un `vpn-ctl` (127.0.0.1:9334) nav autentifikācijas, tāpēc iptables OUTPUT likums `-o lo` atļauj tos sasniegt
tikai root (citiem lietotājiem REJECT). Vienība: `iriss-srv-guard.service` (oneshot, RemainAfterExit; idempotents - `iptables -C` pirms `-I`).

```
install -m 644 iriss-srv-guard.service /etc/systemd/system/iriss-srv-guard.service
systemctl daemon-reload && systemctl enable --now iriss-srv-guard
iptables -S OUTPUT | grep -E 'dport (9333|9334)'   # 2 REJECT likumi
```

Atcelšana: `systemctl disable --now iriss-srv-guard` (ExecStop noņem likumus).

### Anulēšana VIENMĒR izslēgta

`IRISS_WAYBILL_ANNUL_LIVE=0` (vai nav iestatīts) - vienmēr. Worker `annul.js` nepalaiž nekad (arī ar `=1`).

### Aizstāšana: vispirms «Pārtraukt», tad jaunā (Nils 20.11, A)

Jauna pavadzīme uz aizņemta numura, kad lietotājs apstiprināja aizstāt tieši šo veco (darbā `auto.replace.waybillNo` =
`replaceWaybillNo`, Vercel `IRISS_WAYBILL_AUTO_REPLACE=1`): worker pats izpilda `stop.js`. Kārtība: VPN lease -> `sync.js`
(numuram jābūt tieši vienai aktīvai - apstiprinātajai) -> `stop.js` (CSDD «Pārtraukt!», tas pats solis kā Aivara «Pārtraukt»;
nekad «Anulēt», nekad «Paziņot klientam») -> `sync.js` (vecā vairs nav aktīva; momentuzņēmums uz Vercel) -> `refill.js` ->
`save.js`. Ja «Pārtraukt» neizdodas vai pēc tā nav pārliecības - jaunā NAV izrakstīta, rezultāts ar iemeslu (sk. «Darba rezultāts un drošība»).
Lokālā pārbaude: numurs `P\d{5,6}`, sakrīt ar lietotāja apstiprināto, ir starp firmas zināmajiem numuriem (`knownWaybills`);
B192-7 - tikai ar roku. Izslēgt: `/etc/iriss-ttr/env` `IRISS_WAYBILL_REPLACE_STOP=0` (tad to dara cilvēks CSDD).

### Ātrums: adaptīvs poll + silts pārlūks (Nils 20.11)

- **Poll**: worker aptaujā Vercel ik 2 s, kad pēdējās 15 min izveidots pieprasījums vai pēdējās 6 min atvērta Pavadzīmju lapa
  (serveris atbildē dod `pollMs`; lapas atzīme `iriss-ttr-control` `ui.pageSeenAt`, raksta ne biežāk kā reizi 3 min), citādi ik 10 s.
  Worker pats paliek ātrs 15 min pēc sava darba. Ienākošu portu nav: worker tikai izsauc `https://www.provin.lv`.
- **Silts pārlūks** (`IRISS_WAYBILL_WARM_BROWSER`, noklusējumā ieslēgts): `sync`/`stop`/`fill`/`save` worker procesā, viens Chromium,
  katrai firmai (ctx1 ĪRISS, ctx2 DZA) savs konteksts = sava CSDD sesija. Tas pats `runCli`, ledger un sargi (tīkls, DOM klikšķi,
  dialogi, `FORBIDDEN_ACTION_RE`, `ANNUL_NEVER_RE`, «Paziņot» bloķēts), atļaujas piesaistītas solim: Saglabāt tikai `save`,
  «Pārtraukt!» tikai `stop`, `annul` worker nepalaiž nekad. Kļūda, `ok:false` vai 180 s timeout -> sesija aizvērta (nākamais solis ar
  jaunu pieslēgšanos). Dīkstāvē pārlūks aizveras pēc `IRISS_WAYBILL_WARM_IDLE_MIN` (nokl. 10) min. CDP režīmā (`browserUrl`) netiek lietots.
- `IRISS_WAYBILL_WARM_BROWSER=0` -> vecā uzvedība (katram solim `node refill.js|save.js|sync.js|stop.js` ar savu pārlūku un pieslēgšanos).
- **Bez liekiem soļiem (22.12)**: siltajā režīmā atsevišķa `fill` nav - `save.js` pārbauda numuru, aizpilda, salīdzina laukus un tieši
  pirms klikšķa pajautā serverim, vai lietotājs nav atcēlis (`beforeSave`). Agrāk forma tika aizpildīta divreiz (~8 s no 41 s 22.12 testā).
  Kartītes, kas šajā darbā jau nolasītas kā pārtrauktas vai beigušās, nākamie soļi neatver. Pārbaude pirms un pēc «Pārtraukt», pēdējā
  pārbaude pirms Saglabāt, dublikātu sargs un pārbaude pēc Saglabāt nav mainītas.
- Žurnālā: `claimed` ar `queuedSec` (izveide -> claim), `issued` ar `stepsSec`, `totalSec`, `queuedSec`; `job_done` ar `warm`.

### Portāla CSDD darbi (`csdd-portal-job.mjs`, 22.12)

Worker aptaujas atbildē saņem `csddJob` un pēc pavadzīmju darbiem to paņem (`POST csdd-job` claim, tikai vienreiz).

- **«Pārbaudīt CSDD»** (`check`): ĪRISS numuru stāvoklis siltajā sesijā -> `waybill-plates`. Apturētam kontam - iemesls, bez VPN un
  pieslēgšanās. Portālā 2 min atpūta un viens darbs vienlaikus.
- **«Mēģināt vienu reizi»** (`login`): tas pats, ko `csdd-login-ctl.mjs allow-once`, bet pēc Nila spiediena portālā (tikai
  administrators, ieraksts auditā `csdd_login_permit`). Atļauja der 10 min un tieši vienam mēģinājumam: serveris to izsniedz vienreiz, un
  id paliek `state/csdd-permits/` pirms allow-once. Neizmantotu (VPN, avārija) atņem un atjauno iepriekšējo apturēšanu. Pēc noraidījuma
  konts atkal apturēts; jauns mēģinājums tikai no jauna spiediena.
- **Konti:** `IRISS_CSDD_TRY_LOGIN_ACCOUNTS` gan Vercel, gan `/etc/iriss-ttr/env`. Nav iestatīts = `IRISS`; tukšs = nevienam; `IRISS,DZA` -
  abiem. Jāatļauj abās pusēs.

### «Uzņēmuma dati»: apliecības un numurzīmju derīgums (22.12)

Pēc pavadzīmes darba, kad rezultāts jau nosūtīts, pēdējais `sync` tajā pašā CSDD pieslēgumā atver vēl vienu lapu (`ex('gjps')`, tikai
skats): brīvo īpašumtiesību apliecību skaits un numurzīmju «Derīgs līdz» -> `waybill-plates` lauks `company`. Apliecību numurus nesūta.
Neizdodas, ilgāk par 20 s vai cita tabulas uzbūve -> «nav zināms», pavadzīmes darbu neietekmē. Atsevišķas pieslēgšanās šim nav.
Sliekšņi un OCTA: `lib/iriss-waybill-alerts.ts`.

### CSDD katalogs (`csdd-catalog-read.mjs`, 22.12)

Tikai lasa: markas, modeļi, CSDD nodaļas, tirdzniecības vietas, pārstāvji un adrešu koka daļa -> `state/csdd-catalog.json`, tad ar
`--push` uz portālu. Bez `--live` nekur nepieslēdzas (izdrukā plānu un aplēsi). Pieslēdzas tikai ar `--login`, vienreiz, caur drošinātāju;
pēc pārtraukuma to pašu sesiju turpina bez jaunas pieslēgšanās (ja sesija beigusies - apstājas). Pauze 1,5-2,5 s, līdz 150 (griesti 400)
pieprasījumiem reizē, viens pēc otra; negaidīta lapa, kļūda, 5 tukšas atbildes vai pavadzīmes darbs rindā -> uzreiz apstājas.

| Ko lasa (ar `--seed`, 22.12 nolasīts jau: 5493 markas, 19 marku modeļi, nodaļas) | Pieprasījumi | Laiks |
| --- | --- | --- |
| Forma + atlikušās 26 biežākās markas | 27 | ~2 min |
| + novadu pilsētas un pagasti (`--places`) | 62 | ~3 min |
| + Tukuma un Rīgas ielas (`--streets=TUKUMS,RĪGA`) | ~114 | ~5 min |
| Visas markas (`--makes=all`) | ~5475 | ~4 h, neiesaka: retu marku pievieno, kad vajag |

Glabā pilsētas, pagastus un ielas. Mājas neglabā: numuru vai nosaukumu ieraksta cilvēks, un worker to atrod kokā vai ieliek laukā.
Visas Latvijas koku nelasa (tūkstoši pieprasījumu); citu pilsētu pievieno ar `--makes=none --streets=<PILSĒTA>`.

```
systemd-run --wait --collect --pipe -p EnvironmentFile=/etc/iriss-ttr/env /usr/bin/node /root/iriss-ttr/ctl/csdd-catalog-read.mjs --seed=/root/provin-galvenais/zinasana/csdd-ttr-saraksti.json --places --streets=TUKUMS,RĪGA
#   tas pats ar --live --login: lasa;  --live: turpina;  --push: nosūta portālam
```

Kamēr katalogs nav nosūtīts, portāls strādā kā līdz šim, un modeli pārbauda worker CSDD formā (arī pirms «Pārtraukt»).
**Secība:** portāls production -> `install-waybill-scripts.sh` + `install-waybill-worker.sh` -> tikai tad katalogs (`--push`). Vecs worker
izvēlēto modeli neņem vērā.

### Tūlītēja numuru sinhronizācija (`plates-sync-now.mjs`)

Tikai lasa: CSDD numuru (B193-7, B762-7, B192-7) stāvoklis -> `POST /api/iriss/aivars/waybill-plates` uzreiz (tas pats, ko worker dara
periodiski), piem. pēc pavadzīmes, kas izrakstīta tieši CSDD. Ja VPN nav augšā - `lease` (purpose waybill); ja VPN lieto Nils/Toms - neko.

```
systemd-run --wait --collect -p EnvironmentFile=/etc/iriss-ttr/env /usr/bin/node /root/iriss-ttr/ctl/plates-sync-now.mjs
```

Uzstāda `install-waybill-worker.sh` (blakus `waybill-worker-core.mjs`).

Uzstādīšana (root): `bash install-vpn-ctl.sh` (backup uz `/root/backup-pavadzimes-<datums>/`).

Atcelšana: `systemctl disable --now iriss-vpn-ctl; rm /etc/systemd/system/iriss-vpn.service.d/10-no-restart.conf; systemctl daemon-reload` vai atjauno no backup.

## Automātiska STANDARTA pavadzīme (`iriss-waybill-worker`)

Standarta (klasifikācija `lib/iriss-waybill-auto.ts`, serveris to pārbauda arī pie claim; tā pati pārbaude worker
`localStandardCheck`). Divas plūsmas kā telefona formā (PR #504):
- `tradeAct` - tirdzniecībā pieņemts auto: VIN (17 zīmes) + firmas pārstāvis (ĪRISS - Nils Valainis, DZA - Taivo Batins),
  bez maršruta/pilsētas -> CSDD akts pēc VIN -> "Noformēt pavadzīmi", formā ievada TIKAI laiku un pārstāvi (ja akta forma
  prasa tukšu adresi - kļūda pirms Saglabāt, darbs Aivaram; fiksēts maršruts netiek likts);
- `new` - jauna pavadzīme ar noklusējuma maršrutu Tukums, Rīgas iela -> Tukuma CSDD (cits maršruts -> Aivars).
Abām: numurs B193-7 / B762-7 (ĪRISS, ctx1) vai B192-7 (Dzintarzeme, ctx2) un BRĪVS, nav cita darba ar šo numuru,
laiks jebkurš vesels 1-48 h (CSDD max, formā 1 / 12 / 48 h vai "Cits"), pieprasītais termiņš nav beidzies, komentārs tukšs, "Tukums" vai "<numurs> uz <šī auto>",
pirmais mēģinājums. Pieprasījums = apstiprinājums. Viss pārējais (arī aizņemts numurs / confirmBusy, "Cits" pārstāvis) -> Aivars.

STINGRI: worker NEKAD neanulē. Tas palaiž `refill.js`, `save.js` un `sync.js` (tikai lasa) (`ALLOWED_SCRIPTS`), un `stop.js`
(«Pārtraukt») TIKAI aizstāšanas darbā (sk. "Aizstāšana" augstāk). `annul.js` worker nepalaiž.

### Numura statuss no CSDD (j10, incidents 23.10)

B193-7 UI rādīja "brīvs", jo P02812 Nils izrakstīja ar roku CSDD (mūsu indeksā tās nebija), un `refill.js` pārbaudīja tikai, vai
numurs ir izvēlams formā. Tagad:
- `sync.js` (tikai lasa, kā Aivara `lookup-p02779.js`): `rep_lapv` + `tl` saraksti -> P-numuri; kartīte pēc numura
  (`tl` -> `#lapv_num` -> `lapv a=2`, vai `lapv a=11&lapv_id`) -> "Statuss: Derīgs", numurzīme, derīgums. Ar roku izrakstītās atrod arī
  secīgi pēc lielākā zināmā numura (servera `knownWaybills` + saraksti) līdz 3 neatrastiem pēc kārtas. Nav neviena numura -> `ok:false`.
- Worker pirms katra darba (`checking`): `sync.js` -> `POST /api/iriss/aivars/waybill-plates` -> aizņemts un nav apstiprināta
  anulēšana -> `result ok:false` "Numurs ... CSDD aizņemts (P0..., līdz ...). Jaunā pavadzīme nav izveidota." (bez formas, bez Saglabāt).
- Vercel: numurs aizņemts, ja to saka mūsu indekss VAI CSDD momentuzņēmums (CSDD "brīvs" nepārraksta mūsu "aizņemts").
- Pēc Saglabāt numurs nav lapā -> kartītes pēc numura (lielākais pirms saglabāšanas + 1...): atrasta ar to pašu VIN/derīgumu ->
  izdota; citādi `not_created` vai `unknown` (sk. «Darba rezultāts un drošība»). Meklēšanas lapa ar ierakstīto numuru nav kartīte.
- Pārbaude ar roku (tikai lasa): `node /root/iriss-ttr/ctl/csdd-check.mjs --plate B193-7 --number P02812 --vin <VIN> --shots j10`.

Plūsma: poll ik 10 s `GET ?scope=auto&live=0|1` -> lokāla pārbaude -> `GET 127.0.0.1:9334/status` (ja `blocked` - Nils lieto VPN -
worker NEKO nedara: bez claim, bez VPN, mēģina nākamajā reizē) -> `claim {worker:"auto"}` -> `POST 127.0.0.1:9334/lease` -> `refill.js` -> lauku pārbaude -> `save.js` -> PDF -> `result {by:"auto"}` -> `POST 127.0.0.1:9334/release` (vienmēr, `finally`).
- `live=0|1` ir sirdspuksts: admin UI raksta "Automātika testa režīmā - pavadzīmi izraksta Aivars ar roku", ja Vercel
  `IRISS_WAYBILL_AUTO` nav 1 vai worker ir dry-run / nav ziņojis 10 min.
- Reālie soļi UI (bez procentiem): `claim` -> `events {kind:"message", stage}`: `vpn`, `filling`, `saving`, `pdf` -> Izdota ar PDF (push pieprasītājam).
- Kļūda pirms Saglabāt: `result ok:false`, `outcome: not_created` ar iemeslu; lietotājs drīkst «Atkārtot».
- Kļūda Saglabāt laikā/pēc: `result ok:false` "Pārbaudi CSDD" - bez atkārtošanas (nedrīkst izveidot dublikātu).
- Logā (`journalctl -u iriss-waybill-worker`) laiki: created -> claim -> vpnUp -> filled -> saved -> pdf -> result.

### Skriptu līgums (JĀPĀRBAUDA serverī pirms LIVE)

Worker palaiž `node /root/iriss-ttr/<refill.js|save.js>` ar env `IRISS_AUTO=1` un `IRISS_JOB_JSON`:
`{jobId, plate, brandModel, vin, company, ctx, routeFrom, routeTo, validFrom, validUntil, validHours, flow, representative, preferTradeAct}`.
Pēdējā stdout rinda - JSON:
- `refill.js`: `{ok:true, fields:{plate, validHours, ...}}` (aizpilda, NESPIEŽ Saglabāt). Ja VIN pieņemts tirdzniecībā: akts -> "Noformēt pavadzīmi"; citādi jauna pavadzīme.
- `save.js`: `{ok:true, waybillNo, pdfPath}` (pdfPath relatīvs `/root/iriss-ttr`), kļūdā `{ok:false, error}`.
Ja esošie skripti pieņem citus argumentus, tos pielāgo (vai ieliek plānus apvalkus ar tiem pašiem nosaukumiem) - bez pārtraukšanas/anulēšanas soļiem.

### refill.js / save.js (šajā mapē)

Serverī bija tikai `srv.js`, `main.js`, `jx.js`, `probe.js`, tāpēc `refill.js` un `save.js` ir repo un tiek uzstādīti ar
`bash install-waybill-scripts.sh` (backup, kods uz `/root/iriss-ttr/ctl/`, `refill.js`/`save.js` uz `/root/iriss-ttr/`).

| Fails | Kas |
| --- | --- |
| `refill.js`, `save.js` | Plāni apvalki (strādā gan CommonJS, gan ESM mapē) -> `ctl/waybill-run.mjs` |
| `waybill-scripts-core.mjs` | Loģika bez pārlūka: ievades pārbaude, idempotences žurnāls, klikšķu/tīkla/dialogu sargi |
| `waybill-driver.mjs` | Playwright: pieslēgšanās, firma (ctx), akts pēc VIN vai "Jauna pavadzīme", lauki, Saglabāt, numurs, PDF |
| `waybill-ui.example.json` | CSDD adrese, laiks -> `/root/iriss-ttr/waybill-ui.json` (install, ja vēl nav) |
| `waybill-adapter.cjs` | CSDD TTR soļi kā Aivara skriptos -> `/root/iriss-ttr/waybill-adapter.cjs` (testi `lib/iriss-waybill-adapter.test.ts`) |

- Bez `waybill-ui.json` abi skripti uzreiz atgriež `{ok:false}` un CSDD neaiztiek (darbs atpakaļ Aivaram).
- `main.js` netiek importēts: adapteris atkārto Aivara JAUNAS standarta pavadzīmes soļus (`save-v50-b193-6h.js`,
  `save-dza-e350-b192.js`) bez pārtraukšanas daļas.

### Adapteris (`waybill-adapter.cjs`)

| Solis | CSDD |
| --- | --- |
| Pieslēgšanās | `#vards`/`#parole` + `button[name=submit]`, tikai caur drošinātāju (`guardedLogin`). Piekļuve: sk. "Viens piekļuves avots" |
| DZA firma | `select[name=kiest_id]` = 5092 + "Turpināt" (pieslēgšanās fāzē); ĪRISS sesijā izvēle = kļūda |
| Brīvs numurs | `ex('lapv',0,'a=3')`, numurs `select[name=rn]` sarakstā; ja nav - `{ok:false}` (nekas netiek pārtraukts) |
| Tirdzniecības akts (`new`) | `ex('rep_lapt_tl')` tikai lasa: VIN (vai modelis, ja VIN nav) aktā -> `{ok:false}`, darbs Aivaram |
| Akta pavadzīme (`tradeAct`) | `rep_lapt_tl` (+ lapas `porcijas_numurs=2..8`) -> rinda ar VIN (`lapt_id`) -> `ex('lapt',0,'a=11&lapt_id=<id>')`, jābūt tieši vienam "Statuss: Derīgs" -> `ex('lapv',0,'a=0')` "Noformēt pavadzīmi" -> `der_stundas`, `rn`, pārstāvis (+ `lra_id`, adrese, `ans_kiest_id` 24, ja forma tos prasa); akta nav -> `{ok:false}`, jauna pavadzīme netiek veidota |
| Forma | `der_stundas`, `lra_id` (ĪRISS 2776, DZA 2894 - citādi "nepareiza firma"), `rn`, pārstāvis (ĪRISS 1065584 NILS VALAINIS, DZA TAIVO BATINS) |
| Marka/modelis | portālā izvēlētā (`csddModel`, id un nosaukums) vai no teksta (`csdd-models-core.mjs`): `#kmod_id` + `ex('lapv_kmod')` + `#kmod_id_mod`; nav drošs - `{ok:false, choice}` ar kandidātiem cilvēkam |
| Iela ar roku (`address.street`) | pilsētas zars kokā (iela vai grupa ar pirmo burtu, arī ar garumzīmi); tieši viens mezgls -> izmanto, citādi `{ok:false, choice:{kind:"address"}}` pirms «Pārtraukt» un «Saglabāt» |
| Maršruts | noklusējums: adrešu koks (GET `v=kav`) Tukuma nov. > TUKUMS > RĪGAS IELA, māja 75, CSDD Tukums `ans_kiest_id` 24. Izvēlēta adrese (`address`): koka id -> `setKavSel`, māja kā mezgls vai laukos (`mnos_m1`, `mn_m1`); nodaļa `office` (drīkst tukša). Pirms Saglabāt pārbauda koka id, CSDD uzrakstīto adresi, mājas laukus un nodaļu |
| Saglabāt | tikai `save.js`: `form[name=lapv_form] button:has-text('Saglabāt')`, numurs no `#p1` ("Pavadzīmes numurs: P0...") + `#lapv_id`; ja nav - kartītes pēc numura |
| Aktīvās pavadzīmes (sync) | `rep_lapv`, `rep_lapv,1`, `tl` saraksti + kartīte `tl` -> `#lapv_num` -> `lapv a=2` / `lapv a=11&lapv_id=<cipari>` (tikai skats) |
| Pārtraukt (stop.js; annul.js izslēgts) | kartīte -> numurs, numurzīme, "Derīgs" -> `lapv_par` -> forma ar šo numuru -> "Pārtraukt!" (fāze `annul`) -> kartīte vairs nav Derīga |
| PDF | GET `?main=1&pdf=lapv&id=<lapv_id>` -> `pdf/<jobId>-<numurs>.pdf` |

Lapā adapteris drīkst izsaukt tikai `ex('lapv',0,'a=3')`, `ex('lapv_kmod')`, `ex('rep_lapt_tl')`, `tl`, `rep_lapv` (`ALLOWED_EX`) un
`rep_lapt_tl` lapas, `lapt a=11&lapt_id=<cipari>`, `lapv a=0`, `lapv a=2`, `lapv a=11&lapv_id=<cipari>` (`ALLOWED_EX_PATTERNS`);
`lapv_par` (pārtraukt) - TIKAI `stopWaybill` (`annulWaybill` ir tas pats) bruņotā stāvoklī (pārbaudīts numurs); viss cits - kļūda. Serveris sūta `ctx` kā `"ctx1"`/`"ctx2"`, `parseJobInput` pieņem abus formātus.
- `browserUrl` tukšs: katrs skripts palaiž savu pārlūku, `save.js` formu aizpilda vēlreiz un pārbauda. `browserUrl`
  `http://127.0.0.1:9333` (ja `srv.js` dod CDP) vai `ws://...`: `refill.js` atstāj cilni (`window.name = iriss-job-<id>`), `save.js` to turpina.
- Pieslēgšanās: sk. tabulu "Adapteris" (faili KEY=VALUE `CSDD_USER`/`CSDD_PASS` vai Aivara divu rindu `creds`). Vērtības netiek izdrukātas.
- `browserUrl` atstāj tukšu: ar CDP (`srv.js`) DZA firmas izvēle sajauktu Aivara sesiju.

Aizsardzība (testi `lib/iriss-waybill-scripts.test.ts`):
- Pogas/saites/dialogi ar "pārtraukt, anulēt, beigt, dzēst, atcelt, cancel..." netiek spiesti nekad (arī `save` selektors, ja kļūdaini
  norāda uz tādu pogu); tīklā pieprasījumi ar "pārtraukt/anulēt/terminate" adresē vai saturā tiek pārtraukti; lapā ir klikšķu sargs.
- "Saglabāt" spiež tikai `save.js`, tikai pēc lauku pārbaudes (numurs, derīgums, VIN, maršruts) un tikai vienreiz uz darbu.
- Ja draiveris (adapteris) atrod numuram aktīvu pavadzīmi - `{ok:false}`, nekas netiek pārtraukts.

Idempotence (`/root/iriss-ttr/state/waybill-jobs/<jobId>.json` + `<jobId>.save.lock`):
- Atkārtots `save.js` pēc veiksmes atgriež to pašu `waybillNo`, Saglabāt nespiež.
- Lock tiek veidots atomiski (`open wx`): divi vienlaicīgi `save.js` nevar saglabāt divreiz.
- Ja Saglabāt nospiests, bet numurs nav nolasīts: lock paliek, katrs nākamais mēģinājums atsakās ("pārbaudi CSDD").
  Cilvēks pārbauda CSDD un tikai tad dzēš `state/waybill-jobs/<jobId>.save.lock`.
- Kļūda pirms klikšķa: lock tiek noņemts (drīkst mēģināt vēlreiz).
- Cits darbs ar to pašu numuru saglabāts pēdējās 30 min: atsakās (paša pārtraukto neskaita). Aizstāšanā to pārbauda pirms «Pārtraukt».

Pārbaude pirms LIVE (root, bez Saglabāt): `IRISS_JOB_JSON='<darbs>' node /root/iriss-ttr/refill.js` - redzams `{ok:true, fields}` ar pareizu numuru un laiku, nekas nav saglabāts (CDP režīmā cilne ar aizpildītu formu paliek atvērta, to aizver ar roku).

### Ieslēgšana

1. `bash install-waybill-worker.sh` - DRY-RUN: logo `dry_run_would_process`, neko neņem.
2. Vercel `IRISS_WAYBILL_AUTO=1` (Nils) - Aivars standarta darbus neredz pirmās 3 min un netiek modināts.
3. `/etc/iriss-ttr/env`: `IRISS_WAYBILL_WORKER_LIVE=1`, `systemctl restart iriss-waybill-worker`.

Izslēgt: Vercel `IRISS_WAYBILL_AUTO` noņemt (visi darbi atkal Aivaram) un/vai `systemctl disable --now iriss-waybill-worker`.

## Rindas tīrīšana (`cleanup-waybill-requests.mjs`)

Tikai admin (vajag Vercel Blob `BLOB_READ_WRITE_TOKEN`, piem. `.env.local` pēc `vercel env pull`). VIENMĒR vispirms pilns JSON
backup (`.data/waybill-requests-backups/`), tad plāns; dzēš tikai ar `--apply` (ifMatch - ja tikmēr kāds rakstīja, atsakās).
Dzēš: Gaida (arī ar beigušos termiņu), Atcelts, Kļūda, novecojis Izveido bez numura + to notikumus. NEKAD: izdotas (status
issued vai ir waybillNo), šobrīd darbā esošus, kļūdas "Pārbaudi CSDD". Idempotents.

```
node scripts/iriss-ttr/cleanup-waybill-requests.mjs --load-env-local           # dry-run + backup
node scripts/iriss-ttr/cleanup-waybill-requests.mjs --load-env-local --apply   # backup + dzēš
```

## #928 atcelšanas tests bez CSDD (`waybill-cancel-probe.mjs`)

Pārbauda, ka «Atcelt pieprasījumu» aptur automātiku pirms CSDD Saglabāt. Lieto īsto `processJob` un prod API
(claim, events, statuss), bet VPN neieslēdz, CSDD skriptus nepalaiž (sync/fill ir imitācija), `save.js`/`annul.js`
nav iespējami, numuru momentuzņēmumu serverim nesūta. Testi: `lib/iriss-waybill-cancel-probe.test.ts`.

1. Hetzner: `install -m 644 waybill-cancel-probe-core.mjs waybill-cancel-probe.mjs /root/iriss-ttr/ctl/`
   (blakus `waybill-worker-core.mjs`, kas jau ir no #928).
2. `systemctl stop iriss-waybill-worker` (citādi īstais worker paņem testa darbu). Klusā laikā, tests ~3 min.
3. IRISS izveido standarta pieprasījumu (B193-7, Tukums -> Tukuma CSDD, testa auto nosaukums), nokopē `wbr_...` id.
4. `cd /root/iriss-ttr/ctl && set -a && . /etc/iriss-ttr/env && set +a && IRISS_CANCEL_PROBE=1 node waybill-cancel-probe.mjs wbr_... saving`
5. Kad logā `probe_wait_cancel` - IRISS nospied «Atcelt pieprasījumu» (gaida līdz 3 min).
6. Pēdējā rinda: `{"pass":true,"outcome":"cancelled",...,"serverStatus":"cancelled","waybillNo":""}` = PASS.
   Pēc izvēles atkārto ar jaunu pieprasījumu un `filling` (atcelšana numura pārbaudes laikā).
7. VIENMĒR: `systemctl start iriss-waybill-worker` un `systemctl is-active iriss-waybill-worker` = active.
