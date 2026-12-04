# Modāļu, draweru un tastatūras saīsņu audits (1. solis)

Datums: 2026-12-04. Apjoms: admin PROVIN/IRISS, publiskās lapas (B2B, hero, cookie, promo). Tikai koda lasīšana un meklēšana repozitorijā - bez UI izmaiņām.

Saistība: nesaglabātu izmaiņu uzvedība (Esc, fons, apstiprinājumi) ir atsevišķi jāvērtē saskaņā ar plānoto `docs/audits/unsaved-changes.md` (šajā solī fails vēl nav repozitorijā).

## Metodika

- Meklētas shēmas: `role="dialog"`, `aria-modal`, `createPortal`, `keydown` / `Escape`, `body.style.overflow`, `useAdminScrollLock`, `useModalBackdropClose`, `⌘K` / `Ctrl+S`.
- Labie paraugi repozitorijā: `lib/admin-scroll-lock.ts` (refcount ritināšanai), `hooks/useModalBackdropClose.ts` (drošs fons), `components/promo/BlackFridayB.tsx` (Tab slazds + fokusa atgriešana), `components/admin/AdminOtherPdfMenu.tsx` (Esc + fokuss uz trigger).

## Atradumi

| ID | Smagums | Fails:rinda (orientieris) |
|----|---------|---------------------------|
| MOD-001 | A | vairāki |
| MOD-002 | A | vairāki |
| MOD-003 | A | `components/admin/IrissUnsavedChangesGuard.tsx:106-141` |
| MOD-004 | A | `components/admin/AdminSendReportDialog.tsx:226-235` |
| MOD-005 | A | `components/admin/AdminClientSendShell.tsx:207-214` |
| MOD-006 | A | `components/admin/AdminDealerSendDialog.tsx:432-434` |
| MOD-007 | V | `components/admin/AdminDealerRefundDialog.tsx:353-360` |
| MOD-008 | V | `components/admin/AdminAuditSendDialog.tsx` (kopīgs ar MOD-004) |
| MOD-009 | V | `components/admin/AdminResponsiveModal.tsx:47-50` |
| MOD-010 | V | `components/admin/AdminGlobalSearch.tsx:115-128` |
| MOD-011 | Z | `lib/admin-save-state.ts:16-18` |
| MOD-012 | A | vairāki z-index |
| MOD-013 | V | `components/admin/AdminDealerSendDialog.tsx` / `AdminSendReportDialog.tsx` |
| MOD-014 | V | publiskie modāļi + `IrissLogistikaClient.tsx:757-777` |
| MOD-015 | V | `components/admin/iriss-autoparks-v2/FileModal.tsx:51` u.c. |
| MOD-016 | V | `components/admin/AdminDealerExtraMenu.tsx:140-144` |
| MOD-017 | V | `components/CookieConsent.tsx:168-171` |
| MOD-018 | A | `components/admin/AdminSendReportDialog.tsx:451-452` u.c. |
| MOD-019 | V | `components/admin/AdminPhotoLightbox.tsx:191-197` |
| MOD-020 | Z | `components/admin/AdminOtherPdfMenu.tsx:122-142` |
| MOD-021 | V | `components/home/v6/HeroOrderCardV6.tsx:210-221` |
| MOD-022 | V | `components/promo/BlackFridayB.tsx:355-367` |

---

### MOD-001 - Nav kopīga fokusa slazda (Tab iziet no modāļa)

- **Scenārijs:** Atvērts admin vai publisks modālis; lietotājs spiež Tab.
- **Risks:** Fokuss nonāk zem fona (saites, citas pogas); ekrāna lasītājs un tastatūras lietotāji „pazūd” aiz overlays.
- **Ieteikums:** Kopīgs `useDialogFocusTrap` (vai mazs wrap ap `focus-trap` bibliotēku bez jaunas atkarības - implementācija no nulles ~50 rindas), ko lieto `AdminResponsiveModal`, send dialogi, lightbox.
- **Pierādījums:** Tab cilpa ir tikai `BlackFridayDialogB` (`components/promo/BlackFridayB.tsx:250-264`). `AdminGlobalSearch`, `AdminResponsiveModal`, `AdminClientSendShell`, autoparka `ap2-modal` u.c. to neimplementē.

### MOD-002 - Fokuss reti atgriežas uz atvērēja pogu

- **Scenārijs:** Poga „Meklēt” / „⋯” / rinda atver overlay; pēc Aizvērt vai Esc fokuss pazūd uz `body`.
- **Risks:** Tastatūras lietotājam jātabo no jauna; slikta WCAG 2.4.3 secība.
- **Ieteikums:** Saglabāt `document.activeElement` atverot; `requestAnimationFrame(() => trigger.focus({ preventScroll: true }))` aizverot (kā `BlackFridayPopupB`, `AdminOtherPdfMenu.close(true)`).
- **Pierādījums:** `AdminGlobalSearch.tsx` `close()` nesauc `focus()`; `AdminMobileSearchButton` nav ref atgriešanai.

### MOD-003 - `IrissUnsavedChangesGuard` bez Esc un bez fokusa slazda

- **Scenārijs:** Netīrs IRISS pasūtījums; klikšķis uz iekšējas saites; parādās apstiprinājums.
- **Risks:** Esc neko nedara; Tab var iziet uz fonu; fons ir `role="presentation"` bez klikšķa apstrādes (labi datiem), bet navigācija uz fona elementiem joprojām iespējama.
- **Ieteikums:** `Escape` -> `IRISS_UNSAVED_CHANGES_CANCEL`; focus trap dialogā; sākuma fokuss uz „Saglabāt”.
- **Saistība:** `docs/audits/unsaved-changes.md` (plānots).

### MOD-004 - `AdminSendReportDialog` bez Esc

- **Scenārijs:** Atvērts „Sūtīt atskaiti”; operators grib aizvērt ar Esc.
- **Risks:** Esc neaizver; sagaida peles klikšķi. Ja sagatavots PDF, fona `onClick` (`AdminSendReportDialog.tsx:232-234`) aizver bez apstiprinājuma (MOD-022).
- **Ieteikums:** `useEffect` ar `Escape` -> `onClose` (ja `!busy`); fons - `useModalBackdropClose`; nesaglabātā stāvokļa apstiprinājums atsevišķā auditā.

### MOD-005 - `AdminClientSendShell` (dīlera / audit send) bez Esc

- **Scenārijs:** Rediģēts e-pasta temats vai teksts; Esc.
- **Risks:** Nav tastatūras aizvēršanas; fons (`backdropProps`) var aizvērt un zaudēt tekstu (MOD-006 sinhroni ar dealer dialogu).
- **Ieteikums:** Kopīgs hooks `useDialogEscape(onClose, enabled)` send čaulā.

### MOD-006 - Dīlera sūtīšanas logs: fons aizver bez nesaglabātu datu brīdinājuma

- **Scenārijs:** `AdminDealerSendDialog` atvērts, mainīts teksts; klikšķis uz fona (`useModalBackdropClose`, `busy === null`).
- **Risks:** Sagatavotais ziņojums pazūd; nav confirm (atšķirībā no `IrissUnsavedChangesGuard`).
- **Ieteikums:** **lēmums Claude/Nils:** vai sūtīšanas forma ir „efemera” (var aizvērt brīvi) vai vajag dirty tracking kā pasūtījumam. Ja vajag - `beforeClose` confirm.

### MOD-007 - `AdminDealerRefundDialog` bez Esc

- **Scenārijs:** Atmaksas apstiprinājums atvērts.
- **Risks:** Tikai × un fons; Esc nestrādā (`AdminDealerRefundDialog.tsx` - nav `keydown` listener).
- **Ieteikums:** Pievienot Esc; aizverot atmaksas procesā (`busy`) - neaizvērt.

### MOD-008 - `AdminAuditSendDialog` bez Esc (kā MOD-004)

- **Scenārijs:** AUDITS sūtīšana no darba zonas.
- **Risks:** Tāds pats kā MOD-004.
- **Ieteikums:** Vienots send-dialog keyboard layer.

### MOD-009 - `AdminResponsiveModal` fons ar `onClick`, ne backdrop-safe

- **Scenārijs:** Drag no lauka uz fona un atlaid `mouseup` ārpus loga.
- **Risks:** `onClick={onClose}` uz ārējā `div` var aizvērt nejauši (teksta atlase).
- **Ieteikums:** Aizstāt ar `useModalBackdropClose` vai `onMouseDown`/`onMouseUp` pārbaudi (`lib/modal-backdrop-close.ts`).

### MOD-010 - ⌘K / Ctrl+K global search nerespektē fokusu ievades laukā

- **Scenārijs:** Operators raksta komentārā vai meklēšanas laukā citā formā; spiež ⌘K.
- **Risks:** Pārklājums atveras vai aizveras; pārtrauc rakstīšanu; konflikts ar pārlūka/OS shortcutiem dažās vidēs.
- **Ieteikums:** Kā `IrissPasutijumiListClient` `/` meklēšanai - ignorēt, ja `target` ir `INPUT`, `TEXTAREA`, `contentEditable`. **lēmums Claude/Nils:** vai ⌘K ir globāls vienmēr adminā.

### MOD-011 - ⌘S / Ctrl+S saglabā arī ievades laukā (apzināti)

- **Scenārijs:** Fokuss `textarea`; operators grib saglabāt lapu.
- **Risks:** Pārlūks parasti neko nedara; mūsu handlers `preventDefault` un saglabā - labi power lietotājiem, mulsinoši ja vairākas saglabāšanas pogas.
- **Ieteikums:** **lēmums Claude/Nils:** atstāt kā ir (`lib/admin-save-state.ts:16-18`) vai ignorēt, ja fokuss laukā bez modificētāja. Dokumentēt admin onboarding.

### MOD-012 - Nav modāļu stack koordinatora (z-index + Esc)

- **Scenārijs:** Piemēram foto lightbox `z-[160]` virs send `z-[80]`; teorētiski divi listeneri.
- **Risks:** Esc var aizvērt abus, ja abi atvērti; reti, bet iespējami kopā ar `AdminGlobalSearch` `z-[130]` un `IrissUnsavedChangesGuard` `z-[200]`.
- **Ieteikums:** Vienots `dialogStack` (push/pop) vai Esc tikai augšējam (`stack[stack.length-1]`).

### MOD-013 - Send dialogi bez `useAdminScrollLock`

- **Scenārijs:** Dīlera sūtīšana atvērta; ritināšana ar rullīti uz `#admin-main-scroll`.
- **Risks:** Fons var ritināties (`useHoldAdminOverlayCover` slēpj tikai mobilo dock, ne HTML ritināšanu).
- **Ieteikums:** `useAdminScrollLock(open)` blakus overlay cover send dialogos.

### MOD-014 - `body.style.overflow` paralelā ar `admin-scroll-lock`

- **Scenārijs:** Publisks modālis + admin panels vienā sesijā reti; Loģistika kartes fullscreen (`IrissLogistikaClient.tsx:759-774`) + cits overlays.
- **Risks:** Ja divi mehānismi `body` un `html` atšķirīgi, pēc aizvēršanas `overflow` var palikt `hidden` (ja viens atbrīvo, otrs nē).
- **Ieteikums:** Admin vidē tikai `acquireAdminScrollLock`; publiskajās lapās - vienots helper ar refcount (kā admin).

### MOD-015 - Autoparks v2 modāļi: nepilnīga a11y

- **Scenārijs:** `FileModal`, `AutoparksV2PhotoPicker` u.c.
- **Risks:** Dažiem nav `aria-modal`; `onClick={onClose}` uz `role="dialog"` saknes; Esc daļēji (`FileModal.tsx:44` ir Esc, bet bez scroll lock).
- **Ieteikums:** Align ar `AdminResponsiveModal` vai kopīgu `Ap2Modal` čaulu.

### MOD-016 - `AdminDealerExtraMenu` lieto `role="dialog"` popover izvēlnei

- **Scenārijs:** „+ Extra” dropdown desktopā.
- **Risks:** Ekrāna lasītājs uzskata par modāli; nav `aria-modal`; Esc nesāk fokusu atpakaļ uz trigger (atšķirībā no `AdminOtherPdfMenu`).
- **Ieteikums:** `role="menu"` / `listbox` popoveram; vai portāls + fokusa paraugs no `AdminOtherPdfMenu`.

### MOD-017 - Cookie consent: dialogs bez `aria-modal` un Esc

- **Scenārijs:** Pirmā vizīte publiskajā lapā.
- **Risks:** Nav modal semantics; lapu var ritināt aiz bannera; Esc neaizver (daļēji OK juridiski, bet jāapzinās).
- **Ieteikums:** **lēmums Claude/Nils:** vai cookie panelim jābloķē fokuss/pārējie kontroles līdz izvēlei. Ja jā - `aria-modal="true"` + trap; ja nē - `role="region"` ar `aria-label`.

### MOD-018 - SSR: portāla dialoga saturs atgriežas bez `document`

- **Scenārijs:** `AdminSendReportDialog`, `AdminDealerSendDialog`, `AdminDealerRefundDialog`, `AdminAuditSendDialog`, `AdminAuctionArchiveReport` - `if (typeof document === "undefined") return dialog`.
- **Risks:** SSR HTML var ietvert pilnu dialoga koku ārpus `body` portāla; iespējama hydration atšķirība vai mirušs HTML DOMā.
- **Ieteikums:** SSR atgriezt `null` (kā `AdminReportPreviewDialog.tsx:63`); portālu tikai pēc mount.

### MOD-019 - `AdminPhotoLightbox` bez sākuma fokusa un Tab slazda

- **Scenārijs:** Atvērts no foto režģa.
- **Risks:** Esc/strēles strādā (`window` listener), bet Tab var iziet; nav auto-fokusa uz „Aizvērt”.
- **Ieteikums:** Focus trap + sākumā `aria-label="Aizvērt"` poga; aizverot - atgriezt fokusu uz sīktēli.

### MOD-020 - `AdminOtherPdfMenu` labs ⋯ paraugs (atsauce)

- **Scenārijs:** „Citi PDF” izvēlne pasūtījuma joslā.
- **Risks:** Zems - Esc, ārējais klikšķis, fokuss uz trigger, bultņu navigācija.
- **Ieteikums:** Ņemt kā etalonu citām „⋯” izvēlnēm (`AdminDealerExtraMenu`, signal menus).

### MOD-021 - Hero v6 bottom sheet: fokusa atgriešana, bet nav scroll lock

- **Scenārijs:** Telefona „steidzams” sheet (`HeroOrderCardV6.tsx:210-221`).
- **Risks:** Fons var ritināties aiz sheet; Esc aizver un atgriež fokusu uz pogu (labi).
- **Ieteikums:** `body` overflow hidden kamēr `sheetOpen` (kā `Tp5MiniConfirmModal`).

### MOD-022 - Promo `BlackFridayB` - `body.overflow` + vairāki Esc ceļi

- **Scenārijs:** Promo logs ar Tab slazdu un return focus (labs paraugs).
- **Risks:** Atsevišķs mehānisms no admin scroll lock; sadursme teorētiska.
- **Ieteikums:** Dokumentēt kā „public overlay” šablonu; ne jaukt ar admin bez refcount.

---

## Kopsavilkums

- Kopā reģistrēti **22** apzināti parādi (`MOD-001` līdz `MOD-022`).
- Tūlītējie augstākie: fokusa slazds un Esc send dialogos (`MOD-001`, `MOD-004`-`MOD-008`), SSR portāli (`MOD-018`), nesaglabātu datu sūtīšanas logos (`MOD-006` + plānotais unsaved audits).
- 2. solis (izstrāde): kopīgs dialog hooks modulis, pēc tam pakāpeniska migrācija; vispirms PRO pasūtījuma darba zona un IRISS pasūtījuma guards.

## Testu saite

`lib/modals-shortcuts-audit.test.ts` satur `it.todo` katram ID un `MODALS_SHORTCUTS_KNOWN_DEBT_COUNT` - CI atgādina par atvērto parādu skaitu līdz implementācijai.