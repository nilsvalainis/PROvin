# Dizaina otrais skatījums (PRO admin + mājaslapa) - 2026-12

Datums: 2026-12-03
Modelis: Gemini 4 Neon
Apjoms: tikai atskaite (lietotnes kods, CSS un PDF kods netika mainīts).

## Metodoloģija un pārbaudītā vide

- Lietotne palaista lokāli (`http://127.0.0.1:3040`) ar tukšu vidi (bez maksas API, bez Stripe/Blob atslēgām), izmantojot ne-produkcijas lokālo pieteikšanos no `lib/admin-auth.ts`.
- Ar Playwright WebKit uzņemti **43 ekrānuzņēmumi** (glabāti tikai kā artefakti `/opt/cursor/artifacts/design-review-2026-12/`, repozitorijā nav pievienoti):
  - Dators (`1440x900`) un iPhone 14 emulācija (`390x844`): publiskā mājaslapa `/lv`, `/admin/login`, `/admin/dashboard`, `/admin/pro`, `/admin/kopsavilkums`, `/admin/vin-scan` (sākotnējā ielāde + pēc hidratācijas), `/admin/dilera-dati`, `/admin/izsolu-arhivs`, `/admin/atras-vertesanas`, `/admin/statistika`, `/admin/izmaksas`, `/admin/partneri`, `/admin/b2b-demo`, `/admin/blogs`, `/admin/agregatu-zinasanas` (datorā; telefonā ielāde pārsniedza 45 s bez datubāzes), `/admin/teksti`, `/admin/commission-invoice`, `/admin/pretrunu-statistika`, mobilā izvēlne `Vairāk`, kā arī `/dev/pro-order-rail-preview` un `/dev/admin-mobile-shell`.
- Pasūtījuma un konsultācijas detaļu skati (`OrderDetailWorkspace.tsx`, `AdminOrderDetailView.tsx`, `ConsultationDetailWorkspace.tsx`, avotu bloki un tēmu CSS) pārbaudīti koda pārskatā, jo bez Stripe/Blob vides demo pasūtījuma maršruts pāradresē atpakaļ uz `/admin/dashboard`.

---

## Atbilstība īpašnieka 7 noteikumiem (kopsavilkums)

| Nr. | Īpašnieka noteikums | Statuss | Galvenie atklājumi |
|---|---|---|---|
| 1 | Bez krāsaina teksta | Neatbilst | 827 trāpījumi 181 PRO/kopīgā admin failā (ieskaitot CSS): zilas saites (`< Atpakaļ`, `B2B statistika`, `Atvērt ātros vērtējumus`), sarkani skaitļi un `Kavējas 194 d` mobilajā kopsavilkumā, krāsaini toņi `admin-pro-order-theme.css` un `OrderDetailWorkspace.tsx`, kā arī zils teksts mājaslapas H1 un saitēs. |
| 2 | Bez kreisās vertikālās svītras kartītēs | Neatbilst (6 vietas) | `border-l-2` / `border-l-4` / `border-l-[5px]` saglabājušās 5 PRO/kopīgos failos (`AdminCsddSourceBlock.tsx`, `AdminCitiAvotiSourceBlock.tsx`, `AdminManualBannersEditor.tsx`, `AdminProvinAlertBanners.tsx`, `order-sources-glass.css`). |
| 3 | Inter fonts | Daļēji atbilst | Galvenajās lapās WebKit ielādē `Inter`, taču `admin-mobile.css:594` un `LvDealerPlate.tsx:69` lieto `Barlow Condensed`, `app/admin/mobile/glass.css:29` raksta ne-hashotu `Inter` nevis `var(--font-inter)`, bet `/dev/*` priekšskatījumu lapām trūkst saknes `<html>`/`<body>` izkārtojuma un tās krīt atpakaļ uz `-apple-system` / `-webkit-standard`. |
| 4 | Plakanas pogas | Neatbilst | `admin-ios-theme.css:159` uzliek `backdrop-filter: blur(12px)` gandrīz visām PRO admin pogām; mobilie stikla stili (`glass.css`, `pages-glass.css`, `order-glass.css`, `admin-mobile.css`) pievieno `backdrop-filter: blur(20px-24px)` un ēnas (`box-shadow`); 264 ēnu/gradientu/blur trāpījumi 127 PRO/kopīgos failos; mājaslapas galvenajai CTA pogai ir ēna/spīdums. |
| 5 | Bez skaidrojošiem palīgtekstiem | Neatbilst | Gandrīz katrā PRO admin lapā zem H1 vai kartītes iekšpusē ir skaidrojošas rindkopas (piem. `partneri`, `statistika`, `kopsavilkums`, `teksti`, `blogs`, `agregatu-zinasanas`, `dashboard` eksporta piezīme, `admin/pro` paziņojumu instrukcijas kartīte). |
| 6 | Admin galvene un cilnes NAV sticky | Neatbilst | `ConsultationDetailWorkspace.tsx:657` (`sticky top-0`), `AdminCollapsibleShell.tsx:197` (`max-md:sticky max-md:top-0`), `app/admin/admin-mobile.css:366` (`.am-topbar-sticky`), `app/admin/mobile/pages-glass.css:241` (sticky apakšējā ielādes josla dīlera datos), `AdminOrderProgressNav.tsx:60` (`sticky top-3`). Arī kreisā sānjosla `AdminSidebar.tsx:473` ir `sticky top-0`. |
| 7 | Telefonā: viena kompakta augšējā josla un tikai apakšējā cilņu josla | Neatbilst | Telefonā augšā sakrājas 3-4 joslas (`< Atpakaļ` vai milzīgs 34px H1 + `IRISS/PRO` pārslēgs atsevišķā rindā + segmentu cilnes + meklēšanas lauks + filtru josla), aizņemot 35-45% ekrāna. Apakšējā peldošā kapsula (`backdrop-filter` + ēna) fiziski pārklāj pēdējās rindas un CTA pogas (`partneri`, `dashboard`, `kopsavilkums`, `statistika`, `dilera-dati`). |

---

## Prioritizēts trūkumu saraksts

### P0 - Kritiski lietojamības un funkcionāli vizuālie defekti

#### 1. Pārrakstītas / apgrieztas skaitliskās vērtības un identiskas saīsinātās kolonnas telefonā
- **Faili / komponentes:**
  - `app/admin/(dashboard)/statistika/page.tsx` (un saistītās statistikas kartītes)
  - `components/admin/AdminB2bInvitePanel.tsx` / `app/admin/(dashboard)/partneri/page.tsx`
  - `app/admin/(dashboard)/pro/page.tsx` (sadaļu režģis)
- **Problēma (redzama iPhone WebKit ekrānuzņēmumos):**
  - `/admin/statistika` telefonā 4 kolonnu rādītājos divas dažādas metrikas (`NUMURZĪMES SEKMĪGI` un `NUMURZĪMES NEVEIKSMĪGI`) abas ir saīsinātas līdz identiskam tekstam `Numurzīm...`, tāpēc lietotājs nevar atšķirt veiksmīgos no neveiksmīgajiem vaicājumiem.
  - `/admin/partneri` telefonā cenu ievades lauku vietturi apgriežas pa vidu skaitlim: `69,99 · min. 6` (jābūt `min. 69,99`), `19,99 · min. 1` (jābūt `min. 11,99`), `24,99 · min. 1` (jābūt `min. 14,99`). Tas rada maldinošu iespaidu par minimālo cenu.
  - `/admin/pro` telefonā 2 kolonnu režģī pēdējā punkta nosaukums tiek apgriezts kā `Visas sad... 15`.
- **Ieteicamais labojums:**
  - Statistikā telefonā pāriet no 4 kolonnām uz 2x2 režģi vai saīsināt etiķetes semantiski (`Nr. OK` / `Nr. kļūdas`).
  - Partneru cenu laukos nelikt minimālo cenu viettura iekšpusē (vai paplašināt ievades lauku uz pilnu rindu zem nosaukuma).
  - `/admin/pro` režģī izmantot īsāku nosaukumu (`Visas` + skaits `15`) vai ļaut tekstam dalīties divās rindās.

#### 2. Peldošā apakšējā cilņu josla pārklāj saturu un galvenās CTA pogas telefonā
- **Faili / komponentes:** `components/admin/AdminSidebar.tsx:630-705`, `app/admin/admin-mobile.css`, `app/admin/mobile/glass.css`
- **Problēma:** Apakšējā peldošā 3 ikonu kapsula ar `backdrop-filter: blur` un ēnu sēž tieši pāri satura apakšējai daļai:
  - `/admin/partneri` telefonā tā tieši aizsedz zilo primāro pogu `Izveidot ielūgumu`.
  - `/admin/dashboard` un `/admin/kopsavilkums` telefonā tā pārklāj apakšējās pasūtījumu kartītes.
  - `/admin/statistika` un `/admin/dilera-dati` telefonā tā pārklāj apakšējo kartīšu tekstu.
- **Ieteicamais labojums:** Aizstāt peldošo kapsulu ar plakanu, pilna platuma dokotu apakšējo cilņu joslu bez ēnas/blur un nodrošināt galvenajam konteineram atbilstošu apakšējo atkāpi (`padding-bottom: calc(var(--admin-tabbar-h) + env(safe-area-inset-bottom) + 16px)`).

#### 3. Tukšs ekrāns pirmajā zīmējumā `/admin/vin-scan` telefonā + 3 salikti segmentu pārslēgi
- **Faili / komponentes:** `components/admin/AdminAtraParbaudePage.tsx:760-788`, `components/admin/AdminVinScanPageClient.tsx`
- **Problēma:**
  - `AdminAtraParbaudeShell` sākotnēji iestata `phone = null` un atgriež `null` līdz `useEffect` izpildei, tāpēc SSR un pirmajā kadrā telefonā redzams pilnībā tukšs pelēks ekrāns tikai ar apakšējo joslu.
  - Pēc hidratācijas ekrāna augšā sakrājas 4 bloki: segmentu pārslēgs `VIN pārbaude | Dīlera dati`, milzīgs H1 `VIN pārbaude` (dublē aktīvo cilni), otrais pārslēgs `IRISS | PRO` un trešais pārslēgs `Sludinājums un ārvalstu nr. | Tikai VIN` (kur teksts `Sludinājums un ārvalstu nr.` pieskaras abām apmalēm).
- **Ieteicamais labojums:** Izvadīt mobilo un datora izkārtojumu ar CSS mediju vaicājumiem (nevis `if (phone === null) return null`), noņemt dublēto H1 zem segmentu joslas un apvienot augšējos vadības elementus vienā kompaktā augšējā joslā.

#### 4. Apgriezta `PRO | IRISS` pārslēga secība starp ekrāniem
- **Faili / komponentes:** `components/admin/mobile/AdminWorkspaceSwitch.tsx:26-27` pret `components/admin/AdminSidebar.tsx:225-240, 711-730`
- **Problēma:** Datora sānjoslā un mobilajā `Vairāk` izvēlnē pārslēga secība ir **`PRO | IRISS`** (PRO kreisajā pusē), savukārt `AdminWorkspaceSwitch` mobilajās galvenēs (`dashboard`, `pro`, `kopsavilkums`, `vin-scan`, `izsolu-arhivs`, `atras-vertesanas`) secība ir apgriezta: **`IRISS | PRO`** (IRISS kreisajā pusē).
- **Ieteicamais labojums:** Vienādot secību visur uz `PRO | IRISS` (vai lietot vienu kopīgu komponenti abās vietās).

---

### P1 - Tieši īpašnieka noteikumu pārkāpumi

#### 5. Krāsains teksts admin panelī (827 trāpījumi 181 PRO/kopīgā failā) un mājaslapā
- **Faili / komponentes (lielākā koncentrācija):**
  - `app/admin/admin-pro-order-theme.css` (`.provin-tone-client` `#0066cc`, `.provin-tone-money` `#1f8a3b`, `.provin-tone-danger` `#d70015`, `.provin-dock-client` `#0066cc`, `.provin-rich-toolbar button[aria-pressed="true"]` `#0066cc`).
  - `components/admin/mobile/AdminMobileChrome.tsx:164` (`< Atpakaļ` poga zilā krāsā `text-[var(--color-provin-accent,#0066d6)]`).
  - `components/admin/AdminSidebar.tsx` (aktīvais izvēlnes punkts zilā krāsā `text-[var(--color-provin-accent)]`, `Badge` sarkans `#DC2626` / dzintara `#D97706`).
  - `app/admin/(dashboard)/kopsavilkums/page.tsx` (telefonā sarkans skaitlis `6` un sarkans teksts `● Kavējas 194 d` katrā rindā).
  - `app/admin/(dashboard)/partneri/page.tsx` (zilas saites `B2B statistika`, `Cenu piedāvājuma pieteikumi`).
  - `app/admin/(dashboard)/statistika/page.tsx` (zila saite `Atvērt ātros vērtējumus ›`).
  - `components/admin/OrderDetailWorkspace.tsx` (25 trāpījumi), `AdminOrderCopilotPanel.tsx` (15), `AdminOrderDetailView.tsx` (12), `AdminAuctionArchive.tsx` (11), `PostPaymentLegalBanner.tsx` (10), `AdminFactCheckPanel.tsx` (9), `AdminDealerCheckPage.tsx` (7).
  - `app/admin/admin-ios-theme.css:235` (pārraksta `[class*="text-orange-"]` uz zilu, saglabā `.text-red-700`).
  - Publiskā mājaslapa `/lv` (38 krāsaini teksta elementi datorā, 39 telefonā: zils vārds `audits` H1 virsrakstā, zilas saites `Skatīt atskaites piemēru (PDF)`, `Lasīt vairāk`, `Atskaites piemērs`).
- **Ieteicamais labojums:** Admin panelī visam tekstam (ieskaitot `< Atpakaļ`, saites, skaitļus un statusu birkas) lietot tikai neitrālu pelēktoņu paleti (`#111111`, `#52525b`, `#71717a`); statusu diferencēšanai atstāt tikai neitrālas apmales/fonus vai nelielus punktus bez krāsaina teksta.

#### 6. Kreisās vertikālās svītras kartītēs (`border-l-2` / `border-l-4` / `border-l-[5px]`)
- **Faili / komponentes:**
  - `components/admin/AdminCsddSourceBlock.tsx:102` (un vēl 1 trāpījums tajā pašā failā: `border-l-2 border-l-[#FF4D4D]`).
  - `components/admin/AdminCitiAvotiSourceBlock.tsx:181` (`border-l-4 border-[var(--color-provin-accent)]`).
  - `components/admin/AdminManualBannersEditor.tsx:61` (`border-l-2 ... ${chrome.bar}`).
  - `components/admin/AdminProvinAlertBanners.tsx:174` (`border-l-2 ...`).
  - `components/admin/mobile/order-sources-glass.css:199` (`[class*="border-l-[5px]"]`).
- **Ieteicamais labojums:** Nomainīt visas `border-l-*` svītras uz vienmērīgu 1px ārējo apmali (`border border-[#e5e5ea]`) un tīru tipogrāfisku birku kartītes iekšpusē.

#### 7. Sticky galvenes, cilnes un joslas admin panelī
- **Faili / komponentes:**
  - `components/admin/ConsultationDetailWorkspace.tsx:657` (`sticky top-0 z-30` galvenes/cilņu josla).
  - `components/admin/AdminCollapsibleShell.tsx:197` (`max-md:sticky max-md:top-0 z-10` saliekamo sadaļu galvenes telefonā).
  - `app/admin/admin-mobile.css:366` (`.am-topbar-sticky { position: sticky; top: 0; }`).
  - `app/admin/mobile/pages-glass.css:241` (`.amx-pg--dilera [data-amx-load] { position: sticky; }` - redzams WebKit metrikās `/admin/dilera-dati` telefonā).
  - `components/admin/AdminOrderProgressNav.tsx:60` (`sticky top-3 z-10` sānu progresa navigācija pasūtījuma skatā).
  - `components/admin/AdminSidebar.tsx:473` (`sticky top-0` kreisā sānjosla datorā - jāizvērtē, vai sānjoslai jāpaliek fiksētai, bet galvenēm/cilnēm noteikti nē).
  - Modālo logu apakšējās joslas (`AdminAuctionArchiveReport.tsx:698`, `AdminClientSendShell.tsx:252`, `AdminDealerRefundDialog.tsx:555`: `sticky bottom-0`).
- **Ieteicamais labojums:** Noņemt `sticky top-0` no `ConsultationDetailWorkspace`, `AdminCollapsibleShell`, `.am-topbar-sticky` un `pages-glass.css:241`, lai neviena admin galvene vai cilņu josla nepiestiprinās ritinot.

#### 8. Ne-plakanas pogas un stikla/ēnu efekti (264 trāpījumi 127 PRO/kopīgos failos)
- **Faili / komponentes:**
  - `app/admin/admin-ios-theme.css:159` - globāls selektors `.admin-ios-theme:not(:has(.admin-m[data-section="iriss"])) button` pievieno `backdrop-filter: blur(12px)` un ēnas (WebKit metrikās tas iekrāso 25 pogas `/admin/dashboard`, 40 pogas `/admin/vin-scan`, 19 pogas `/admin/izmaksas`).
  - `app/admin/admin-mobile.css:242`, `app/admin/mobile/glass.css:74`, `app/admin/mobile/pages-glass.css:57,250`, `app/admin/mobile/order-glass.css:14` - `backdrop-filter: blur(20px-24px)` un `box-shadow` uz pogām, segmentiem un kartītēm.
  - `app/admin/admin-pro-order-theme.css` - lineārais gradients uz `#admin-order-block-auto-records`.
  - `components/admin/OrderDetailWorkspace.tsx` (14 trāpījumi), `AdminOrderCopilotPanel.tsx` (7), `AdminOrdersTable.tsx` (7), `AdminOrderDetailView.tsx` (5), `AdminClientLinkButton.tsx` (4).
  - Publiskā mājaslapa `/lv`: galvenajai CTA pogai `PASŪTĪT PROVIN AUDITU 99,99 €` ir gradients/spīdums.
- **Ieteicamais labojums:** Noņemt globālo `backdrop-filter` un `box-shadow` no pogu un kartīšu stiliem (`admin-ios-theme.css`, `mobile/*glass.css`), pārejot uz plakanām pogām ar 1px apmali vai vienkrāsainu aizpildījumu.

#### 9. Vairākas augšējās vadības joslas telefonā (pret noteikumu: viena kompakta augšējā josla + apakšējā cilņu josla)
- **Faili / komponentes:** `components/admin/mobile/AdminMobileChrome.tsx:95-170`, `components/admin/AdminOrdersTable.tsx`, `components/admin/AdminAtraParbaudePage.tsx:775-788`, `app/admin/(dashboard)/partneri/page.tsx`
- **Problēma:**
  - `AdminMobileTopBar` vienmēr izliek `AdminWorkspaceSwitch` atsevišķā otrajā rindā zem milzīga `34px` / `28px` virsraksta (`data-amx-ws-row`).
  - `Vairāk` apakšlapās (`kopsavilkums`, `statistika`, `partneri`, `teksti`) virs virsraksta vēl ir atsevišķa balta `< Atpakaļ` rinda (`AdminMobileBackRow`), un zem virsraksta atkal ir `IRISS/PRO` vai cilņu josla.
  - `/admin/dashboard` telefonā virs pirmās pasūtījuma kartītes ir 4 joslas (demo baneris + virsraksts ar 3 pogām + `IRISS/PRO` + meklēšanas josla + filtru josla ar nogrieztu `Bez`).
- **Ieteicamais labojums:** Apvienot mobilās lapas augšu vienā kompaktā 48-52px augšējā joslā (kreisajā pusē `<` vai kompakts `PRO|IRISS`, vidū 17px nosaukums, labajā pusē max 1-2 darbību ikonas). Meklēšanu un filtrus paslēpt aiz ikonas vai atvērtā paneļa.

#### 10. Skaidrojošie palīgteksti admin skatos
- **Faili / komponentes:**
  - `app/admin/(dashboard)/partneri/page.tsx` + `AdminB2bInvitePanel.tsx` (5 skaidrojošas rindkopas vienā skatā: reģistrācijas skaidrojums zem H1, ielūguma skaidrojums, tukšo cenu skaidrojums, veco paku cenu skaidrojums, tukšā saraksta instrukcija).
  - `app/admin/(dashboard)/statistika/page.tsx` (8 palīgteksti datorā / 5 telefonā: apakšvirsraksts zem H1, `Skaitītāji bez VIN, numurzīmēm un IP...`, paskaidrojumi zem katra KPI).
  - `app/admin/(dashboard)/agregatu-zinasanas/page.tsx` (4 rindu instrukcija ar numerētu sarakstu virs pogām).
  - `app/admin/(dashboard)/teksti/page.tsx` (`Visi automātiskie un iepriekš aizpildītie teksti. Ja tekstu nemaini...`).
  - `app/admin/(dashboard)/blogs/page.tsx` (`Manuāli pārvaldi IRISS ierakstus...` - turklāt virs šī teksta ir uzraksts `PRO`, bet tekstā minēts `IRISS`!).
  - `app/admin/(dashboard)/kopsavilkums/page.tsx` (`Audita SLA 48 h, dīlera datu 24 h...`).
  - `app/admin/(dashboard)/pro/page.tsx` (visa `Paziņojumi šajā ierīcē` kartīte telefonā ar Safari soli pa solim instrukciju).
  - `components/admin/AdminOrdersTable.tsx` (eksporta skaidrojums zem pogām `Rezerves kopija: pasūtījumu melnraksti un indeksi...`).
  - `app/admin/(dashboard)/dilera-dati` / `AdminDealerCheckPage.tsx` (skaidrojošā kartīte apakšā `Ievadi VIN vai numurzīmi un atzīmē OneAuto avotus...`).
- **Ieteicamais labojums:** Izņemt pašsaprotamos aprakstus zem H1 un kartītēs; ja tehniska piezīme ir kritiska (piem. par eksportu vai SLA), pārvietot to aiz kompakta `?` rīka padoma vai saglabāt tikai dokumentācijā.

---

### P2 - Izkārtojuma, pogu izmēru, fontu, lielo burtu un tukšo laukumu neatbilstības

#### 11. Pogu izmēru, formu un krāsu neatbilstība starp PRO admin lapām
- **Pierādījumi no WebKit DOM metrikām un ekrānuzņēmumiem:**
  - Unikālie pogu augstumi datorā atšķiras dramatiski pat vienas lapas ietvaros:
    - `/admin/vin-scan`: **12 dažādi augstumi** (`21, 22, 27, 29, 32, 34, 36, 38, 42, 48, 58, 66 px`).
    - `/admin/dashboard`: 6 augstumi (`20, 22, 28, 32, 34, 36 px`).
    - `/admin/partneri`: vienā ekrānā blakus ir **zila** poga `Izveidot ielūgumu` (31px) un **oranža** poga `B2B + Jauns partneris` (30px).
    - `/admin/blogs`: zilas pogas `Jauns ieraksts` (44px, `rounded-xl`) un `Rediģēt` (28px, pilna kapsula).
    - `/admin/dashboard` un `/admin/izsolu-arhivs`: melnas pogas `+ Jauns` (32px), `Nolasīt nākamo soli` (36px).
    - `/admin/login`: zila poga `Pieteikties` (54px).
- **Ieteicamais labojums:** Ieviest 3 stingrus plakanu pogu izmērus visā adminā (`sm: 32px`, `md: 36px`, `mobile: 44px`), vienotu stūra rādiusu (`rounded-lg` vai `rounded-xl`) un vienu primārās pogas krāsu (piem. `#111111` ar baltu tekstu, bez zilas/oranžas jauktās lietošanas).

#### 12. Lielo un mazo burtu (capitalization), terminu un ikonu nekonsekvence
- **Faili / komponentes:** `components/admin/AdminSidebar.tsx`, `app/admin/(dashboard)/pro/page.tsx`, `components/admin/AdminOrdersTable.tsx`, `app/admin/(dashboard)/atras-vertesanas/page.tsx`, `app/admin/(dashboard)/statistika/page.tsx`, `app/admin/(dashboard)/izsolu-arhivs/page.tsx`
- **Problēmas:**
  - **Sadaļu nosaukumi atšķiras** starp sānjoslu/`Vairāk` un `/admin/pro` sākumlapu:
    - `Ātrā pārbaude` (sānjosla/Vairāk) pret `VIN pārbaude` (`/admin/pro`)
    - `Izsoļu portālu arhīvs` (sānjosla/Vairāk) pret `Izsoļu arhīvs` (`/admin/pro` un mobilajā H1)
    - `Ātrie vērtējumi` (sānjosla/Vairāk) pret `Ātrie` (`/admin/pro`)
    - `Tekstu šabloni` (sānjosla/Vairāk) pret `Teksti` (`/admin/pro`)
  - **Ikonas atšķiras** vienai un tai pašai sadaļai: `Pasūtījumi` lieto mājas ikonu datora sānjoslā, auto ikonu `/admin/pro`, iesūtnes ikonu `Vairāk` izvēlnē; `Rēķini` lieto `€` datora sānjoslā, bet `$` kvīts ikonu `Vairāk` izvēlnē; `Izsoļu portālu arhīvs` `Vairāk` izvēlnē dublē skenera ikonu no `Ātrā pārbaude`.
  - **Lielie burti un atstarpes:**
    - `KAVĒJAS 194 D` (lielie burti datorā `/admin/dashboard`) pret `Kavē 194 d` (mobilajā `/admin/dashboard`) pret `Kavējas 194 d` (`/admin/kopsavilkums`).
    - `/admin/atras-vertesanas` datorā trūkst atstarpes pirms skaitļa: `Gaida atbildi(0)`, `Pabeigti(0)`, `Noraidīti(0)`, `Visi(0)` (salīdzinājumā ar `E-pasts 0` lapā `/admin/teksti`), un virs latviešu H1 ir angļu virsrakstiņš `LEAD`.
    - `/admin/statistika`: datorā KPI etiķetes ir LIELAJIEM BURTIEM (`PIEPRASĪJUMI`, `VIN SEKMĪGI`), bet telefonā teikuma reģistrā (`Pieprasījumi`, `VIN sekmīgi`), lai gan sadaļu virsraksti paliek lielajiem burtiem.
    - `/admin/dashboard` filtru terminoloģija atšķiras starp datoru (`Zaļš / Oranžs / Sarkans`) un telefonu (`Jāpēta / Labi / Riski`).
    - `/admin/izsolu-arhivs` ievades vietturis ir `17 ZĪMES` (lielajiem burtiem), bet `/admin/vin-scan` ir `WBA... vai AB1234` (jauktais reģistrs).
- **Ieteicamais labojums:** Definēt vienu kopīgu navigācijas reģistru (nosaukums + ikona) gan sānjoslai, gan `/admin/pro`, gan `Vairāk`; vienādot statusu etiķetes un atstarpes pirms skaitītājiem; aizstāt `LEAD` ar `PRO` vai noņemt virsrakstiņu, un nomainīt `$` ikonu `Rēķini` sadaļā uz `€`.

#### 13. Izlīdzinājuma un tukšo laukumu problēmas datorā un telefonā
- **Faili / komponentes:**
  - `app/admin/(dashboard)/kopsavilkums/page.tsx`: datorā H1 `Rīta kopsavilkums` ir izlīdzināts pašā kreisajā malā, bet KPI un pasūtījumu saraksts ir šaurā centrētā kolonnā (`max-w-lg`) ar ~55% tukša ekrāna pa malām.
  - `app/admin/(dashboard)/statistika/page.tsx`: šaura centrēta kolonna (`max-w-3xl`) ar tukšām joslām abās pusēs, atšķirībā no pilna platuma `/admin/izmaksas`, `/admin/partneri`, `/admin/dashboard`.
  - `components/admin/AdminOrdersTable.tsx`: datorā virs tabulas filtri (pa kreisi) un darbību pogas (pa labi) ir divās atsevišķās rindās ar diagonālu tukšumu; pašā tabulā kolonnas `SUMMA` un `KLIENTS` ir saspiestas kopā, atstājot milzīgus tukšus laukumus starp `MARKA, MODELIS, VIN` un `SUMMA` un starp `KLIENTS` un `DATUMS`.
  - `app/admin/(dashboard)/teksti/page.tsx`: tukšā stāvoklī kreisā paneļa kartīte ir balts tukšs taisnstūris bez paziņojuma (kā `Nav šablonu`), un apakšējie ~75% ekrāna ir tukši.
  - `components/admin/AdminAtraParbaudePage.tsx` (dators): apakšējie ~45% no 900px augstuma ir tukši; `VIN vai numurs` un `Sludinājums` ievades laukiem ir dubultas noapaļotas apmales (ievade iekšā rāmī), bet poga `Pārbaudīt` ir augstāka un citā stilā.
  - `app/[locale]/page.tsx` (publiskā mājaslapa `/lv`):
    - **Telefonā (iPhone 14, 390x844):** starp `5,0 Google` un cenu kartīti ir ~230px tukšs tumšs punktiņu laukums, kas izstumj galveno pasūtījuma CTA pogu **zem pirmā ekrāna** (below the fold).
    - **Datorā (1440x900):** sīkdatņu piekrišanas logs apakšējā kreisajā stūrī tieši pārklāj `5,0 Google` uzticības vērtējumu.
- **Ieteicamais labojums:**
  - Vienādot admin lapu konteineru platumu un kreiso izlīdzinājumu (H1 vienmēr saskan ar satura kreiso malu).
  - Pasūtījumu tabulā sabalansēt kolonnu platumus un salikt filtrus ar darbībām kompaktākā rindā.
  - Mājaslapas mobilajā Hero blokā samazināt vertikālo tukšumu, lai galvenā pasūtījuma poga būtu redzama bez ritināšanas.
  - Sīkdatņu piekrišanas joslu datorā novietot tā, lai tā neaizsedz `5,0 Google` bloku.

#### 14. Fontu neatbilstības un bojātas `/dev/*` priekšskatījuma lapas
- **Faili / komponentes:**
  - `app/admin/admin-mobile.css:594` un `components/admin/LvDealerPlate.tsx:69` - `Barlow Condensed` fonts (LV numurzīmes dizainam, bet atkāpjas no Inter noteikuma).
  - `app/admin/mobile/glass.css:29` - `font-family: Inter, ui-sans-serif...` neatsaucas uz `var(--font-inter)` (Next.js fontu mainīgais), atšķirībā no `app/admin/admin-ios-theme.css:66`.
  - `app/dev/pro-order-rail-preview/page.tsx` un `app/dev/admin-mobile-shell/page.tsx` - izmet Next.js izpildes kļūdu `Missing <html> and <body> tags in the root layout`, tāpēc tās neielādē `Inter` fontu un krīt atpakaļ uz `-webkit-standard` / `-apple-system`.
- **Ieteicamais labojums:** Nomainīt `glass.css:29` uz `var(--font-inter), sans-serif`; pārliecināties, vai numurzīmes `Barlow Condensed` ir apzināts izņēmums; pievienot `app/dev/layout.tsx` ar saknes `<html>`/`<body>` un `Inter` fontu, ja `/dev/*` priekšskatījumi vēl tiek lietoti dizaina pārbaudei.

---

## Artefaktu saraksts (tikai lokāli, netiek pievienoti git)

Visi 43 WebKit ekrānuzņēmumi (ar tukšu/demo vidi, bez klientu datiem un bez VIN) glabājas `/opt/cursor/artifacts/design-review-2026-12/`:
- Mājaslapa: `desktop-home-lv.png`, `desktop-home-lv-full.png`, `iphone-home-lv.png`, `iphone-home-lv-full.png`
- Admin (dators + iPhone): `admin-login`, `admin-dashboard`, `admin-pro`, `admin-kopsavilkums`, `admin-vin-scan` (+ `iphone-admin-vin-scan-hydrated.png`), `admin-dilera-dati`, `admin-izsolu-arhivs`, `admin-atras-vertesanas`, `admin-statistika`, `admin-izmaksas`, `admin-partneri`, `admin-b2b-demo`, `admin-blogs`, `admin-agregatu-zinasanas` (dators), `admin-teksti`, `admin-commission-invoice`, `admin-pretrunu-statistika`, `iphone-admin-vairak-menu.png`, `dev-pro-order-preview`, `dev-mobile-shell`.
