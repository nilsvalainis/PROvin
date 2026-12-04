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
| Pilns `vitest` | G1-G2 zaļš; **no G3 sarkans** |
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

Ziņai: Andris