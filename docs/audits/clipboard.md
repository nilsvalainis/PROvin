# Admin starpliktuves audits (kopēt / ielīmēt)

**Datums:** 2025-12-04  
**Tvērums:** PROVIN un IRISS admin (`components/admin/**`, saistītie `lib/` helperi). Produkta kods šajā solī netika labots.  
**Ārpus tvērums:** publiskā vietne (`OrderForm`, B2B partneru kartes, mājaslapa), `public/*.html`, userscript.

## Kopsavilkums

- Kopēšanai ir viens labi noformēts ceļš: `copyTextToClipboard` + `execCommand` fallback (`AdminClipboardButton.tsx`), bet liela daļa admin un IRISS UI to neizmanto.
- Apstiprinājums „Nokopēts” bieži ir piesaistīts `Promise` atrisināšanai (labi), tomēr vairākās vietās neveiksme ir klusa vai „Nokopēts” vispār nerādās.
- VIN ielīmēšana admin losās caur `sanitizeVinInput` / `normalizeVin` (`order-field-validation.ts`); atsevišķa `onPaste` handlera nav, O/0/I/1 brīdinājuma adminā nav.
- HTML ielīmēšana iekšējos komentāros un TipTap ir sanitizēta; PRO pasūtījuma portfolio zonā ielīmē tikai `image/*`, bet vilkšana/izvēle caur `onPickFiles` MIME nelimitē.
- Tokenu saites (klienta piedāvājumi, B2B ielūgumi) tiek kopētas apzināti; dažviet pilna saite parādās UI kā manuāls fallback.

## Inventārs (admin / IRISS)

| Vieta | Mehānisms | Saturs / mērķis |
|-------|-----------|-----------------|
| `components/admin/AdminClipboardButton.tsx` | `writeText` + `execCommand` | Universāls kopēt, trim |
| `components/admin/AdminVinClipboardAndLinks.tsx` | caur `AdminClipboardButton` | VIN |
| `components/admin/AdminListingUrlToolbar.tsx` | caur `AdminClipboardButton` | Sludinājuma URL |
| `components/admin/AdminOrderStickyActionRail.tsx` | `copyTextToClipboard` | VIN, reģ. nr. |
| `components/admin/AdminOrderMobileDock.tsx` | `copyTextToClipboard` | VIN (mob.) |
| `components/admin/OrderDetailWorkspace.tsx` | `copyTextToClipboard`, `onPaste` | Reģ. nr. mob.; portfolio attēli |
| `lib/checkthisreg.ts` | `writeText` + fallback | VIN pirms CheckThisReg |
| `components/admin/AdminDealerExtLinks.tsx` | `copyVinToClipboard` | VIN |
| `components/admin/AdminCheckThisRegTask.tsx` | `copyVinToClipboard` | VIN |
| `components/admin/AdminBusinessLinkButton.tsx` | `writeText` | Biznesa saite |
| `components/admin/AdminClientLinkButton.tsx` | `writeText` | Klienta saite |
| `components/admin/AdminClientReportLinkControl.tsx` | `writeText` | Klienta atskaites saite |
| `components/admin/AdminB2bInvitePanel.tsx` | `writeText` | B2B ielūguma URL |
| `components/admin/AdminManualOrderPaymentPanel.tsx` | `writeText` | Stripe checkout URL |
| `components/admin/AdminUnpaidOrdersPanel.tsx` | `writeText` | Maksājuma publiskā saite |
| `components/admin/AdminVinScanPanel.tsx` | `writeText` | VIN SCAN eksports |
| `components/admin/AdminQuickEvalDetail.tsx` | `writeText` | VIN |
| `components/admin/AdminAtraParbaudeFacts.tsx` | `writeText` | Faktu teksts |
| `components/admin/iriss-piedavajumi/pd-actions.ts` | `writeText` | Piedāvājuma publiskā saite |
| `components/admin/iriss-piedavajumi/PiedavajumsDetail.tsx` | `copyText` | Saite, WhatsApp/e-pasts melnraksti |
| `components/admin/iriss-saites/IrissSaitesPanel.tsx` | `writeText` | Autoparka/loģistikas koplietošanas saite |
| `components/admin/iriss-logistika/IrissLogistikaCarPopup.tsx` | `writeText` | VIN, „Kopēt visu” |
| `components/admin/iriss-logistika/IrissLogistikaCargoPlan.tsx` | `writeText` / `share` | Šofera saite |
| `components/admin/iriss-autoparks-v2/ui.tsx` | `writeText` | VIN (`VinCopy`) |
| `components/admin/IrissListingVehicleCard.tsx` | `writeText` | VIN |
| `components/admin/IrissListingSourceOpen.tsx` | `writeText` | Izsoles ID |
| `components/admin/IrissPasutijumsEditor.tsx` | `writeText` | Klienta/legacy saites |
| `components/admin/IrissOfferClientLinkBar.tsx` | `writeText` | Klienta saite |
| `components/admin/IrissOfferForm.tsx` | `writeText` | Saite paziņojumā |
| `components/admin/IrissOfferSourceSheet.tsx` | `readText` | Izsoles URL ielīmēšana |
| `components/admin/IrissScanEditor.tsx` | `writeText` | Radara admin saite |
| `components/admin/AdminVinRegistrySourceBlock.tsx` | `onPaste` | Reģistru/ timeline teksts |
| `components/admin/AdminInternalRichCommentEditor.tsx` | `onPaste` + `execCommand` | Bagāts iekšējais komentārs |
| `components/admin/AdminProvinTiptapEditor.tsx` | `transformPastedHTML` | Admin šabloni |
| `components/admin/AdminOrderDetailView.tsx` | `sanitizeVinInput` (onChange) | VIN rediģēšana |
| `components/admin/AdminDealerCheckPage.tsx` | `sanitizeVinInput` / `toUpperCase` | VIN, numurzīme |
| `components/admin/IrissListingsLoginPanel.tsx` | iframe `allow` | Clipboard releja iframe |

---

## Atradumi

### CLIP-001

- **Vieta:** `components/admin/AdminClipboardButton.tsx:66-74`
- **Scenārijs:** Operators nospiež kompakto kopēt pogau (VIN, URL u.c.).
- **Risks:** Ja `writeText` un `execCommand` neizdodas (nav HTTPS, atteikta atļauja, iOS Safari pēc async), UI nemaina stāvokli un nerāda kļūdu - izskatās kā „nekas nenotika”.
- **Ieteikums:** Pēc `copyTextToClipboard` neveiksmes rādīt īsu kļūdu (toast vai `title`) vai callback `onCopyFailed`.

### CLIP-002

- **Vieta:** `components/admin/AdminClipboardButton.tsx:39-48`
- **Scenārijs:** Citas admin komponentes varētu lietot `copyTextToClipboard`.
- **Risks:** Atgriež `boolean`, bet lielākā daļa tiešo `navigator.clipboard.writeText` izsaukumu šo helperi neizmanto - nav fallback vecākiem pārlūkiem.
- **Ieteikums:** Visā admin/Iris sākt importēt tikai `copyTextToClipboard` / `AdminClipboardButton`.

### CLIP-003

- **Vieta:** `lib/checkthisreg.ts:236-264`
- **Scenārijs:** Atver CheckThisReg / Auto Records; VIN tiek kopēts klusē.
- **Risks:** Operators nezina, vai VIN ir starpliktuvē; kļūdas tiek norītas.
- **Ieteikums:** Ne obligāti toast, bet vismaz `title` poga/tooltip „VIN nokopēts” tikai pēc veiksmīga `Promise`, vai integrēt ar `copyTextToClipboard` un mobilo paziņojumu modeli.

### CLIP-004

- **Vieta:** `components/admin/iriss-piedavajumi/pd-actions.ts:7-13`
- **Scenārijs:** „Kopēt saiti” piedāvājumu sarakstā un detaļās.
- **Risks:** Tikai `writeText`; bez `execCommand`; `copyText` atgriež `false`, bet ne visi izsaukēji to parāda lietotājam.
- **Ieteikums:** Aizstāt ar `copyTextToClipboard`; saskanot ar `usePdCopyLink` jau esošo `copyError`.

### CLIP-005

- **Vieta:** `components/admin/iriss-logistika/IrissLogistikaCarPopup.tsx:74-76`
- **Scenārijs:** Klikšķis uz VIN teksta loģistikas kartītē.
- **Risks:** Pilnīgi klusa kopēšana - nav „Nokopēts”, nav kļūdas.
- **Ieteikums:** Izmantot `VinCopy` vai `AdminClipboardButton` ar īsu stāvokli.

### CLIP-006

- **Vieta:** `components/admin/iriss-logistika/IrissLogistikaCarPopup.tsx:162-164`
- **Scenārijs:** Poga „Kopēt visu” (adrese, pickup, šofera teksts).
- **Risks:** Tāpat klusa; operators var atkārtoti nospiest, domājot, ka nav nokopēts.
- **Ieteikums:** Kopēt caur kopīgo helperi + `role="status"` ziņa 2 s.

### CLIP-007

- **Vieta:** `components/admin/AdminUnpaidOrdersPanel.tsx:148-154`
- **Scenārijs:** „Kopēt saiti” neapmaksātam Stripe pasūtījumam.
- **Risks:** `catch` tukšs - poga teksts nemainās, operators domā, ka saite ir nokopēta.
- **Ieteikums:** Īss kļūdas teksts vai pagaidu „Neizdevās”.

### CLIP-008

- **Vieta:** `components/admin/iriss-saites/IrissSaitesPanel.tsx:45-51`
- **Scenārijs:** „Kopēt” IRISS autoparka/loģistikas klienta saitei.
- **Risks:** Noraidījumā tikai `setCopied(false)` - bez paskaidrojuma (HTTPS, atļauja).
- **Ieteikums:** Rādīt `busy` blakus vai toast „Neizdevās nokopēt”.

### CLIP-009

- **Vieta:** `components/admin/iriss-piedavajumi/PdClientMessages.tsx:187-190`
- **Scenārijs:** „Kopēt tekstu” admin ziņai piedāvājumā.
- **Risks:** Ja `copyText` atgriež `false`, `copiedId` netiek mainīts un nav kļūdas - „Nokopēts” neparādās, bet arī iemesls nav skaidrs.
- **Ieteikums:** Ja `!ok`, rādīt inline kļūdu vai uz laiku mainīt pogas tekstu.

### CLIP-010

- **Vieta:** `components/admin/IrissOfferSourceSheet.tsx:58-64`
- **Scenārijs:** Poga ielīmē izsoles saiti no starpliktuvēs (`readText`).
- **Risks:** Permission denied / non-HTTPS - klusi; operators domā, ka poga nedarbojas.
- **Ieteikums:** Kļūdas ziņa „Atļauj starpliktuvi vai ielīmē ar roku”; alternatīva - fokusēt lauku un lūgt Ctrl+V.

### CLIP-011

- **Vieta:** `components/admin/AdminOrderDetailView.tsx:768`, `components/admin/AdminDealerCheckPage.tsx:634`
- **Scenārijs:** VIN ielīmēšana pasūtījuma/dīlera pārbaudes laukā.
- **Risks:** `sanitizeVinInput` noņem atstarpes un `VIN:` prefiksu, bet **nebrīdina** par aizliegtajām zīmēm O/I/Q vai iespējamo O/0 sajaukšanu; operators var nesaprast, kāpēc validācija neiziet.
- **Ieteikums:** **lēmums Claude/Nils:** vai pietiek ar esošo `isValidVin` kļūdu, vai vajag atsevišķu brīdinājumu pie ielīmēšanas (kā publiskajā formā).

### CLIP-012

- **Vieta:** `components/admin/AdminDealerCheckPage.tsx:648`
- **Scenārijs:** Numurzīmes lauks - ielīmē `ab 1234`.
- **Risks:** Tikai `toUpperCase()`, bez `normalizePlateNumber` (atstarpes/defises paliek līdz nākamajai validācijai).
- **Ieteikums:** Lietot `normalizePlateNumber` onChange vai `onPaste` ar `preventDefault`.

### CLIP-013

- **Vieta:** `components/admin/OrderDetailWorkspace.tsx:6363-6378`
- **Scenārijs:** Attēla ielīmēšana portfolio zonā.
- **Risks:** Ja starpliktuvē nav `image/*` (teksts, PDF), notikums tiek ignorēts bez ziņas.
- **Ieteikums:** Īss hint „Šeit var ielīmēt tikai attēlu” (`fileError` vai `title`).

### CLIP-014

- **Vieta:** `components/admin/OrderDetailWorkspace.tsx:4858-4888` vs `6363-6378`
- **Scenārijs:** Failu pievienošana portfolio - izvēle/vilkšana pret ielīmēšanu.
- **Risks:** `onPickFiles` nepārbauda MIME (var ielādēt PDF), bet `onPaste` pieņem tikai attēlus - nekonsekventa uzvedība un iespējams negaidīts saturs.
- **Ieteikums:** Vienota `accept` validācija visiem ceļiem (kā `input accept=`).

### CLIP-015

- **Vieta:** `components/admin/AdminOrderStickyActionRail.tsx:74-90`
- **Scenārijs:** Rail pogas „VIN” / „Reģ.nr.”.
- **Risks:** Neveiksme nerāda kļūdu; `vinCopied` paliek false - labi, bet operators nezina iemeslu.
- **Ieteikums:** Vienreizējs `title` vai maza kļūdas iezīme rail zonā.

### CLIP-016

- **Vieta:** `components/admin/AdminQuickEvalDetail.tsx:484-491`
- **Scenārijs:** „Kopēt VIN” ātrajā vērtējumā.
- **Risks:** `catch` tukšs; „Nokopēts ✓” neparādās, bet arī nav kļūdas.
- **Ieteikums:** Vai nu `copyTextToClipboard`, vai īss `Neizdevās`.

### CLIP-017

- **Vieta:** `components/admin/iriss-autoparks-v2/ui.tsx:9-18`
- **Scenārijs:** `VinCopy` autoparka sarakstos.
- **Risks:** Klusa neveiksme; vizuālais `copied` CSS nedarbojas, ja `writeText` krīt.
- **Ieteikums:** Kopīgais helperis + kļūdas stāvoklis.

### CLIP-018

- **Vieta:** `components/admin/IrissListingVehicleCard.tsx:163-169`, `components/admin/IrissListingSourceOpen.tsx:69-75`
- **Scenārijs:** Kopēt VIN / izsoles ID mobilajā sludinājumu kartē.
- **Risks:** `reject` handler `undefined` - klusa neveiksme; VIN netiek `trim()` pirms kopēšanas (reti liekas atstarpes).
- **Ieteikums:** `copyTextToClipboard(normalizeVin(vin))` un kļūdas UI.

### CLIP-019

- **Vieta:** `components/admin/IrissOfferClientLinkBar.tsx:104-109`, `components/admin/IrissOfferForm.tsx:761-767`
- **Scenārijs:** „Kopēt saiti” piedāvājuma klienta saitei.
- **Risks:** Noraidījumā tikai `setCopied(false)` - bez teksta.
- **Ieteikums:** Kā `AdminClientReportLinkControl` - parādīt kļūdu blakus URL laukam.

### CLIP-020

- **Vieta:** `components/admin/IrissPasutijumsEditor.tsx:1865-1872`
- **Scenārijs:** Pēc piedāvājuma saglabāšanas automātiska saites kopēšana.
- **Risks:** `Promise.race` ar 1500 ms timeout var atgriezt `copied: false`, kamēr `writeText` vēl notiek - operators redz „saite gatava”, bet starpliktuvē tukšs.
- **Ieteikums:** Gaidīt tikai `writeText` Promise vai pagarināt timeout; „nokopēta” tikai pēc `true`.

### CLIP-021

- **Vieta:** `components/admin/AdminAtraParbaudeFacts.tsx:418-423`
- **Scenārijs:** „Kopēt” ātrās pārbaudes faktu blokā.
- **Risks:** `setTimeout(..., 2000)` startē uzreiz pēc klikšķa, nevis pēc Promise beigām - teorētiski var notīrīt „Neizdevās kopēt” par ātru vai pārklāt ar tukšu stāvokli.
- **Ieteikums:** Timeout tikai pēc `then`/`catch` kārtas.

### CLIP-022

- **Vieta:** `components/admin/iriss-piedavajumi/PiedavajumsDetail.tsx:562-565`, `AdminB2bInvitePanel.tsx:70-77`
- **Scenārijs:** Kopē publisko saiti ar tokeniem (`linkToken`, invite path).
- **Risks:** Nepieciešams darba plūsmai, bet pilna saite parādās ekrānā fallback gadījumā - informācijas noplūde ekrānuzņēmumos / koplietošanā.
- **Ieteikums:** **lēmums Claude/Nils:** vai fallback paliek tikai monospace laukā operatoram, vai arī īss „Atlasīt visu” bez automātiskas ekspozīcijas.

### CLIP-023

- **Vieta:** `components/admin/IrissListingsLoginPanel.tsx:191`
- **Scenārijs:** Releja iframe ar `allow="clipboard-read; clipboard-write"`.
- **Risks:** Atkarīgs no pārlūka/Permissions Policy; admin ārpus iframe joprojām var dabūt atteikumu.
- **Ieteikums:** Dokumentēt, ka izsoļu pieteikšanās relejā un admin kopēšana ir atsevišķi konteksti; pārbaudīt Safari iOS.

### CLIP-024

- **Vieta:** `components/admin/AdminInternalRichCommentEditor.tsx:403-419`, `lib/admin-rich-comment-html.ts:289-298`
- **Scenārijs:** Ielīmē Word/HTML iekšējā komentārā.
- **Risks:** Zems - HTML tiek attīrīts; `execCommand("insertHTML")` ir novecojis, bet ar sanitizāciju.
- **Ieteikums:** Uzturēt testus `admin-rich-comment-html.test.ts`; nākotnē saskaņot ar TipTap `transformPastedHTML` (viena pipeline).

### CLIP-025

- **Vieta:** `components/admin/AdminProvinTiptapEditor.tsx:100-102`, `lib/admin-tiptap/paste.ts:5-24`
- **Scenārijs:** Ielīmēšana admin tekstu redaktorā.
- **Risks:** Zems - atļauto tagu baltais saraksts.
- **Ieteikums:** Turpināt lietot esošo sanitizāciju; plain režīmā HTML tiek izmests.

### CLIP-026

- **Vieta:** `components/admin/AdminVinRegistrySourceBlock.tsx:927-948`
- **Scenārijs:** Ielīmē Car.info / Finnik / Traficom / timeline tekstu.
- **Risks:** Zems - `preventDefault` un specializēti parseri; garš teksts griežas ar `ADMIN_RAW_UNPROCESSED_MAX_LEN` onChange.
- **Ieteikums:** Pārbaudīt, vai NBSP no Excel tiek normalizēti parseru iekšienē (atsevišķs uzdevums parseriem).

## Stiprās puses (bez parāda)

- `copyTextToClipboard` ar `execCommand` fallback un `trim` (`AdminClipboardButton.tsx`).
- Mobilie pasūtījumi: reģ. nr. kopēšana ar skaidru OK/kļūdu (`OrderDetailWorkspace.tsx:7123-7127`).
- Klienta/Biznesa saites dialogi: kļūda „Neizdevās nokopēt” (`AdminBusinessLinkButton.tsx`, `AdminClientLinkButton.tsx`).
- VIN SCAN eksports: „JSON nokopēts” / „Neizdevās kopēt” (`AdminVinScanPanel.tsx:607-611`).
- Piedāvājumu saraksts: `usePdCopyLink` ar `copyError` (`pd-actions.ts:21-38`).
- Legacy piedāvājuma saite: fallback rāda pilnu URL, ja clipboard nestrādā (`IrissPasutijumsEditor.tsx:1722-1724`).

## Nākamais solis (2. fāze)

1. Vienots `copyTextToClipboard` visā admin/Iris s (bez jaunām atkarībām).
2. Vienots „Nokopēts” / kļūdas UX (mobilais chrome jau gaida īsus statusus).
3. VIN/numurzīmes `onPaste` politika **lēmums Claude/Nils**.
4. Portfolio failu MIME saskaņošana visiem ievades ceļiem.
5. Vitest uzvedība (ne tikai `it.todo`) kritiskajiem helperiem.