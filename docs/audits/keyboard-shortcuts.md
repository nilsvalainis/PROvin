# Tastatūras īsceļi un globālie `keydown` klausītāji

Datums: 2026-12-04. **1. solis:** audits. **2. solis (2026-12-04):** drošie labojumi - `lib/keyboard-event-guards.ts`, IME/repeat, listener cleanup, bultu `preventDefault`, pavadzīmes komentārs.

Apjoms: PROVIN / IRISS / B2B **admin** un **publiskā** daļa (`components/**`, `lib/admin-save-state.ts`). Statiķi HTML prototipi (`public/*.html`, `scripts/*.html`) nav detalizēti, ja nav prod komponentes.

## Saistība ar modāļu auditu

Modāļu overlay, Esc stack, fokusa slazds un daļa tastatūras konfliktu jau reģistrēti [PR #1735](https://github.com/nilsvalainis/PROvin/pull/1735) (`docs/audits/modals-shortcuts.md`, MOD-001..022). Šeit **nedublējam** modāļu A11y (Tab trap, fokusa atgriešana, backdrop), bet koncentrējamies uz **globālajiem** īsceļiem, `addEventListener('keydown')`, `onKeyDown` un to sadursmēm ar ievadi, IME un pārlūka īsceļiem.

| MOD (citā auditā) | KBD saite |
|-------------------|-----------|
| MOD-010 | KBD-002 |
| MOD-011 | KBD-003 |
| MOD-012 | KBD-005 |
| MOD-016 | KBD-017 |
| MOD-020 | KBD-018 (etalons) |

## Metodika

- Meklēts: `addEventListener("keydown"`, `onKeyDown`, `metaKey` / `ctrlKey`, `preventDefault` tastatūras kontekstā.
- ~**68** `keydown` klausītāju reģistrācijas `components/**` (bez `public/` HTML).
- Pārbaudīts: ievades lauks / `contentEditable`, IME (`composition*`), Mac ⌘ vs Windows Ctrl, pārlūka ⌘F/⌘P/⌘R, `removeEventListener`, Enter formās, Esc modāļos.

## Īsceļu karte (zināmie prod)

| Īsceļš | Kur | Fokusa guards | Dokumentēts lietotājam |
|--------|-----|---------------|-------------------------|
| ⌘K / Ctrl+K | `AdminGlobalSearch.tsx:115-128` | **Nē** | Nē |
| ⌘S / Ctrl+S | `AdminSaveButton.tsx` + `lib/admin-save-state.ts` | **Nē** | Daļēji (`title` uz pogas) |
| `/` | `IrissPasutijumiListClient.tsx:375-387` | Jā (INPUT/TEXTAREA/SELECT/contentEditable) | Nē |
| Esc | ~60 overlay/popover (skat. MOD audits) | Reti | Nē |
| Bultiņas | lightbox/galerijas, `AdminGlobalSearch`, radiogrupas, izvēlnes | Dažviet | Nē |

---

## Atradumi

| ID | Smagums | Statuss 2. solī | Fails:rinda (orientieris) |
|----|---------|-----------------|---------------------------|
| KBD-001 | V | atvērts | vairāki `components/**` |
| KBD-002 | V | atvērts (lēmums) | `components/admin/AdminGlobalSearch.tsx:115-128` |
| KBD-003 | Z | atvērts (lēmums) | `components/admin/AdminSaveButton.tsx:35-44` |
| KBD-004 | V | **labots** | `lib/keyboard-event-guards.ts` |
| KBD-005 | A | atvērts | vairāki (sk. MOD-012) |
| KBD-006 | V | daļēji | `components/admin/IrissPasutijumiListClient.tsx:375-387` |
| KBD-007 | V | atvērts | `components/admin/AdminPhotoLightbox.tsx:83-115` |
| KBD-008 | V | **labots** | `components/admin/iriss-piedavajumi/PdPhotoSorter.tsx` |
| KBD-009 | V | **labots** | `components/iriss-offer-public/IrissOfferPublicGallery.tsx` |
| KBD-010 | Z | lēmums | `components/admin/AdminInternalRichCommentEditor.tsx:385-399` |
| KBD-011 | V | komentārs labots | `components/admin/IrissWaybillMobileForm.tsx:623-646` |
| KBD-012 | Z | **labots** | `components/HeaderClient.tsx:166-172` |
| KBD-013 | V | atvērts | `components/admin/AdminGlobalSearch.tsx:193-213` |
| KBD-014 | Z | apzināti | `components/admin/AdminOrderCopilotPanel.tsx:1218-1222` |
| KBD-015 | V | **labots** | `components/admin/mobile/AdminMobileChrome.tsx:666-668` |
| KBD-016 | Z | etalons | `lib/admin-save-state.ts:17-18` |
| KBD-017 | V | atvērts | `components/admin/AdminDealerExtraMenu.tsx` (sk. MOD-016) |
| KBD-018 | Z | etalons | `components/admin/AdminOtherPdfMenu.tsx:127-165` |
| KBD-019 | V | atvērts | `components/admin/OrderDetailWorkspace.tsx:1508-1517` |
| KBD-020 | Z | lēmums | nav `docs/**` īsceļu saraksta |

---

### KBD-001 - Decentralizēti globālie `keydown` klausītāji

- **Scenārijs:** Jebkura admin vai publiska lapa ar vienlaikus atvērtu izvēlni, modāli un globālo meklēšanu.
- **Risks:** Nav kopīga reģistra; grūti pārbaudīt sadursmes; jauni overlay pievieno vēl vienu `window` listener bez stack koordinatora.
- **Ieteikums:** Kopīgs `lib/keyboard-shortcuts.ts` ar reģistrāciju vai vismaz iekšējs cheatsheet failā; Esc/īsceļiem sasaistīt ar MOD-012 stack (`lib/dialog-a11y-stack.ts` PR #1735).
- **Pierādījums:** ~68 `addEventListener("keydown"` `components/**` (2026-12-04 skenējums).

### KBD-002 - ⌘K / Ctrl+K vienmēr pārslēdz globālo meklēšanu (arī ievades laukā)

- **Scenārijs:** Operators rediģē komentāru, VIN lauku vai meklēšanu citā formā; spiež ⌘K.
- **Risks:** Pārklājums atveras/aizveras, fokuss pārtrauc rakstīšanu; `capture: true` uz `window` izpildās pirms laukam specifiskiem handleriem.
- **Ieteikums:** Kopīga `shouldIgnoreGlobalShortcut(event)` (INPUT, TEXTAREA, SELECT, `contentEditable`, `isComposing`). **lēmums Claude/Nils:** vai ⌘K ir globāls vienmēr adminā (jau MOD-010).
- **Pierādījums:** `AdminGlobalSearch.tsx:115-120` - nav `target` pārbaudes; `preventDefault` uz ⌘K.

### KBD-003 - ⌘S / Ctrl+S saglabā no jebkura fokusa

- **Scenārijs:** Fokuss `textarea` vai `contentEditable`; operators spiež saglabāt.
- **Risks:** Pārlūka „Save Page” tiek aizstāts ar app saglabāšanu (`preventDefault`) - power lietotājiem labs, mulsinoši, ja lapā vairākas saglabāšanas pogas vai nav `shortcut` pogas.
- **Ieteikums:** **lēmums Claude/Nils:** atstāt kā ir (MOD-011) vai ignorēt, ja fokuss laukā bez modificētāja. Dokumentēt onboarding.
- **2. solis:** `isKeyboardShortcutRepeat` - vairs nedublē saglabāšanu, ilgi turēt ⌘S.
- **Pierādījums:** `AdminSaveButton.tsx:37-40`; `isAdminSaveShortcut` atbalsta `metaKey` un `ctrlKey` (`lib/admin-save-state.ts:17-18`). Lapotēm ar `shortcut={true}`: `OrderDetailWorkspace`, `IrissPasutijumsEditor`, `AdminMessageTemplatesPage`, `AdminBlogPostEditor`, `AdminB2bPartnerEditForm`.

### KBD-004 - Nav IME (`composition`) aizsardzības globālajiem īsceļiem

- **Scenārijs:** Āzijas tastatūra vai LV dead-key secības; composition laikā tiek nosūtīts `keydown` (piem. `/` vai burti).
- **Risks:** `/` var nejauši fokusēt IRISS meklēšanu; retāk - citi globālie handleri reaģē uz „nepabeigtu” ievadi.
- **Ieteikums:** Globālajos handleros pārbaudīt `e.isComposing` vai `compositionstart`/`compositionend` (W3C UI Events).
- **2. solis:** `lib/keyboard-event-guards.ts` (`isKeyboardEventComposing`); ⌘K, ⌘S, `/` globālajos handleros.

### KBD-005 - Vairāki aktīvi Esc / bultu listeneri bez stack prioritātes

- **Scenārijs:** Vienlaikus globālā meklēšana (`z-[130]`), foto lightbox (`z-[160]`), nesaglabātu izmaiņu dialogs (`z-[200]`) vai mobile „Vairāk” panelis.
- **Risks:** Esc aizver vairākus slāņus vai ne to, ko lietotājs sagaida; bultiņas nonāk zemāka līmeņa handlerī.
- **Ieteikums:** MOD-012 / `dialog-a11y-stack` (PR #1735); Esc tikai augšējam stekam.
- **Pierādījums:** Paralēli `window`/`document` listeneri, piem. `AdminGlobalSearch` (vienmēr montēts), `AdminPhotoLightbox`, `AdminSidebar` mobile „Vairāk”, `IrissSludinajumiListClient` drawer.

### KBD-006 - `/` meklēšanas īsceļis (labs paraugs, trūkst IME)

- **Scenārijs:** IRISS pasūtījumu saraksts bez fokusa laukā; operators spiež `/`.
- **Risks:** Zems, ja nav composition; citādi skat. KBD-004.
- **Ieteikums:** Paturēt paraugu citiem īsceļiem; pievienot `isComposing` un **lēmums Claude/Nils:** vai `/` drīkst conflict ar pārlūka „Quick find” (Firefox) - parasti tikai ārpus laukiem.
- **Pierādījums:** `IrissPasutijumiListClient.tsx:377-384` - guards uz INPUT/TEXTAREA/SELECT/contentEditable.

### KBD-007 - `AdminPhotoLightbox` globālās bultiņas un +/- bez editable guard

- **Scenārijs:** Lightbox atvērts; fokuss teorētiski var būt ārpus (ja nav trap); vai nākotnē pievienots teksta lauks overlay.
- **Risks:** `preventDefault` uz ArrowLeft/Right un `+`/`-` pārtrauc lapas ritināšanu un pārlūka zoom, kamēr lightbox atvērts (parasti OK).
- **Ieteikums:** Kad lightbox atvērts, focus trap (MOD-019); bultiņas tikai ja `!isEditableTarget(e.target)`.
- **Pierādījums:** `AdminPhotoLightbox.tsx:85-109` - `window` listener bez target pārbaudes.

### KBD-008 - `PdPhotoSorter` foto priekšskatījums: bultiņas uz `window`

- **Scenārijs:** Piedāvājuma foto šķirošana; pilnekrāna priekšskatījums.
- **Risks:** ArrowLeft/Right maina foto bez `preventDefault` - fons var ritināties; Esc ne vienmēr `preventDefault`.
- **Ieteikums:** `preventDefault` bultiņām; scroll lock (MOD-015 saistība).
- **Pierādījums:** `PdPhotoSorter.tsx:239-243`.

### KBD-009 - Publiskā piedāvājuma galerija: bultiņas bez `preventDefault`

- **Scenārijs:** Klienta galerijas lightbox.
- **Risks:** Arrow keys var ritināt lapu aiz lightbox.
- **Ieteikums:** `e.preventDefault()` uz ArrowLeft/Right, ja lightbox atvērts; fokusa slazds (MOD-014 konteksts).
- **Pierādījums:** `IrissOfferPublicGallery.tsx:172-175`.

### KBD-010 - Rich comment editor: ⌘B/I/U lokāli (labs paraugs)

- **Scenārijs:** `contentEditable` admin komentārā; formatēšana.
- **Risks:** Zems - `preventDefault` tikai modificētājiem; **neskar** ⌘S (to joprojām ņem KBD-003).
- **Ieteikums:** Dokumentēt, ka formatēšana ir lokāla; saglabāšana globāla.
- **Pierādījums:** `AdminInternalRichCommentEditor.tsx:387-398`.

### KBD-011 - Pavadzīmes «Pārrakstīt» dialogs: komentārs vs Esc uzvedība

- **Scenārijs:** `WaybillReplaceDialog` atvērts; operators spiež Esc.
- **Risks:** Komentārs saka, ka Esc „nekas nenotiek”, bet kods izsauc `onNo()` (t.i. aizver/atceļ dialogu) - neatbilstība operatoriem un QA.
- **Ieteikums:** Vai nu noņemt Esc listeneri, vai labot komentāru un apstiprināt ar Nilu.
- **Pierādījums:** `IrissWaybillMobileForm.tsx:625` vs `641-645`.

### KBD-012 - `HeaderClient` Esc listener montēts visu laiku

- **Scenārijs:** Publiskā lapa; mobilā izvēlne aizvērta; Esc citā kontekstā.
- **Risks:** Zems - tikai `setMobileMenuOpen(false)`; lieks darbs katrā Esc; netraucē, ja izvēlne jau ciet.
- **Ieteikums:** Reģistrēt listeneri tikai kad `mobileMenuOpen` (kā `HeaderLangMenu.tsx:74-88`).
- **Pierādījums:** `HeaderClient.tsx:166-172` - `[]` dependency, nav `if (!mobileMenuOpen) return` iekš handlera pirms mount.

### KBD-013 - Globālās meklēšanas Enter apstrādā bubulējošu notikumu no `input`

- **Scenārijs:** Atvērts meklēšanas dialogs; Enter meklēšanas laukā.
- **Risks:** `onKeyDown` uz `role="dialog"` sagaidā `preventDefault` + navigāciju - OK; bet Enter **neiesniedz** formu. Dubults Enter, ja nākotnē dialogs ietilpst `<form>`.
- **Ieteikums:** Paturēt `type="search"` un `enterKeyHint="go"`; izvairīties ievietot dialogu `<form onSubmit>`.
- **Pierādījums:** `AdminGlobalSearch.tsx:209-213`, `227-231`.

### KBD-014 - Copilot: Enter sūta, Shift+Enter jauna rinda

- **Scenārijs:** AI čats pasūtījuma dialogā.
- **Risks:** Zems - standarta čata paraugs; `preventDefault` tikai Enter bez Shift.
- **Ieteikums:** Atstāt; pieminēt admin FAQ, ja būs īsceļu dokuments (KBD-020).
- **Pierādījums:** `AdminOrderCopilotPanel.tsx:1218-1222`.

### KBD-015 - Mobilā meklēšana: Enter bez `preventDefault`

- **Scenārijs:** `AdminMobileChrome` meklēšanas lauks sheet iekšā.
- **Risks:** Ja lauks nonāk `<form>` iekšā, Enter var izsaukt negaidītu `submit`.
- **Ieteikums:** `e.preventDefault()` Enter gadījumā vai `type="button"` uz apstiprinājuma pogām.
- **Pierādījums:** `AdminMobileChrome.tsx:666-668`.

### KBD-016 - `isAdminSaveShortcut` atbalsta Mac un Windows (pareizi)

- **Scenārijs:** ⌘S macOS, Ctrl+S Windows/Linux.
- **Risks:** Nav - etalons citiem modificētājiem.
- **Ieteikums:** Izmantot to pašu `metaKey || ctrlKey` mērauklu jauniem globāliem īsceļiem.
- **Pierādījums:** `lib/admin-save-state.ts:17-18`; testi `AdminSaveButton.test.tsx`.

### KBD-017 - Dīlera „+ Extra” un līdzīgas izvēlnes bez pilnas tastatūras navigācijas

- **Scenārijs:** Desktop dropdown ar `role="dialog"`.
- **Risks:** Bultiņas/Esc dažādās izvēlnēs nestrādā vienādi (MOD-016).
- **Ieteikums:** MOD-016 / pārņemt `AdminOtherPdfMenu` paraugu (KBD-018).
- **Pierādījums:** Sk. MOD-016 `modals-shortcuts.md`.

### KBD-018 - `AdminOtherPdfMenu` tastatūras etalons izvēlnēm

- **Scenārijs:** „Citi PDF” izvēlne pasūtījuma joslā.
- **Risks:** Zems - Esc ar fokusu atpakaļ, bultņu navigācija `role="menu"`.
- **Ieteikums:** Izmantot kā šablonu `AdminDealerExtraMenu`, signal menus (MOD-020).
- **Pierādījums:** `AdminOtherPdfMenu.tsx:132-165`, `185-190`.

### KBD-019 - Pasūtījuma „Visi faili” modālis: atsevišķs Esc, bez stack

- **Scenārijs:** Portfolio modālis `OrderDetailWorkspace` virs citiem overlay.
- **Risks:** Esc konflikts ar zemākiem slāņiem (KBD-005).
- **Ieteikums:** Pēc MOD-012 migrācijas - `useDialogA11y` vai stack.
- **Pierādījums:** `OrderDetailWorkspace.tsx:1508-1516` - `document.addEventListener`, tikai Escape.

### KBD-020 - Nav atklājama īsceļu dokumentācijas operatoriem

- **Scenārijs:** Jauns operators adminā.
- **Risks:** ⌘K, `/`, ⌘S atklājas nejauši vai paliek nezināmi; atbalsta jautājumi.
- **Ieteikums:** **lēmums Claude/Nils:** īss `docs/admin-keyboard-shortcuts.md` vai rinda admin FAQ; UI hint tikai diskrēti (ne mainīt izskatu 1. solī).
- **Pierādījums:** Meklēšana `docs/**` pēc „⌘K”, „īsceļ” - nav operatora rokasgrāmatas.

---

## Pārlūka īsceļi (novērtējums)

- **⌘F / Ctrl+F, ⌘P, ⌘R:** globālajos handleros **nav** plaša `preventDefault` uz šiem taustiņiem (tikai specifiski ⌘K un ⌘S). Pārlūka meklēšana/drukāšana parasti paliek pieejama, izņemot brīžus, kad fokuss ir `contentEditable` ar lokālu formatējumu.
- **⌘K:** mērķtiecīgi pārņemts admin meklēšanai (KBD-002).

## Kopsavilkums

- Kopā **20** KBD ieraksti; pēc 2. solī **14** vēl atvērti (`KEYBOARD_SHORTCUTS_KNOWN_DEBT_COUNT`).
- 2. solī: `keyboard-event-guards`, IME uz ⌘K/⌘S/`/`, repeat uz saglabāšanu, `HeaderClient` Esc cleanup, bultu `preventDefault` galerijās, mobilās meklēšanas Enter, pavadzīmes komentārs.
- Bez izmaiņām (lēmums / PR #1735): ⌘K fokusā (KBD-002), ⌘S politika (KBD-003), Esc stack (KBD-005), operatora docs (KBD-020).
- Nākamais: `shouldIgnoreGlobalShortcut` fokusam, MOD-012 stack, lightbox editable guard (KBD-007).

## Testu saite

- `lib/keyboard-shortcuts-audit.test.ts` - `it.todo` atvērtajiem KBD, `describe` reģistrācija labotajiem.
- `lib/keyboard-event-guards.test.ts` - IME un repeat helperi.