# Garu tekstu pārplūšanas audits (TXO)

**Datums:** 2026-12-04 (1. solis - tikai audits un testi, bez UI labojumiem)  
**Tvērums:** PROVIN un IRISS admin + publiskā vietne (desktop un mobile, ~390 px). **Nav** PDF ģenerēšanas koda (`lib/*pdf*`, `client-report-html.ts`, `owner-mileage-block-html.ts` u.c.).  
**Nav** veikta: dzīva pārlūka pārbaude (tikai koda un esošo mobilo CSS guards lasīšana).

## Saistītie darbi (nedublēt)

| Avots | Ko jau sedz |
|-------|-------------|
| `lib/admin-mobile-audit.test.ts` | PRO/IRISS telefona chrome (nav sticky galvenes), pasūtījumu kartīšu `line-clamp-2`, Pavadzīmju `flex-wrap`, globālā meklēšana necaurredzama |
| `lib/iriss-logistika-mobile-overflow.test.ts` | Loģistikas `minmax(0,1fr)` režģis, Kartes toolbar `flex-wrap`, pavadzīmju josla, Lietotāji e-pasts `[overflow-wrap:anywhere]` |
| `components/admin/mobile/order-sources-glass.css` | PRO telefons: avotu galvenes nosaukums wrap, garš valsts nosaukums + statuss nākamajā rindā (03.12) |
| `docs/audits-2026-10/darba-uzdevums.md` | Kājenes rekvizītu 9 px / kontrasts - **cits** audits, šeit neiekļauts |
| GitHub **#1762** (kontrasta audits) | Krāsu kontrasts, ne teksta pārplūšana - šeit neiekļauts |
| `docs/komandu-zinojumi.md` (fix/pro-telefons-tumsais) | Tumšā režīma kontrasts + avotu «Nīderlande» wrap - daļēji pārklājas ar TXO-OK-003 |

## TXO parādi

| ID | Vieta | Problēma | Ietekme | Ieteikums | Dzinējs |
|----|-------|----------|---------|-----------|---------|
| TXO-001 | `components/admin/AdminGlobalSearch.tsx:45-46` | Rezultātu `truncate` virsrakstam un apakšvirsrakstam nav `title` | Garš VIN, e-pasts vai modeļa virkne meklēšanā nogriežas ar «…», pilns teksts nav pieejams (hover/long-press) | `title={hit.title}` / `title={hit.subtitle}` vai kopēšanas saīsne | drošs |
| TXO-002 | `components/admin/mobile/AdminMobileChrome.tsx:73-81,115-127` | Virsraksts/apakšvirsraksts `truncate` bez `title`, ja nav `wrapTitle` / `monoSubtitle` | Garš lapas nosaukums (piem. pasūtījuma refs) telefonā kļūst nolasāms tikai fragmentā | `title={title}` uz `h1`; apakšvirsrakstam `title` vai piespiest `monoSubtitle` VIN rindām | drošs |
| TXO-003 | `components/admin/IrissOrderRoom.tsx:1670-1672` | Klienta e-pasts: `flex justify-between` + `<b className="truncate">` bez `min-w-0` | Garš e-pasts var izspiest izkārtojumu vai nogriezt bez piekļuves pilnam tekstam mobilajā klienta kartī | `min-w-0 max-w-[65%]`, `[overflow-wrap:anywhere]` vai `title={rec.email}` | drošs |
| TXO-004 | `components/admin/IrissOrderRoom.tsx:1364,2218` | Klienta vārds / faila nosaukums `truncate` bez `title` | Operators neredz pilnu vārdu vai garu PDF nosaukumu | `title` vai `break-words` + `line-clamp-2` | drošs |
| TXO-005 | `components/admin/AdminVinScanSourceTable.tsx:213` | Avota nosaukuma šūna `truncate`, blakus kolonnai ar `title={text}` | Garš avota apraksts ātrajā pārbaudē nogriežas bez tooltip | `title={item.label}` vai īsāks mobilais layout | drošs |
| TXO-006 | `components/admin/AdminSourceBlockHeader.tsx:149-152` | **Desktop:** avota virsraksts `<span>{label}</span>` bez `truncate` / `break-words` | Īpaši gari OEM virsraksti (piem. «transportlīdzekļa…») var paplašināt rindu vai spiest statusa čipus | `min-w-0 break-words` galvenē vai saīsināts phone-label arī desktop | lēmums Claude/Nils |
| TXO-007 | `components/admin/AdminSourceBlockHeader.tsx:117` | **Telefons:** `truncate whitespace-nowrap` uz phone label | Īstermiņā daļēji labo `order-sources-glass.css`, bet CSS un TSX still conflict | Vienot ar glass.css (wrap) un noņemt `whitespace-nowrap` no TSX | lēmums Claude/Nils |
| TXO-008 | `components/admin/AdminSavableAttachmentRow.tsx:74` | Skatījuma režīmā `fileName` `font-mono` bez `break-all` | Garš fails (`aaaaaaaa….pdf`) var paplašināt kartīti | Kā `AdminSavablePortfolioFileRow`: `break-all` | drošs |
| TXO-009 | `components/seo/PageBreadcrumbs.tsx:27-36` | `truncate` uz pēdējā / starpposma segmenta bez `title`; `inline-flex` rindā | Garš bloga virsraksts vai lapas nosaukums nogriežas (mobilē īsāks platums) | `title={item.name}` vai `flex-wrap` bez truncate uz pēdējā | lēmums Claude/Nils |
| TXO-010 | `components/iriss-offer-public/IrissOfferPublicChrome.tsx:35-44` | `IrissOfferPublicKvRow`: vērtība labajā pusē bez `min-w-0` / laušanas | Garš VIN, reģ. nr. vai cena var iziet ārpus 720 px kartes | `min-w-0 text-right [overflow-wrap:anywhere]` vai `break-all` VIN laukiem | drošs |
| TXO-011 | `components/iriss-offer-public/IrissOfferPublicChrome.tsx:67` | `pathHint` `truncate` bez `title` | Garš token ceļš kājenē neredzams pilnībā | `title={pathHint}` | drošs |
| TXO-012 | `components/admin/IrissOfferForm.tsx:754` | Sludinājuma URL `truncate` brīdinājumā bez `title` / kopijas | Operators neredz pilnu saiti | `title`, `break-all` vai saīsne «Kopēt» | drošs |
| TXO-013 | `components/admin/IrissOfferForm.tsx:385` | Piedāvājuma virsraksts `truncate` (garš auto + klients) | IRISS admin mobilē virsraksts var kļūt nolasāms tikai fragmentā | `line-clamp-2 break-words` vai `title` | lēmums Claude/Nils |
| TXO-014 | `components/admin/IrissStaffAppShell.tsx:116,190,236` | Sānjoslas / tabs `truncate` bez `title` | Garš moduļa nosaukums vai lietotāja vārds | `title={item.label}` / `title={name}` | drošs |
| TXO-015 | `components/admin/IrissStaffUsersClient.tsx:306-307` | Desktop lietotāju saraksts `truncate` vārdam/e-pastam (telefonā cits layout ar `anywhere`) | Garš uzņēmuma e-pasts desktop kolonnā nogriežas | `title` vai `[overflow-wrap:anywhere]` arī desktop | drošs |
| TXO-016 | `components/admin/IrissPavadzimesListClient.tsx:527-609` | Desktop tabula `overflow-x-auto`, rindas `whitespace-nowrap` | Šaurā logā horizontālā ritināšana (paredzēta), bet marķa/modelis `truncate` bez `title` | Apzināta ritināšana OK; pievienot `title` garām šūnām | drošs |
| TXO-017 | `components/admin/AdminOrdersTable.tsx:1510-1574` | Desktop tabula `whitespace-nowrap`; dažās šūnās `title` jau ir (mm, VIN) | Plašā desktop layout - OK; ļoti šaurā logā daudz horizontālās ritināšanas | Atstāt tabulu; dokumentēt kā apzinātu; mobilajām kartītēm jau `break-words` | lēmums Claude/Nils |
| TXO-018 | `components/admin/AdminUnpaidOrdersPanel.tsx:157-245` | Līdzīga `whitespace-nowrap` tabula + `truncate` klienta kolonnā | Neapmaksāto saraksts plūst horizontal uz ~768-1024 px | Mobilā kartītes pārbaudīt atsevišķi; desktop - `title` vai responsīvs hide kolonnas | lēmums Claude/Nils |
| TXO-019 | `components/b2b/B2bPartnerRawData.tsx:135-156` | Servisa vēstures tabula `min-w-[36rem]` iekš `overflow-x-auto` | B2B partnera mobilajā skatā obligāta horizontālā ritināšana | Kompaktāks mobile layout vai sakraušanas kartītes | lēmums Claude/Nils |
| TXO-020 | `lib/email/email-layout.ts:217` | `emailFactsRow` liela `font-size:22px` vērtība bez `word-break` | Ļoti garš skaitlis vai īss VIN flīzē var plēst kolonnu ~320 px clientos | `word-break:break-word` uz vērtības `<p>` | drošs |
| TXO-021 | `lib/email/email-layout.ts:195-197` | `emailStatusCardRow` auto nosaukums bez laušanas | Garš «Mercedes-Benz …» virkne statusa kartē | `word-break:break-word` vai `overflow-wrap:anywhere` uz auto rindas | drošs |
| TXO-022 | `components/admin/iriss-logistika/IrissLogistikaCabinet.tsx:818-819,848-849` | Dokumentu virsraksti `truncate` bez `title` | Garš faila / uzdevuma nosaukums kabinetā neredzams | `title={doc.title}` | drošs |
| TXO-023 | `components/admin/iriss-sludinajumi/IrissSludinajumiListClient.tsx:1403` | Paziņojuma rinda `truncate` (`clientName · title`) | Garš klients + virsraksts pazūd | `title` uz `span` vai divas rindas mobilē | drošs |
| TXO-024 | `components/admin/iriss-sludinajumi/IrissSludinajumiActivePills.tsx:26` | Filtra pill `truncate` bez `title` | Garš filtra teksts (gads, platforma) | `title={pill.label}` | drošs |
| TXO-025 | `components/home/SampleReportLightbox.tsx:71` | Lightbox virsraksts `truncate` bez `title` | Garš parauga atskaites nosaukums | `title={...}` | drošs |
| TXO-026 | `components/admin/mobile/MobileDealerOrderPanel.tsx:162` | Dīlera «darbi» lauks `truncate` bez `title` | Garš OEM/apkopes teksts | `title={r.works}` vai `line-clamp-2` | drošs |
| TXO-027 | `components/b2b/B2bPartnerCatalog.tsx:295` | Pakas virsraksts `truncate` (fiksēts copy - zems risks) | Teorētiski garš tulkojums | `title` profilaksei | drošs |
| TXO-028 | `components/admin/vin-scan-v4/VinScanV4Paid.tsx:45` | Rindas label `truncate` bez `title` (blakus bloks ar title) | Neliela neatbilstība ar blakus paneli | `title={label}` | drošs |

**Known debt skaits:** 28 (saskaņots ar `TEXT_OVERFLOW_KNOWN_DEBT_COUNT` test failā).

## TXO-OK (jau apzināti labi vai nesen labots)

| ID | Vieta | Kāpēc OK |
|----|-------|----------|
| TXO-OK-001 | `components/admin/IrissPasutijumiListRow.tsx`, `AdminOrdersTable.tsx` mobilās kartītes | `max-md:line-clamp-2`, `break-words` (sk. `lib/admin-mobile-audit.test.ts`) |
| TXO-OK-002 | `components/admin/iriss-logistika/IrissLogistikaClient.tsx` | `grid-cols-[minmax(0,1fr)]` un Karte toolbar `flex-wrap` (`lib/iriss-logistika-mobile-overflow.test.ts`) |
| TXO-OK-003 | `components/admin/mobile/order-sources-glass.css:55-68` | Avotu nosaukumi telefonā wrap; garš valsts nosaukums pārnes statusu |
| TXO-OK-004 | `components/admin/IrissStaffUsersClient.tsx:357` | E-pasta kolonna ar `[overflow-wrap:anywhere]` |
| TXO-OK-005 | `components/admin/vin-scan-v4/AdminVinScanV4.tsx` | Daudz `minmax(0,1fr)`, `overflow-wrap:anywhere` uz vērtībām |
| TXO-OK-006 | `components/iriss-offer-public/IrissOfferPublicView.tsx`, `PdClientView.tsx` | VIN ar `break-all` |
| TXO-OK-007 | `lib/email/email-layout.ts:231` | Pielikumu faili ar `word-break:break-all` |
| TXO-OK-008 | `components/admin/AdminSavablePortfolioFileRow.tsx` | Faila nosaukums ar `break-all` |
| TXO-OK-009 | `components/vin-decoder/VinDecoderTool.tsx` | Rezultātu `dd` ar `break-words` |
| TXO-OK-010 | `components/OrderForm.tsx` | Plati lauki `w-full`; validācija VIN/e-pasts (garums parasti ietilpst) |
| TXO-OK-011 | `components/admin/mobile/MobileDealerOrderPanel.tsx` | Piezīmes ar `[overflow-wrap:anywhere]` |
| TXO-OK-012 | `components/admin/AdminSendReportDialog.tsx:348-351` | Truncate ar `title={row.title}` |

## 2. solis (vēl nav)

- Prioritāšu secība: TXO-003, TXO-008, TXO-010, TXO-001, TXO-020/021 (e-pasts), pēc tam desktop tabulu politika (TXO-017-019).
- Katrs labojums ar mērķētu Vitest uzvedību; bez vizuāla regresa bez Nila «jā», ja maina redzamo izkārtojumu.