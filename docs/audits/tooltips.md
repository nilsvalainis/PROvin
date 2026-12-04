# Tooltip un ikonu-pogu audits (1. solis)

Datums: 2026-12-04. Apgabali: PRO admin, IRISS admin, B2B partneru daļa, publiskā vietne.  
Šajā solī kods **nav** labots; tikai inventārs un parāda reģistrs.

## Mērķi

1. Atrast pogas/saites **tikai ar ikonu** (bez redzama teksta; `sr-only` un blakus teksts skaitās).
2. Kartēt esošos hint risinājumus: `title=`, `aria-label`, `AdminInfoTip`, CSS hover `role="tooltip"`, stāvokļa popoveri, `IrissAnchoredPopover`.
3. Pārbaudīt: desktop tooltip/title, `aria-label` konsekvenci, mobilās pieejamības riskus, dublētus patternus, LV darbības vārdu vienotību, zīmolu un defises noteikumus.

## Tooltip pattern karte

| Kods | Implementācija | Galvenie faili |
| --- | --- | --- |
| P-01 | Natīvs HTML `title=` uz interaktīviem elementiem | Visi admin/B2B daži publiski |
| P-02 | `AdminInfoTip` (`<details>` + `summary`, `title` + `aria-label` uz «i») | PD, waybill, IRISS iestatījumi |
| P-03 | CSS `:hover` / `focus-within` bloks ar `role="tooltip"` | `Tp5DesktopFeatureIconRow`, `demo/azvin/AzvinHero` |
| P-04 | Popover ar stāvokli + `canHoverFinePointer()` | `Tp5TurnaroundInfoTip`, `Tp5DealerRefundTip`, `B2bPartnerCatalog` `GuaranteeInfoTip`, `AzvinPricingCard` `FeatureInfoTip` |
| P-05 | `Tp5DealerBrandsTip` (HUD / modālis) | Publiskā cenu lapa |
| P-06 | `IrissAnchoredPopover` | Sludinājumu kartes, overflow izvēlnes |
| P-07 | Hover `role="tooltip"` piezīmju punktam | `AdminOrderNote` |
| P-08 | `listingTaxTooltip()` uz badge `<span title=>` | `IrissListTaxBadge` |
| P-09 | `AdminStickyRailV1Item` (`title` + `aria-label` + īss redzams teksts) | PRO pasūtījuma rail |
| P-10 | `AdminClipboardButton` (icon-only, `title` / `aria-label` pāri) | VIN, URL, reģ.nr. |
| P-11 | `AdminMobileGlassSaveStatus` (`quiet` režīmā `sr-only` + `title` saglabātajā) | Mobile admin galvene |

**Paraugi (nav parāds):** `AdminClipboardButton`, B2B maka `+` papildināšana (`messages/lv/partner.json` → `walletTopupTooltip`), `IrissScanLinksDrawer` atvērt/noņemt, `AdminDealerSignalsMenu`, `Tp5TurnaroundInfoTip`, daļa PRO rail un `AdminOrdersTable` šūnu ✓/✕.

**Unicode defises:** `components/**` un `messages/lv/**` interaktīvos `title` / `aria-label` **nav** em dash `—` vai en dash `–`. Ārpus app: `scripts/b2b-partner-catalog.html` (sk. TIP-041).

**Zīmols:** Publiski un B2B hint tekstos jāsaskaņo ar `PROVIN.LV` / `PROVIN Business` (sk. `business-legal-lv.mdc`); atsevišķi parādi šajā solī nav fiksēti.

## LV darbības vārdu parāds (kopsavilkums)

| Semantika | Dažādie varianti | Piemēra faili |
| --- | --- | --- |
| Notīrīt lauku | «Nodzēst», «Nodzēst lauku», «Dzēst» | `AdminFieldResetButton`, `AdminAiPolishTextareaShell`, `ServissPhone` |
| Noņemt elementu | «Noņemt», «Noņemt saiti», «Dzēst» | `PdPhotoSorter`, `IrissScanLinksDrawer`, `DzintarzemeTameSection` |
| Favorīts / saglabāts | «Favorīts», «Saglabāt», «Noņemt no favorītiem», «Noņemt no saglabātajiem» | `IrissListDrawer`, `IrissOrderRoomHitCard`, `IrissListingVehicleCard`, `IrissScanFinds` |

## Atradumi (TIP-001..TIP-041)

| ID | Vieta | Elements | Problēma | Ieteikums | Statuss |
| --- | --- | --- | --- | --- | --- |
| TIP-001 | *Vispārīgi / P-01..P-11* | Tooltip arhitektūra | Nav vienota dokumentācijas / kanona starp admin `AdminInfoTip`, publisko popover un natīvo `title` | Dokumentēt guideline: admin hints = `AdminInfoTip`; publiski informatīvie = popover pattern; ikonu pogām obligāts `aria-label`; `title` papildina desktop | lēmums Claude/Nils |
| TIP-002 | `AdminWhatsAppOpenButton.tsx:92-100` | `labeled` WhatsApp poga | Ir redzams teksts, nav `aria-label` | `aria-label={`Atvērt WhatsApp: ${phone.trim()}`}` | droši |
| TIP-003 | `AdminWhatsAppOpenButton.tsx:108-111` | `labeled` Zvanīt saite | Nav `aria-label` | `aria-label={`Zvanīt: ${phone.trim()}`}` | droši |
| TIP-004 | `AdminWhatsAppOpenButton.tsx:138-146` | Disabled icon WhatsApp `<span>` | `aria-hidden` paslēpj kontroli ekrān lasītājam | Noņemt `aria-hidden`; `aria-label` + disabled semantika | droši |
| TIP-005 | `AdminWhatsAppOpenButton.tsx:150-157` | Compact / icon WhatsApp | `title` satur numuru, `aria-label` vispārīgs | Vienot: `aria-label` iekļauj numuru vai atstāt tikai `aria-label` | lēmums Claude/Nils |
| TIP-006 | `AdminWhatsAppOpenButton.tsx:126-134` | Pill variant «WA» | `title` ar numuru ≠ īsais `aria-label` | Saskaņot abus vai noņemt redundant `title` | droši |
| TIP-007 | `AdminWhatsAppIconButton.tsx:174-177` | Disabled icon span | Kā TIP-004 (`aria-hidden`) | Kā TIP-004 | droši |
| TIP-008 | `AdminWhatsAppPdfSendButton.tsx:93-99` | Aktīvā WA PDF ikona | `title` (`WhatsApp: numurs`) ≠ `aria-label` (ģenerēt PDF) | Saskaņot vai sadalīt lomas (`aria-describedby`) | droši |
| TIP-009 | `AdminSidebar.tsx:562-569` | Iziet (sakļautā sānjosla) | Tikai `title={L.logout}`, nav `aria-label` | `aria-label={L.logout}` | droši |
| TIP-010 | `AdminSidebar.tsx:531-540` | Nav `Link` collapsed | `title={it.label}`, nav `aria-label` | `aria-label={it.label}` uz katru linku collapsed režīmā | droši |
| TIP-011 | `AdminSidebar.tsx:533` | Collapsed navigācija | Hints galvenokārt tikai caur `title` (vājš touch) | Obligāts `aria-label`; `title` opcijā | droši |
| TIP-012 | `IrissOrderRoomHitCard.tsx:123-134` | ★ favorīts (tikai ikona) | Tikai `title`, nav `aria-label` | `aria-label` + saglabāt `aria-pressed` | droši |
| TIP-013 | `IrissOrderRoomHitCard.tsx:135-146` | ✕ slēpt (tikai ikona) | Tikai `title`, nav `aria-label` | `aria-label` no `title` teksta | droši |
| TIP-014 | `IrissListingVehicleCard.tsx:187-202` | Foto overlay ★ / ✕ | Tikai `title`, nav `aria-label` | `aria-label` + vajadzībā `aria-pressed` favorītam | droši |
| TIP-015 | `IrissListingVehicleCard.tsx:225-240` | Saraksta ★ / ✕ rinda | Kā TIP-014 | Kā TIP-014 | droši |
| TIP-016 | `IrissOrderRoomHitCard.tsx:125` vs `IrissListDrawer.tsx:266` | Favorītu nosaukumi | «Saglabāt» / «Noņemt no saglabātajiem» vs «Favorīts» / «Noņemt no favorītiem» | Vienota LV vārdnīca vienam kontekstam (sludinājumi / hits) | lēmums Claude/Nils |
| TIP-017 | `IrissScanFinds.tsx:149-150` | ★ «Saglabāt» | Atšķiras no citurējiem «Favorīts» | Dokumentēt radara kontekstu vai vienot terminoloģiju | lēmums Claude/Nils |
| TIP-018 | `AdminFieldResetButton.tsx:7` | Noklusējuma `title` | «Nodzēst» vs citur «Dzēst» | Vienot: «Dzēst» / «Notīrīt» / konteksta `aria-label` | lēmums Claude/Nils |
| TIP-019 | `AdminClearSourceBlockButton.tsx` | Avota bloka notīrīšana | «Nodzēst…» formulējums | Salāgot ar TIP-018 | lēmums Claude/Nils |
| TIP-020 | `AdminAiPolishTextareaShell.tsx:114-117` | `AdminFieldResetButton` | `title="Nodzēst lauku"` | Kā TIP-018 | lēmums Claude/Nils |
| TIP-021 | `AutoparksV2Iegade.tsx:133-155` | Zīmulis / miskaste | Tikai `title`, nav `aria-label` | `aria-label` no `title` | droši |
| TIP-022 | `PdPhotoSorter.tsx:149-156` | ‹ › kustināt foto | Nav `title`, ir `aria-label` | Pievienot `title` konsekvencei (neobligāti) vai atstāt tikai `aria-label` | droši |
| TIP-023 | `Tp5DesktopFeatureIconRow.tsx:138-145` | Feature ikonas `<button>` | Izskatās kā pogas, nav `onClick`; hover hints | Dekoratīvs: `div` + `aria-hidden` vai skaidrs `disabled` + skaidrojums | lēmums Claude/Nils |
| TIP-024 | `Tp5DesktopFeatureIconRow.tsx:84-91` | `FeatureTooltip` | Papildu teksts tikai hover CSS (nav touch) | Portēt `Tp5TurnaroundInfoTip` pattern vai paļauties tikai uz `aria-label` | lēmums Claude/Nils |
| TIP-025 | `demo/azvin/AzvinHero.tsx` | Feature ikonu rinda | Kā TIP-023 / TIP-024 | Kā TIP-024 | lēmums Claude/Nils |
| TIP-026 | `B2bPartnerCatalog.tsx:224-285` | `GuaranteeInfoTip` | Atsevišķa implementācija no Tp5 / `AdminInfoTip` | Kopīgs `ProvinInfoPopover` vai dokumentēts izņēmums | lēmums Claude/Nils |
| TIP-027 | `OrderDetailWorkspace.tsx:6265-6295` (apt.) | Portfelis / sūtīt pogas | Garš `title` kā vienīgais „dziļais” hints | Īss redzams teksts vai `AdminInfoTip` blakus | lēmums Claude/Nils |
| TIP-028 | `OrderDetailWorkspace.tsx:7915-7918` | Wizard solis punkts | `title` uz `aria-hidden` punkta | Pārvietot aizpildījuma info uz pogas `aria-label` | droši |
| TIP-029 | `AdminAiPolishTextareaShell.tsx:125-133` | ✨ gramatika (tikai ikona) | `title` «Labot gramatiku (AI)» ≠ `aria-label` «Labot gramatiku» | Vienot abus | droši |
| TIP-030 | `AdminOrderNote.tsx:318-333` (apt.) | Piezīmes pilnais teksts | Hover tooltip; touch bez hover | Click/toggle kā `AdminInfoTip` vai redzams teksts | lēmums Claude/Nils |
| TIP-031 | `DzintarzemeTameSection.tsx:595` (apt.) | × noņemt | «Noņemt» kontekstā, citur «Dzēst» | Vienot pēc darbības (noņemt rindu vs dzēst ierakstu) | lēmums Claude/Nils |
| TIP-032 | `demo/azvin/AzvinLocaleSwitcher.tsx:49-68` | Valodas karogs | `aria-label` angliski «Language» | LV `aria-label` vai locale nosaukums | lēmums Claude/Nils |
| TIP-033 | `AdminWhatsAppPdfSendButton.tsx:80-88` | Disabled PDF+WA `<span>` | `aria-hidden` paslēpj stāvokli | Kā TIP-004: `aria-label`, bez `aria-hidden` | droši |
| TIP-034 | `admin/mobile/AdminMobileChrome.tsx:65-66` | Atpakaļ (icon-only) | Tikai `aria-label`, nav `title` | Pievienot `title` desktop konsekvencei (opcijā) | droši |
| TIP-035 | `components/b2b/B2bPartnerBulkVin.tsx:620-627` | × noņemt rindu | Tikai `aria-label`, nav `title` | OK a11y; neobligāts `title` | droši |
| TIP-036 | `AdminSourceBlockHeader.tsx:126-136` | ↗ ārpus avota | `aria-label`, nav `title` | Neobligāts `title` desktop | droši |
| TIP-037 | `IrissListingCardActions.tsx:64-77` | «Detalizēti» | Responsive var pazaudēt tekstu; ir `title` | `aria-label` vienmēr | lēmums Claude/Nils |
| TIP-038 | `services/ServicesCatalog.tsx:142-144` | Login ikona CTA | `title` + `aria-label`; touch neizmanto hover | Labs; dokumentēt kā paraugu | nav parāds |
| TIP-039 | `messages/lv/partner.json:283` | `walletTopupTooltip` | Vienīgā LV atslēga ar «Tooltip» sufiksu | Pārdēvēt uz `walletTopupAria` harmonijā ar citām atslēgām (2. solis) | lēmums Claude/Nils |
| TIP-040 | `AdminManualBannersEditor.tsx:88-95` | Dzēst banneri | `aria-label` garāks par `title` | Vienot `title` ar `aria-label` vai otrādi | droši |
| TIP-041 | `scripts/b2b-partner-catalog.html:281` | iframe `title` | Unicode `—` | Aizstāt ar ASCII `-` | droši |

**Parāda skaits (`TOOLTIPS_KNOWN_DEBT_COUNT`):** 40 (TIP-038 izslēgts kā «nav parāds»; pārējie ar statusu `droši` vai `lēmums Claude/Nils`).

## Mobilais risks (kopsavilkums)

- **Augsts:** TIP-012..TIP-015 (★/✕ tikai `title`), TIP-023..TIP-025 (hover-only feature apraksti).
- **Vidējs:** TIP-011 (collapsed sānjosla), TIP-028 (wizard aizpildījums tikai `title`).
- **Zems:** pogas ar redzamu tekstu vai `sr-only` (`AdminMobileGlass`, daudzas PRO pogas).

## Nākamais solis (ārpus šī PR)

1. Prioritāte: TIP-012..TIP-015, TIP-009..TIP-011, TIP-004/007, TIP-021.
2. Produkta lēmums: TIP-001, TIP-016..TIP-020, TIP-023..TIP-026, TIP-039.
3. Vitest `it.todo` itemus pārvērst par uzvedības testiem, kad labojumi ieviesti.

Saistība: `lib/tooltips-audit.test.ts`, `docs/admin-button-inventory.md`.