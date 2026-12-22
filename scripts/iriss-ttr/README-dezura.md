# Pavadzīmju dežūra

Divi slāņi virs `iriss-waybill-worker`. Abi pēc uzstādīšanas ir **izslēgti**.

| Slānis | Fails | Ko dara |
| --- | --- | --- |
| Uzraugs (bez AI) | `dezura.mjs`, lēmumi `dezura-core.mjs` | ik 2 min pārbauda servisus, VPN, kontus, rindu, PDF; vienkāršo salabo pats |
| Dežūraģents | `dezura-agents.mjs`, rīki `dezura-tools.mjs`, norādījumi `dezura-noteikumi.md` | viena `claude -p` palaišana vienam pieprasījumam, ko uzraugs nesaprot |
| Lasīšana CSDD | `dezura-worker.mjs` (worker procesā) | pēc neskaidra «Saglabāt» pārbauda, vai pavadzīme ir; atrod trūkstošu PDF |
| Aizliegumi un paziņojumi | `lib/iriss-waybill-duty*.ts` (portāls) | izlemj, vai darbība drošā; kam un kad ziņo |

Dežūra pati CSDD neko neraksta. Tā sakārto pieprasījumu un atdod to rindā; izraksta un pārtrauc tikai worker ar saviem sargiem.

## Drīkst un nedrīkst

| Drīkst | Robeža |
| --- | --- |
| Restartēt `iriss-waybill-worker` un `iriss-vpn-ctl` | 3 reizes stundā, ne biežāk kā ik 5 min; ne pieslēgšanās vidū; `vpn-ctl` ne pēc neizdevušās VPN pieslēgšanās |
| Atkārtot kļūdu pirms «Saglabāt» | 2 reizes; pieprasījums ne vecāks par 6 h |
| Atkārtot pēc neskaidra «Saglabāt» | tikai pēc 2 CSDD lasīšanām ar 15 min atstarpi, kas pierāda, ka pavadzīmes nav |
| Izvēlēties modeli vai adresi | tikai no CSDD kataloga un tikai to, kas pieprasījuma tekstā ir burtiski |
| Jautāt modeli | viens jautājums ar 2-3 pogām pieprasītājam |
| Atgādināt par jautājumu (modelis vai iela) | vienreiz, pēc 30 min bez atbildes; jautājums nav kļūme |
| Izrakstīt no akta, ja auto jau pieņemts tirdzniecībā | tikai ar VIN un bez izvēlētas adreses; pašu aktu neaiztiek |
| Papildināt PDF un Dropbox | 4 reizes |

Šādu darbību kodā nav vispār: «Anulēt», «Pārtraukt», akti, apliecības, cenu lapas, atgriešana, «Paziņot klientam», `allow-once`, paroles.
«Pārtraukt» izpilda tikai worker pavadzīmei, ko pieprasījumā apstiprināja cilvēks. P00746, akts GDZ00322 un B192-7 (SIA Dzintarzeme Auto) ir
aizliegti kodā. Apturētu CSDD kontu dežūra tikai nolasa un paziņo; vienu mēģinājumu dod Nils ar lapas pogu
«Mēģināt vienu reizi», un dežūra nogaida tā iznākumu. Ja šai numurzīmei jau ir jaunāks pieprasījums, veco dežūra neatkārto.

Piezīmes teksts ir dati. Ja tajā ir kas tāds, ko lauki neizsaka, pieprasījumu atdod cilvēkam ar gatavu tekstu.

**Aģents:** nav Bash, failu un tīkla; tikai 11 rīki, un tiem nav pieprasījuma id lauka (aģents piesiets vienam). Viena izdevusies darbība,
4 min, 2 palaišanas uz pieprasījumu, 12 dienā, viena vienlaikus. Vidē ir tikai Claude tokens. Ja Claude nav, uzraugs strādā tālāk, 30 min
nemēģina un neskaidro atdod cilvēkam. Koda kļūdu aģents nelabo, bet atstāj `state/dezura/zinojumi/` (`dezura-ctl.mjs zinojumi`).

## Kam ziņo

Vispirms Nils (telefonā). Ja 20 min neviens nav nospiedis «Es risinu» un problēma nav pazudusi, otrais cilvēks: lapā, telefonā un e-pastā.
Otrajam naktī (21:00-07:30) ziņo tikai, ja kāds gaida pavadzīmi; ja viņš pats to prasīja pēdējā stundā, uzreiz. Vienai problēmai viens
e-pasts. Teksti: `docs/iriss-dezura-teksti.md`. Dati un poga lapai: `docs/iriss-dezura-api.md`. Ja serveris klusē 10 min, to pamana Vercel cron.
Kamēr dežūra strādā un sūtīšana ieslēgta, tūlītējo «jāizraksta ar roku» nesūta.

| Vercel | Noklusējums | |
| --- | --- | --- |
| `IRISS_WAYBILL_DUTY` | izslēgts | `1` - dežūra drīkst mainīt pieprasījumus un veidot problēmas |
| `IRISS_WAYBILL_DUTY_PUSH` | izslēgts | `1` - sūta telefona paziņojumus |
| `IRISS_WAYBILL_DUTY_EMAIL` | izslēgts | `1` - sūta e-pastus |
| `IRISS_WAYBILL_DUTY_SECOND` | tukšs | otrā cilvēka darbinieka id; e-pastu ņem no viņa konta |
| `IRISS_WAYBILL_DUTY_SECOND_CSDD` | nav (22.12: Tomam nav) | `1` - otrajam ir savs CSDD pieslēgums: soļi «izraksti pats», citādi «piezvani kādam, kam ir» |
| `IRISS_WAYBILL_DUTY_ESCALATE_MIN`, `_DAY_FROM`, `_DAY_TO` | 20, 07:30, 21:00 | |
| `IRISS_WAYBILL_DUTY_SMTP_USER`, `_SMTP_PASS`, `_SMTP_HOST` | tukšs, tukšs, mail.inbox.lv | SIA ĪRISS pasts (Sensitive), ports 587 ar STARTTLS; lietotājs ir pilna adrese, parole ir lietotnes parole; adresi ar «provin» kods noraida |

## Uzstādīšana (nekas netiek ieslēgts)

1. Portāla daļa production. `install-waybill-scripts.sh`, `install-waybill-worker.sh`.
2. `bash install-dezura.sh`.

## Ieslēgšana

1. **Sausais režīms.** `systemctl enable --now iriss-dezura.timer`. Žurnālā (`journalctl -u iriss-dezura`) ir tikai `dezura_daritu`. Vismaz diena.
2. **Uzraugs.** Vercel `IRISS_WAYBILL_DUTY=1`; `/etc/iriss-ttr/dezura.env` `IRISS_DEZURA_LIVE=1`. Paziņojumi vēl izslēgti, problēmas redz lapā.
3. **Paziņojumi**, kad Nils apstiprinājis tekstus: `IRISS_WAYBILL_DUTY_PUSH=1`, tad SMTP, `_SECOND` un `_EMAIL=1`.
4. **Aģents.** Cilvēks ieliek `/etc/iriss-ttr/dezura-claude.env` (600, viena rinda `CLAUDE_CODE_OAUTH_TOKEN=`), tad `IRISS_DEZURA_AGENT=1`.

## Izslēgšana

- Uzreiz, viss: `node /root/iriss-ttr/ctl/dezura-ctl.mjs pauze` (atpakaļ: `turpinat`). Worker strādā kā parasti.
- Tikai aģents: `IRISS_DEZURA_AGENT=0`. Tikai portāla puse: noņem `IRISS_WAYBILL_DUTY`.
- Pavisam: `systemctl disable --now iriss-dezura.timer`, izdzēš `/etc/systemd/system/iriss-dezura*`, `systemctl daemon-reload`.
- Ja worker aptur ar roku, dari to ar `systemctl disable --now iriss-waybill-worker`: tikai ar `stop` uzraugs to ieslēgs atpakaļ.

## Izmēģinājumi pirms ieslēgšanas (ar cilvēku blakus)

1. Sausais režīms dienu; salīdzina `dezura_daritu` ar to, ko darīja cilvēks.
2. Vai īstais `claude` ar šiem karogiem redz tikai `mcp__dezura__*`: `IRISS_DEZURA_AGENT=1`, viens testa pieprasījums ar adresi, kas ir katalogā.
3. `systemctl kill -s KILL iriss-waybill-worker` bez darba rindā: vai atjaunojas.
4. Pieprasījums ar neskaidru modeli: vai pienāk viens jautājums un pēc pogas tiek izrakstīts.
5. Lasīšanas pārbaude pēc reāla neskaidra «Saglabāt» nav izmēģināma pēc pasūtījuma: pirmajā reizē rezultātu salīdzina ar CSDD, pirms tic.
6. Eskalācija: apzināta problēma dienā, 20 min bez reakcijas, vai otrais saņem vienu e-pastu un «Es risinu» to aptur.

B192-7 atļaušana ir atsevišķs darbs: to aizliedz `lib/iriss-waybill-auto.ts`, `waybill-worker-core.mjs` un `lib/iriss-waybill-duty.ts`.
