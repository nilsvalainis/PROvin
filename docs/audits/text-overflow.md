# Garu tekstu pārplūšanas audits (TXO)

**Datums:** 2026-12-04  
**1. solis:** audits + testi (TXO reģistrs). **2. solis (PR #1766):** laboti tikai «drošie» punkti (21 no 28). **Atlicis:** 7 («lēmums Claude/Nils»).  
**Tvērums:** PROVIN un IRISS admin + publiskā vietne (desktop un mobile). **Nav** PDF ģenerēšanas koda.

## Saistītie darbi (nedublēt)

| Avots | Ko jau sedz |
|-------|-------------|
| `lib/admin-mobile-audit.test.ts` | PRO/IRISS telefona chrome, pasūtījumu `line-clamp-2`, Pavadzīmju `flex-wrap` |
| `lib/iriss-logistika-mobile-overflow.test.ts` | Loģistikas `minmax(0,1fr)`, Kartes toolbar `flex-wrap`, Lietotāji e-pasts |
| `components/admin/mobile/order-sources-glass.css` | PRO telefons: avotu nosaukums wrap, garš valsts nosaukums + statuss |
| `docs/audits-2026-10/darba-uzdevums.md` | Kājenes rekvizītu 9 px / kontrasts |
| GitHub **#1762** | Kontrasts, ne TXO |
| `lib/text-overflow-audit.test.ts` | `TEXT_OVERFLOW_KNOWN_DEBT_COUNT = 7`, regresa testi |

## TXO reģistrs

| ID | Statuss | Vieta | Dzinējs |
|----|---------|-------|---------|
| TXO-001 | **Labots 2. solis** | `AdminGlobalSearch.tsx` - `title` uz truncate | drošs |
| TXO-002 | **Labots 2. solis** | `AdminMobileChrome.tsx` - `title` virsrakstam/apakšvirsrakstam | drošs |
| TXO-003 | **Labots 2. solis** | `IrissOrderRoom.tsx` - e-pasts `min-w-0`, `max-w-[65%]`, `overflow-wrap:anywhere`, `title` | drošs |
| TXO-004 | **Labots 2. solis** | `IrissOrderRoom.tsx` - `title` vārdam un `doc.name` | drošs |
| TXO-005 | **Labots 2. solis** | `AdminVinScanSourceTable.tsx` - `title={item.label}` | drošs |
| TXO-006 | Atlicis | `AdminSourceBlockHeader.tsx` desktop garš label | lēmums Claude/Nils |
| TXO-007 | Atlicis | `AdminSourceBlockHeader.tsx` phone `truncate` + `nowrap` | lēmums Claude/Nils |
| TXO-008 | **Labots 2. solis** | `AdminSavableAttachmentRow.tsx` - `break-all` skatā | drošs |
| TXO-009 | Atlicis | `PageBreadcrumbs.tsx` | lēmums Claude/Nils |
| TXO-010 | **Labots 2. solis** | `IrissOfferPublicChrome.tsx` KvRow - `min-w-0`, `overflow-wrap:anywhere` | drošs |
| TXO-011 | **Labots 2. solis** | `IrissOfferPublicChrome.tsx` footer `pathHint` + `title` | drošs |
| TXO-012 | **Labots 2. solis** | `IrissOfferForm.tsx` URL + `title` | drošs |
| TXO-013 | Atlicis | `IrissOfferForm.tsx` virsraksts `truncate` | lēmums Claude/Nils |
| TXO-014 | **Labots 2. solis** | `IrissStaffAppShell.tsx` - `title` | drošs |
| TXO-015 | **Labots 2. solis** | `IrissStaffUsersClient.tsx` - `title` vārdam/e-pastam | drošs |
| TXO-016 | **Labots 2. solis** | `IrissPavadzimesListClient.tsx` - `title` mobilajā kartē un pasūtījuma saitē | drošs |
| TXO-017 | Atlicis | `AdminOrdersTable.tsx` desktop tabula | lēmums Claude/Nils |
| TXO-018 | Atlicis | `AdminUnpaidOrdersPanel.tsx` | lēmums Claude/Nils |
| TXO-019 | Atlicis | `B2bPartnerRawData.tsx` servisa tabula | lēmums Claude/Nils |
| TXO-020 | **Labots 2. solis** | `email-layout.ts` `emailFactsRow` - `word-break` | drošs |
| TXO-021 | **Labots 2. solis** | `email-layout.ts` `emailStatusCardRow` auto rinda - `word-break` | drošs |
| TXO-022 | **Labots 2. solis** | `IrissLogistikaCabinet.tsx` - `title` | drošs |
| TXO-023 | **Labots 2. solis** | `IrissSludinajumiListClient.tsx` - `title` paziņojumam | drošs |
| TXO-024 | **Labots 2. solis** | `IrissSludinajumiActivePills.tsx` - `title` | drošs |
| TXO-025 | **Labots 2. solis** | `SampleReportLightbox.tsx` - `title` | drošs |
| TXO-026 | **Labots 2. solis** | `MobileDealerOrderPanel.tsx` - `title` darbiem | drošs |
| TXO-027 | **Labots 2. solis** | `B2bPartnerCatalog.tsx` - `title` | drošs |
| TXO-028 | **Labots 2. solis** | `VinScanV4Paid.tsx` - `title={label}` | drošs |

**Known debt skaits:** 7 (`TEXT_OVERFLOW_KNOWN_DEBT_COUNT`).

### Detalizācija (sākotnējais audits)

Pilns problēmas/ieteikuma apraksts saglabāts git vēsturē (1. solis `docs/audits/text-overflow.md` commit `32dbeabac`). 2. solis nemaina vizuālo hierarhiju īsam saturam - tikai `title`, `min-w-0`, `break-all` / `overflow-wrap` / e-pasta `word-break`.

## TXO-OK (jau labi pirms TXO vai no citiem darbiem)

| ID | Vieta | Kāpēc OK |
|----|-------|----------|
| TXO-OK-001 | `IrissPasutijumiListRow`, `AdminOrdersTable` mobilās kartītes | `line-clamp-2`, `break-words` |
| TXO-OK-002 | `IrissLogistikaClient` | `minmax(0,1fr)`, `flex-wrap` |
| TXO-OK-003 | `order-sources-glass.css` | Avotu wrap telefonā |
| TXO-OK-004 | `IrissStaffUsersClient` mobilā e-pasta kolonna | `[overflow-wrap:anywhere]` |
| TXO-OK-005 | `AdminVinScanV4` | `minmax(0,1fr)`, `anywhere` |
| TXO-OK-006 | `IrissOfferPublicView`, `PdClientView` | VIN `break-all` |
| TXO-OK-007 | `email-layout.ts` pielikumi | `word-break:break-all` |
| TXO-OK-008 | `AdminSavablePortfolioFileRow` | `break-all` |
| TXO-OK-009 | `VinDecoderTool` | `break-words` |
| TXO-OK-010 | `OrderForm` | Plati lauki |
| TXO-OK-011 | `MobileDealerOrderPanel` piezīmes | `[overflow-wrap:anywhere]` |
| TXO-OK-012 | `AdminSendReportDialog` | `title` uz truncate |

## Nākamais solis

TXO-006, 007, 009, 013, 017-019 - tikai ar Nila/Claude lēmumu par izkārtojumu (desktop tabulas, breadcrumbs, avotu galvenes desktop).