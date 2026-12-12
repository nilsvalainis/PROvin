# Integrācijas tests: PR #1700-#1770 (2026-12-04)

Tikai lokāla pārbaude. Nekas nav sapludināts `main`, nav deploy, atvērto PR zaru saturs nav labots.

**Bāze:** `origin/main` @ `ba197de0de2a` (jau ietver sapludināto **#1760** car.info valsts)  
**Lokālais integrācijas zars:** `cursor/integracija-tests-2026-12-04` @ `1d957fdef` (ši merge commiti palika tikai lokāli; šajā PR ir tikai šī atskaite)  
**Secība:** `docs/audits/merge-karte-2026-12-04b.md` (PR **#1768**), papildināta ar **#1767**, **#1769**, **#1770** grupā G7  
**Metode:** no `main` secīgi `git merge --no-ff origin/<PR-zars>`; konfliktu gadījumā `git merge --abort` un turpinājums. Pēc katras grupas: `NODE_OPTIONS='--max-old-space-size=8192'` `node_modules/.bin/tsc --noEmit` un pilns `vitest run`.

## Kopsavilkums

| Rādītājs | Vērtība |
|---|---|
| Mērķa PR diapazons | #1700-#1770 (bez #1703, #1722, #1724, #1745 - jau MERGED) |
| Atvērtie mērķa PR | **66** |
| Veiksmīgi iekļauti integrācijā | **43** |
| Teksta konflikts (merge abort) | **23** |
| Jau uz `main` | **#1760** |
| `tsc` visās grupās | **zaļš** |
| Pilns `vitest` | G1-G2 zaļš; **no G3 sarkans** (pirmais mērījums). Atkārtots bisects: zaļš līdz **#1764**, sarkans no **#1767** (sadaļa G3 bisect) |
| Vitest laiki kopā (7 pilnas pārbaudes) | **~49 min** |

### Grupu pārbaudes

| Grupa | Mēģināti | Iekļauti OK | tsc | vitest | Nav izietuši testi (pēc grupas) |
|---|---:|---:|---|---|---:|
| G1 produkta | 2 | 0 | zaļš (84s) | zaļš (358s) | 0 |
| G2 docs / mazie | 39 | 30 | zaļš (75s) | zaļš (610s) | 0 |
| G3 `globals.css` virkne | 5 | 4 | zaļš (18s) | sarkans (359s) | 1 |
| G4 URL / scroll | 3 | 2 | zaļš (23s) | sarkans (332s) | 1 |
| G5 admin / UI | 12 | 4 | zaļš (41s) | sarkans (618s) | 6 |
| G6 paziņojumi | 1 | 1 | zaļš (38s) | sarkans (309s) | 3 |
| G7 jaunie (#1763-1770) | 6 | 4 | zaļš (28s) | sarkans (315s) | 4 |

---

## PR tabula

Kolonnas «tsc / vitest pēc grupas» attiecas uz grupas beigu stāvokli (ieskaitot iepriekšējos veiksmīgos merge). «Kumul. vitest» = vai kāda grupa jau bija sarkana.

| PR | Grupa | Merge | Konflikta faili (ja ir) | tsc pēc grupas | vitest pēc grupas |
|---:|---|---|---|---|---|
| 1760 | G1 | JAU_MERGED | - | zaļš | zaļš |
| 1720 | G1 | KONFLIKTS | `docs/komandu-zinojumi.md` | zaļš | zaļš |
| 1718 | G2 | OK | - | zaļš | zaļš |
| 1701 | G2 | OK | - | zaļš | zaļš |
| 1702 | G2 | OK | - | zaļš | zaļš |
| 1704 | G2 | OK | - | zaļš | zaļš |
| 1705 | G2 | OK | - | zaļš | zaļš |
| 1706 | G2 | OK | - | zaļš | zaļš |
| 1707 | G2 | OK | - | zaļš | zaļš |
| 1709 | G2 | OK | - | zaļš | zaļš |
| 1710 | G2 | OK | - | zaļš | zaļš |
| 1711 | G2 | OK | - | zaļš | zaļš |
| 1712 | G2 | OK | - | zaļš | zaļš |
| 1713 | G2 | KONFLIKTS | `components/admin/AdminCsddPaidReportButton.tsx` | zaļš | zaļš |
| 1716 | G2 | OK | - | zaļš | zaļš |
| 1717 | G2 | KONFLIKTS | `IrissStaffUsersClient.tsx`, `lib/staff-types.ts` | zaļš | zaļš |
| 1719 | G2 | OK | - | zaļš | zaļš |
| 1721 | G2 | KONFLIKTS | 6× `app/api/admin/*-photo/route.ts`, `lib/admin-manual-orders.ts` | zaļš | zaļš |
| 1725 | G2 | OK | - | zaļš | zaļš |
| 1727 | G2 | OK | - | zaļš | zaļš |
| 1728 | G2 | OK | - | zaļš | zaļš |
| 1731 | G2 | KONFLIKTS | `.env.example`, `lib/marketplace/cost-caps.ts` | zaļš | zaļš |
| 1734 | G2 | OK | - | zaļš | zaļš |
| 1737 | G2 | OK | - | zaļš | zaļš |
| 1739 | G2 | KONFLIKTS | `IrissStaffUsersClient.tsx`, `lib/staff-types.ts` | zaļš | zaļš |
| 1740 | G2 | OK | - | zaļš | zaļš |
| 1741 | G2 | OK | - | zaļš | zaļš |
| 1742 | G2 | OK | - | zaļš | zaļš |
| 1744 | G2 | OK | - | zaļš | zaļš |
| 1747 | G2 | OK | - | zaļš | zaļš |
| 1748 | G2 | OK | - | zaļš | zaļš |
| 1750 | G2 | OK | - | zaļš | zaļš |
| 1752 | G2 | KONFLIKTS | `components/admin/iriss-logistika/IrissLogistikaNewPurchase.tsx` | zaļš | zaļš |
| 1753 | G2 | KONFLIKTS | `app/api/checkout/route.ts` | zaļš | zaļš |
| 1755 | G2 | OK | - | zaļš | zaļš |
| 1757 | G2 | OK | - | zaļš | zaļš |
| 1758 | G2 | KONFLIKTS | `lib/email/mail-config.ts` | zaļš | zaļš |
| 1726 | G2 | OK | - | zaļš | zaļš |
| 1708 | G2 | KONFLIKTS | `app/api/cron/dealer-data-sweep/route.ts` | zaļš | zaļš |
| 1738 | G2 | KONFLIKTS | `components/MetaPurchaseConversion.tsx` | zaļš | zaļš |
| 1746 | G3 | OK | - | zaļš | sarkans |
| 1751 | G3 | OK | - | zaļš | sarkans |
| 1756 | G3 | KONFLIKTS | `app/admin/iriss/loading.tsx`, `app/admin/loading.tsx` | zaļš | sarkans |
| 1754 | G3 | OK | - | zaļš | sarkans |
| 1762 | G3 | OK | - | zaļš | sarkans |
| 1733 | G4 | KONFLIKTS | `app/admin/(dashboard)/dashboard/page.tsx` | zaļš | sarkans |
| 1765 | G4 | OK | - | zaļš | sarkans |
| 1723 | G4 | OK | - | zaļš | sarkans |
| 1714 | G5 | OK | - | zaļš | sarkans |
| 1730 | G5 | KONFLIKTS | `AdminOrdersTable.tsx`, `PiedavajumsDetail.tsx`, `B2bPartnerWalletLedger.tsx` | zaļš | sarkans |
| 1729 | G5 | KONFLIKTS | `components/admin/AdminGlobalSearch.tsx` | zaļš | sarkans |
| 1735 | G5 | OK | - | zaļš | sarkans |
| 1749 | G5 | KONFLIKTS | `components/admin/AdminGlobalSearch.tsx` | zaļš | sarkans |
| 1732 | G5 | KONFLIKTS | `B2bDemoOrdersClient.tsx`, `B2bPartnerArchive.tsx` | zaļš | sarkans |
| 1759 | G5 | KONFLIKTS | `BusinessLinkForm.tsx`, `VinDecoderTool.tsx`, `lib/api-client-response.ts` | zaļš | sarkans |
| 1743 | G5 | KONFLIKTS | `MenuWidgetContent.tsx`, `lib/quick-eval-cards.ts` | zaļš | sarkans |
| 1715 | G5 | KONFLIKTS | `lib/admin-save-state.ts` | zaļš | sarkans |
| 1736 | G5 | OK | - | zaļš | sarkans |
| 1766 | G5 | OK | - | zaļš | sarkans |
| 1761 | G5 | KONFLIKTS | 5× admin dialogi / `ConsultationDetailWorkspace.tsx` | zaļš | sarkans |
| 1700 | G6 | OK | - | zaļš | sarkans |
| 1763 | G7 | KONFLIKTS | `AdminOrdersTable.tsx`, `IrissLogistikaClient.tsx` | zaļš | sarkans |
| 1764 | G7 | OK | - | zaļš | sarkans |
| 1767 | G7 | OK | - | zaļš | sarkans |
| 1768 | G7 | OK | - | zaļš | sarkans |
| 1769 | G7 | KONFLIKTS | `iriss-autoparks-v2/ui.tsx`, `BusinessPartnerLinkPage.tsx` | zaļš | sarkans |
| 1770 | G7 | OK | - | zaļš | sarkans |

---

## Semantiskie konflikti (atsevišķi PR CI zaļi / konfliktē tikai kopā)

### 1. #1754 dead CSS bez #1756 CLS (G3)

- **Simptoms:** `lib/dead-css-audit.test.ts` - klase `am-topbar-sticky` joprojām kodā, bet #1754 CSS tīrīšana to mērķē.
- **Cēlonis:** #1756 (`lib/body-scroll-lock.ts`, `app/admin/*/loading.tsx`) **neienāk** integrācijā (teksta konflikts ar jau sapludināto G2 stāvokli).
- **Ieteikums:** vispirms **#1751**, tad **#1756** uz svaiga `main`, pēc tam **#1754** rebāzē; vai #1754 pielāgo inventāru, ja #1756 apzināti atlikts.

### 2. #1714 + akumulētais stāvoklis (G5)

- **Simptoms:** jauni vai nestabili `vitest` krīti: `lib/messages/template-parity.test.ts` (`email.payment_confirmation` snapshot), `lib/vin-scan/ui-copy.test.tsx`; daļai etalonu **timeout** (`first-registration-lifecycle`, `odometer-correction`, `pdf-dealer-major-i18n`).
- **Cēlonis:** #1714 (UI states P1) mainīja admin/ziņojumu virsmas kopā ar agrākajiem G2 merge (#1726 e-pasta CTA, #1757, u.c.), kamēr **#1758**, **#1759**, **#1743** nenākot iekšā (konflikti).
- **Ieteikums:** stabilizēt e-pastu/tekstu secību: **#1758** pēc **#1757** (atrisināt `mail-config`), tad **#1759**, **#1743**; #1714 rebāzēt; timeout testiem palielināt `testTimeout` tikai ja atkārtojas arī izolēti.

### 3. #1767 vienots parāda reģistrs (G7)

- **Simptoms:** `lib/debt-register.test.ts` - `DEBT_REGISTER_TOTAL` (0 šajā zarā) vs summa **320** no daļēji sapludinātiem auditu `KNOWN_DEBT` testiem.
- **Cēlonis:** meta tests paredz pilnu auditu partiju; integrācijā **23 PR ar konfliktu** un daļa auditu ar atšķirīgiem `KNOWN_DEBT` / `it.todo` skaitļiem.
- **Ieteikums:** **#1767** merge tikai pēc lielākās auditu partijas vai atjaunināt `DEBT_REGISTER_TOTAL` / dokumentu `_parada-registrs.md` vienā PR pēc visas partijas; līdz tam turēt **#1767** pēdējā.

### 4. Trūkstošie PR ar zināmu CI / loģiku (nav iekļauti integrācijā)

| PR | Semantiskais risks, ja piespiest merge |
|---|---|
| **#1761** z-index | Konflikts ar **#1735**, **#1766** modāļi; bez #1761 paliek duāli `z-[…]` un `Z_INDEX_TW`. Pielāgot **#1761** pēc **#1735** + **#1754** + **#1756**. |
| **#1763** datumi | Konflikts ar **#1765** / **#1733** `AdminOrdersTable`; risks: divi Rīgas TZ helperi. Secība: **#1710** + **#1733**, tad **#1763**, tad **#1765**. |
| **#1759** kļūdas | Konflikts `lib/api-client-response.ts` ar **#1755** (API shape). **#1755** jau integrācijā - **#1759** jārebāzē. |
| **#1756** scroll-lock | Nav kopā ar **#1751** motion - divi `globals.css` / loading risinājumi. Kārtība no kartes: **#1751** tad **#1756**. |
| **#1720** ātrais kopsavilkums | Tikai `docs/komandu-zinojumi.md` saturs - apvienot abas rindas vai atstāt #1760 / `main` versiju un #1720 pārrakstīt. |

---

## Teksta konflikti: triviālas atrisināšanas piezīmes

| PR | Faili | Īss risinājums |
|---:|---|---|
| 1720 | `docs/komandu-zinojumi.md` | Apvienot abu pušu jaunākās statusa rindas (viena rinda par ātro kopsavilkumu + esošās PROVIN rindas). |
| 1713 | `AdminCsddPaidReportButton.tsx` | Saglabāt efektu higiēnas labojumus + jaunāko CSDD pogu no otra PR. |
| 1717 / 1739 | `IrissStaffUsersClient.tsx`, `staff-types.ts` | Vienot statusu tipus - **vienā PR** (sk. dublēšanu zemāk). |
| 1721 | admin `*-photo` maršruti | Apvienot concurrency aizsardzību un jaunāko foto upload logiku. |
| 1731 | `.env.example`, `cost-caps.ts` | Apvienot env komentārus un cost-cap konstantes bez dublikātiem. |
| 1752 / 1753 | logistika / checkout | Divi konflikti - tipiski importu un validācijas kārtas sakārtošana. |
| 1758 | `mail-config.ts` | Apvienot e-pasta veidņu un trash-restore (`#1757`) mail iestatījumus. |
| 1708 | `dealer-data-sweep/route.ts` | Alerting cron un esošais sweep - saglabāt abus signalus. |
| 1738 | `MetaPurchaseConversion.tsx` | Cirkulārie importi / analytics - saglabāt vienu lazy wrapper. |
| 1756 | `app/admin/*/loading.tsx` | Motion (#1751) jau iekšā - izvēlēties vienu skeleton + scroll-lock hook. |
| 1733 | `dashboard/page.tsx` | URL state (#1733) + jau merge dashboard - vienots `useSearchParams` bloks. |
| 1729 / 1749 | `AdminGlobalSearch.tsx` | Unsaved guard un keyboard shortcuts - abu handleru apvienošana. |
| 1761 | vairāki admin modāļi | z-index tokeni visur no `lib/z-index.ts`, ne `z-[60]`. |

Pilns konfliktu saraksts: 23 PR (sk. tabulu).

---

## PR dublēšanās (overlapping darbs)

| Tēma | PR | Piezīme |
|---|---|---|
| Staff / statusi | **#1717**, **#1739** | Identiski konflikta faili - apvienot vienā secībā vai vienā PR. |
| Global search / īsceļi | **#1729**, **#1749** | Tas pats `AdminGlobalSearch.tsx`. |
| Modāļi / z-index | **#1735**, **#1761**, **#1766** | Kartē jau brīdināts; #1761 jārebāzē pēc #1735. |
| API kļūdu forma | **#1755**, **#1759** | `lib/api-client-response.ts` - #1759 atkarīgs no #1755. |
| E-pasti / CTA URL | **#1726**, **#1758** | #1726 integrācijā zaļš kopā ar G2; #1758 konfliktē atsevišķi. |
| Parāda reģistrs | **#1767** + katrs `*_KNOWN_DEBT_COUNT` audits | #1767 mērķa tests nozīmīgs tikai pilnā partijā. |
| Merge karte | **#1768** | Dublē šīs pārbaudes metadatus - merge dokumentācijai bez koda atkarībām. |
| car.info valsts | **#1760** (main), **#1720** (produkts) | #1760 jau main; #1720 tikai pēc `komandu-zinojumi` rebase. |

---

## Galīgā ieteiktā merge secība (pēc integrācijas rezultāta)

1. **CI labojumi / gaidīt CI:** #1700, #1726, #1743, #1759, #1761 (kā merge kartē); **#1763**, **#1765**, **#1766** kad CI zaļš.
2. **Produkts:** #1720 tikai pēc rebase uz `main` (`komandu-zinojumi.md`). #1760 vairs nav atsevišķi jāmerge.
3. **G2 mini-auditi** (kā kartē), bet **#1717+#1739** secīgi vienot staff; **#1708** un **#1738** pēc stabilas bāzes.
4. **`globals.css`:** #1746 → #1751 → **#1756** (obligāti) → #1754 → #1762.
5. **URL / scroll:** #1733 → #1765 → #1723 → **#1763** (datumi).
6. **Lielie UI:** #1714 → #1730 → #1729 → #1735 → #1749 → #1732 → #1759 → #1743 → #1715 → #1736 → #1766 → **#1761**.
7. **#1700** paziņojumi agrāk, ja notify testi salaboti.
8. **Pēdējie meta:** #1767 (parāda reģistrs) → #1768 (karte) → #1769 → #1770.

**Praktisks secinājums:** vienā lokālā zarā **bez konfliktu risināšanas** iekļaujas **43/66** PR ar zaļu `tsc`, bet **pilns vitest** salūst jau pēc G3 (dead CSS / trūkstošais #1756). Lai partija būtu CI-zaļa, vispirms jārisina **23 teksta konflikti** (īpaši #1756, #1758, #1733, #1761) un jāievēro karte.

---

## Ko šī atskaite neapsekoja

- PR ķermeni un GitHub `merge-tree` (to jau sedz #1768).
- `next build` (tikai `tsc` + vitest).
- Vercel preview (`feat/*` zari parasti nebūvē).

---

## G3 bisect

Atkārtots mērījums **2026-12-04** pēc pirmās atskaites. Bāze vairs nav `ba197de0de2a`: `origin/main` ir `2aa17b9b9` (jau ietver **#1760** un **#1775**). PR zari nav mainīti. Lokāli no `origin/main` secīgi `git merge --no-ff`; konflikts = `git merge --abort`. Bisect commiti nav pushoti. Vitest: Node 24.11.1, `NODE_OPTIONS='--max-old-space-size=8192'`, `--maxWorkers=2`. Nav maksas, AI, CSDD, Dropbox vai Stripe izsaukumu.

Šajā tipu stāvoklī **#1754 vairs neienāk** (iepriekš tabulā bija OK). Konflikts ar jau sapludināto **#1734** (`09ba2a3c7`, MOB-003) failā `app/admin/admin-mobile.css`. Pārējie OK/KONFLIKTS rezultāti sakrīt ar tabulu augstāk. Iekļauti **42** PR, konflikts **24** (iepriekš 43 un 23).

### Pilnais vitest

| Punkts | Kas iekšā | Rezultāts |
|---|---|---|
| G2 beigas (`3454d208a`, pēc #1726) | G2 bez konfliktiem | **zaļš**, 453 s, 1612 faili, 23022 testi |
| Pēc #1764 (`f49db2a58`) | G3-G6 veiksmīgie + #1764, bez #1767 | **zaļš**, 525 s, 1638 faili, 23151 testi |
| Pēc #1770 (`01c10e520`) | iepriekšējais + #1767 + #1768 + #1770 | **sarkans**, 493 s, 1 kritiens, 1641 faili zaļi, 23200 testi zaļi |

Vienīgais kritiens visā kokā: `lib/debt-register.test.ts` - `DEBT_REGISTER_TOTAL` ir **0**, sakritušo `KNOWN_DEBT` summa ir **296** (`expected 296 to be 0`). Ne template-parity, ne `ui-copy`, ne motion/print/contrast, ne timeout. Iepriekšējais «no G3 sarkans» uz šiem tipiem **neatkārtojas**, jo #1754 paliek ārpusē.

### 1. #1767 + #1701 (pirmais sarkanais solis secībā)

- **Minimālais komplekts:** **#1767** + **#1701**. #1767 viens uz `origin/main` ir zaļš. #1767 + #1718 joprojām zaļš. #1767 + #1701 krīt: `expected 6 to be 0` (`HARDCODE_KNOWN_DEBT_COUNT`).
- **Secībā:** tests vēl neeksistē pie #1764 (pilns vitest zaļš). Pirmais merge, kas padara vitest sarkanu, ir **#1767** (`e9d90eef4`), jau ar summu 296, jo iepriekšējie auditi (G2-G6 un #1764) jau ir kokā.
- **Klase:** novecojis `KNOWN_DEBT` skaitītājs. Nav produkta bugs. `DEBT_REGISTER_TOTAL = 0` ir pareizi tikai tukšam `main`. Mērķis 313 paliek `it.todo` (DR-TARGET) un šo kritienu neizraisa.
- **Pieci faili nav šajā 296** (tests tos liek `it.todo`, nevis sarkanā): client-storage 11 pret 12, promo 2 pret 3, notify 3 pret 4, server-actions 1 pret 2, user-input 15 pret 20.
- **Labojums PR #1767** (zaru neaiztiku): `lib/debt-register.test.ts` nelikt cieto `expect(sum).toBe(0)`. Atstāt per-faila pārbaudi un DR-TARGET kā `it.todo`. Ja konstanti tomēr grib turēt, pārrēķināt to **pēc** auditu merge (šai daļējai partijai 296, nevis 313) un merge **#1767 pēdējo**.

### 2. #1734 + #1754 (sarkans tikai ja CSS konfliktu atrisina ar roku)

Secības abortā šis **nav** vitest kritiens, jo #1754 neienāk. #1754 viens uz `origin/main` ir zaļš (dead-css tests iziet).

Pāris reproducējas tā: `main` + #1734, tad #1754. Vienīgais teksta konflikts ir `app/admin/admin-mobile.css`. Atrisinot to **uz jebkuru pusi** (patura #1734 CSS vai ņem #1754 dzēšanu), `lib/dead-css-audit.test.ts` krīt uz marķieri `am-topbar-sticky`. Palikušais trāpījums ir `docs/audits/mobile-layout.md` (MOB-003 apraksta klasi). CSS fails testā netiek skenēts. #1756 šim kritienam nav vajadzīgs.

- **Klase:** semantisks konflikts **#1734 + #1754**. Kopā sapludināt nepietiek: CSS konflikta atrisināšana uz jebkuru pusi joprojām atstāj vitest sarkanu, kamēr marķieris ir sarakstā. #1754 jārebāzē uz #1734 un jāizņem marķieris.
- **Cēlonis:** #1754 (12:56 UTC) izmet klasi kā mirušu CSS. #1734 MOB-003 (14:21 UTC) klasi **patur** bez `position: sticky` (stuck fons, ne lipīga galvene) un to nosauc audita dokumentā.
- **Labojums PR #1754** (zaru neaiztiku): izmest `am-topbar-sticky` no `REMOVED_CSS_MARKERS`. Rebāzēt uz koka ar #1734 un CSS konfliktā paturēt #1734 bloku (bez `position: sticky`). Nemainīt #1734, lai dzēstu dokumentā minēto klases vārdu.

### Ieteiktā merge secība, kas patur vitest zaļu

Nekas no šī saraksta nav sapludināts `main`. Konflikta PR paliek ārpusē, kamēr nav rebāzēti.

1. `origin/main` (`2aa17b9b9`, #1760 un #1775 jau iekšā). #1720 neienāk (`docs/komandu-zinojumi.md`).
2. G2 veiksmīgie tajā pašā kārtībā kā tabula (bez 10 konfliktiem). Pilns vitest pēc tiem ir zaļš.
3. G3: **#1746, #1751, #1762**. Izlaist **#1756** (konflikts `loading.tsx`) un **#1754**, kamēr #1754 nav salabots kā 2. punktā.
4. G4: **#1765, #1723**. Izlaist **#1733**.
5. G5: **#1714, #1735, #1736, #1766**. Izlaist konfliktus, ieskaitot **#1761**.
6. G6: **#1700**.
7. G7 pirms parāda reģistra: **#1764, #1768, #1770**. Izlaist **#1763** un **#1769**. #1768 ir tikai merge kartes md. #1770 kods pilnajā kokā nepievieno otru kritienu.
8. **#1767 pēdējais**, un tikai pēc skaitītāja labojuma šajā PR. Bez labojuma jebkurš merge pēc #1701 padara vitest sarkanu.

Šī secība (1-7, bez nesalabotā #1767 un bez #1754) ir tas, ko pilnais vitest līdz #1764 un vienīgais kritiens pēc #1767 apstiprina kā zaļu.

## Labojumu statuss

Šī sadaļa ir pēc G3 bisect. #1754 un #1767 zari pēc tam ir laboti un pushoti (bez force, bez rebase). Nekas nav sapludināts `main`. Nav deploy. `package-lock.json` nav commitots. Produkcijas izskats nav mainīts, izņemot #1754 CSS konflikta vietu, kas tagad sakrīt ar #1734 MOB-003 (bez `position: sticky`).

### #1767 `e8ce161e8`

`lib/debt-register.test.ts`: cietā `expect(sum).toBe(0)` ir noņemta. Per-faila sakritība paliek. DR-TARGET paliek `it.todo` ar komentāru, ka `DEBT_REGISTER_TOTAL` 0 ir pareizi tikai tukšam `main`.

Šajā zarā: `tsc` zaļš, eslint zaļš, vitest 567 ms (1 todo, jo citi audita faili šajā zarā vēl nav). GitHub CI `47377127401` zaļš (vitest, tsc, build).

### #1754 `848f712b2`

`git merge --no-ff origin/main` (toreiz `e57e29044`, #1720 jau `main`). Merge commitis `9ec12af97`. Pret to `main` `admin-mobile.css` konflikta nebija: `main` joprojām saturēja `position: sticky`, un #1754 dzēšana uzvarēja tīri. Konflikts ir ar #1734, ne ar `main`.

Pēc merge failā ielikts #1734 MOB-003 bloks (komentārs un `.am-topbar-sticky` bez `position: sticky`, stuck fons paliek). `am-topbar-sticky` izmests no `REMOVED_CSS_MARKERS`. `merge-tree` pret #1734 `09ba2a3c7` ir tīrs. Pret vēlāko `main` `d7af4944e` (#1777) arī tīrs.

Šajā zarā: `tsc` zaļš, eslint zaļš (`admin-mobile.css` nav eslint konfigurācijas, brīdinājums nav kļūda), dead-css vitest 1,19 s, katrs tests zem 15 ms. GitHub CI `47377131363` zaļš (vitest, tsc, build). Vercel preview šiem zariem izlaiž ignored build step. Production nav aiztikts.

### Zaļā secība ar abiem labotajiem PR

Viena lokāla pārbaude, nav pushota. Bāze `origin/main` `d7af4944e` (#1760, #1720, #1775, #1777 jau iekšā). `git merge --no-ff`, konflikts = abort. Gals `795b4c65c`.

#1754 pēc #1734 ienāca tīri (`0f4db1298`). #1767 beigās ienāca tīri. Pilns vitest: **zaļš**, 407 s, 1638 faili, 23256 testi, 396 todo, 0 kritienu. Atsevišķi testi zem 5 s. Četri faili kopā ilgst vairāk, jo tajos ir daudz testu (mileage etaloni, listing match, IRISS PDF, client-report residue). Mainītie testi ir milisekundēs.

Jauni aborti tajā mērījumā, jo `main` jau saturēja #1720 un šie zari vēl nebija sapludināti ar to:

- **#1726** konfliktēja `lib/email/send-transactional.ts` un `lib/messages/registry-data.ts`.
- **#1770** konfliktēja `app/admin/(dashboard)/atras-vertesanas/[id]/page.tsx`.

Abi pēc tam sapludināti ar `main` (nākamā sadaļa).

Atjauninātā secība, kas šajā pārbaudē patur vitest zaļu (41 PR, nekas uz `main`):

1. `origin/main` (`d7af4944e`).
2. G2 veiksmīgie kā tabulā, izņemot **#1726** (jaunais konflikts) un iepriekšējos 10 konfliktus.
3. G3: **#1746, #1751, #1754, #1762**. #1756 joprojām ārā.
4. G4: **#1765, #1723**. #1733 ārā.
5. G5: **#1714, #1735, #1736, #1766**. Pārējie G5 konflikti, ieskaitot #1761, ārā.
6. G6: **#1700**.
7. G7: **#1764, #1768, #1767**. #1770 šoreiz ārā. #1763 un #1769 joprojām ārā.

## #1726 un #1770 pret `main`

Bāze `origin/main` `32fe88d46` (#1778 jau iekšā). `git merge --no-ff`, bez rebase un bez force. Nekas nav uz `main`. Nav deploy. `package-lock.json` nav commitots. Izskats nav mainīts.

### #1726 `6cc1b93fa`

Konflikts ar #1720 divos failos. Atrisinājums patur abas puses:

- `lib/email/send-transactional.ts`: paliek kopsavilkuma piedāvājums (AUDITS, dīleris, tukšs) caur `listingPeekOfferCta`. AUDITS saite ir kanoniskā `publicAuditsPlanCtaUrl("lv")` (LNK-014). Dīlera URL un tukšais piedāvājums paliek kā `main`.
- `lib/messages/registry-data.ts`: paliek `piedavajums_cta` un `audits_cta_saite` no `main`. Paraugs ir `https://www.provin.lv/lv?plan=audits`.

Šajā zarā: `tsc` zaļš, eslint 0 kļūdas (vecs brīdinājums par neizmantotu importu `send-transactional.ts`), vitest 9 faili, 231 testi, 3,88 s. GitHub CI `47380779990` zaļš (vitest, tsc, build).

### #1770 `62c6f629a`

Konflikts `app/admin/(dashboard)/atras-vertesanas/[id]/page.tsx` ir importu blokā. Paliek `main` kopsavilkuma logs un #1770 `generateMetadata` ar `requireAdminPage` pirms nosaukuma. Lapas izskats ir `main` variants.

Šajā zarā: `tsc` zaļš, eslint zaļš, vitest 6 faili, 58 testi, 3,30 s. GitHub CI `47380787934` zaļš.

### merge-tree pret `32fe88d46`

Pārbaudīti **65** atvērtie secības PR (#1700-#1770, kas vēl nav `main`). **64** tīri, ieskaitot tikko salabotos #1726 un #1770.

Vienīgais konflikts ar `main`:

| PR | Fails | Kāpēc nav mergeots |
|---|---|---|
| **#1758** | `lib/email/send-transactional.ts` | Nav docs, tests vai tikai imports. `main` liek `listingPeekOfferCta`. #1758 liek `getEmailLinkOrigin()` un `/?plan=audits#home-hero`. |

Vienkāršu docs, testu vai importu konfliktu ar `main` nav, tāpēc citu zaru merge nav veikts.

`OrderDetailWorkspace.tsx` pret šo `main` nav konflikta nevienā no 65 PR. Tas fails nav risināts.

Ziņai: Andris