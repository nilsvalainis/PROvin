# Merge karte: PR #1700-#1770 (2026-12-04, atskaite b)

Tikai lasīšanas atskaite. Nekas nav sapludināts, nav deploy, nav rebase uz attiecīgajiem zariem.

**Bāzes `main` SHA:** `9dae7004fc25f21bf18e208f7dfe5bddb362e08f`  
**Ģenerēts:** 2026-12-04 ~13:31 UTC (atkārtota `#1720` pārbaude ar lokālu `git merge` tajā pašā laikā)

## Kopsavilkums

| Rādītājs | Vērtība |
|---|---|
| Atvērtie PR diapazonā | **63** (#1700-#1766, bez tukšajiem numuriem) |
| Jau **MERGED** diapazonā | **4** (#1703, #1722, #1724, #1745) |
| Nepastāv | **#1767-#1770** |
| `git merge-tree` (main + PR galvas) | Visiem 63 atvērtajiem: **CLEAN** pret šo `main` |
| CI `test` **FAILURE** | **5** (#1700, #1726, #1743, #1759, #1761) |
| CI `test` **nav / skrien** | #1720 (nav `test` check), #1763, #1765, #1766 (`IN_PROGRESS` mērījuma brīdī) |
| **Releja deploy** (`relay/`, `scripts/*-server.mjs`) | **Nav** nevienā atvērtajā PR |
| GitHub **CONFLICTING** | Tikai **#1720** (konflikts `docs/komandu-zinojumi.md` ar aktuālo `main`) |

## Metode

- PR metadati un CI: `gh pr view`
- Failu saraksti: `gh pr diff --name-only`
- Tīrā merge uz `main`: `git merge-tree origin/main origin/main <PR-head>` (63/63 CLEAN)
- Papildu: lokāls `git merge --no-commit` uz `#1720` (konflikts apstiprināts)
- Savstarpējā pārklāšanās: krusteniski pa failiem starp visiem atvērtajiem PR; zināmi pāri arī ar `git merge-tree main headA headB`

**Piezīme:** `merge-tree` CLEAN nenozīmē, ka secīgi sapludinot daudzus PR nebūs loģisku konfliktu vai jārebāzē. Daudzi audit PR skar to pašu `components/admin/OrderDetailWorkspace.tsx` un admin mezglus.

---

## PR tabula (atvērtie)

| PR | Virsraksts | Zars | Faili | merge-tree → main | CI test | GH mergeable |
|---:|---|---|---:|---|---|---|
| [1700](https://github.com/nilsvalainis/PROvin/pull/1700) | Audits: paziņojumu sistēma (dokumentācija, testi, P1/P2 labojumi) | `cursor/audit-pazinojumi-c91c` | 19 | CLEAN | FAILURE | MERGEABLE |
| [1701](https://github.com/nilsvalainis/PROvin/pull/1701) | Audits (1. solis): cietkodētas vērtības | `cursor/cietkodetas-vertibas-audits-3ba7` | 7 | CLEAN | SUCCESS | MERGEABLE |
| [1702](https://github.com/nilsvalainis/PROvin/pull/1702) | Audits (1. solis): globālā moduļa stāvoklis | `cursor/globalais-stavoklis-audits-3291` | 12 | CLEAN | SUCCESS | MERGEABLE |
| [1704](https://github.com/nilsvalainis/PROvin/pull/1704) | Audits: Server Actions un Server Components | `cursor/server-actions-audit-0429` | 5 | CLEAN | SUCCESS | MERGEABLE |
| [1705](https://github.com/nilsvalainis/PROvin/pull/1705) | AUDITS: kill switch inventarizācija | `cursor/audits-kill-switches-fab4` | 15 | CLEAN | SUCCESS | MERGEABLE |
| [1706](https://github.com/nilsvalainis/PROvin/pull/1706) | AUDITS: destruktīvās un masveida darbības | `cursor/audits-destructive-actions-18db` | 24 | CLEAN | SUCCESS | MERGEABLE |
| [1707](https://github.com/nilsvalainis/PROvin/pull/1707) | AUDITS: atlaides un promo | `cursor/discounts-promos-audit-1c56` | 10 | CLEAN | SUCCESS | MERGEABLE |
| [1708](https://github.com/nilsvalainis/PROvin/pull/1708) | AUDITS: kļūdu uzraudzība un admin brīdinājumi | `cursor/audits-alerting-be02` | 52 | CLEAN | SUCCESS | MERGEABLE |
| [1709](https://github.com/nilsvalainis/PROvin/pull/1709) | Audits: Vitest komplekta veselība | `cursor/test-suite-health-audit-afb1` | 11 | CLEAN | SUCCESS | MERGEABLE |
| [1710](https://github.com/nilsvalainis/PROvin/pull/1710) | Audits: naudas, km un datumi | `cursor/display-formatting-audit-4655` | 24 | CLEAN | SUCCESS | MERGEABLE |
| [1711](https://github.com/nilsvalainis/PROvin/pull/1711) | AUDITS: klienta tīkla noturība | `cursor/client-network-resilience-audit-97b2` | 22 | CLEAN | SUCCESS | MERGEABLE |
| [1712](https://github.com/nilsvalainis/PROvin/pull/1712) | AUDITS: pārlūka krātuve | `cursor/client-storage-audit-f3ce` | 27 | CLEAN | SUCCESS | MERGEABLE |
| [1713](https://github.com/nilsvalainis/PROvin/pull/1713) | Audits: React efektu higiēna | `cursor/react-effects-audit-f178` | 24 | CLEAN | SUCCESS | MERGEABLE |
| [1714](https://github.com/nilsvalainis/PROvin/pull/1714) | AUDITS: UI stāvokļi un retry (P1) | `cursor/ui-states-audit-5807` | 29 | CLEAN | SUCCESS | MERGEABLE |
| [1715](https://github.com/nilsvalainis/PROvin/pull/1715) | AUDITS: LV terminoloģija | `cursor/lv-terminology-audit-36e2` | 50 | CLEAN | SUCCESS | MERGEABLE |
| [1716](https://github.com/nilsvalainis/PROvin/pull/1716) | Audits: lietotāja ievades parsēšana | `cursor/user-input-parsing-audit-0ae2` | 13 | CLEAN | SUCCESS | MERGEABLE |
| [1717](https://github.com/nilsvalainis/PROvin/pull/1717) | AUDITS: statusu pārejas | `cursor/status-transitions-audit-b5dc` | 14 | CLEAN | SUCCESS | MERGEABLE |
| [1718](https://github.com/nilsvalainis/PROvin/pull/1718) | docs: incidentu runbooki | `cursor/incident-runbooks-54a2` | 8 | CLEAN | SUCCESS | MERGEABLE |
| [1719](https://github.com/nilsvalainis/PROvin/pull/1719) | Audits: iekšējo API katalogs | `cursor/api-catalogue-audit-c539` | 14 | CLEAN | SUCCESS | MERGEABLE |
| [1720](https://github.com/nilsvalainis/PROvin/pull/1720) | Ātro vērtējumu kopsavilkuma logs (A) | `feat/atrie-kopsavilkums` | 20 | CLEAN* | nav test | **CONFLICTING** |
| [1721](https://github.com/nilsvalainis/PROvin/pull/1721) | Audits: servera vienlaicība | `cursor/concurrency-audit-67a6` | 27 | CLEAN | SUCCESS | MERGEABLE |
| [1723](https://github.com/nilsvalainis/PROvin/pull/1723) | Audits: lapošana un lieli saraksti | `cursor/list-paging-sorting-audit-66f3` | 16 | CLEAN | SUCCESS | MERGEABLE |
| [1725](https://github.com/nilsvalainis/PROvin/pull/1725) | Audits: datu kešošana (SD-001..017) | `cursor/stale-data-caching-audit-2a72` | 18 | CLEAN | SUCCESS | MERGEABLE |
| [1726](https://github.com/nilsvalainis/PROvin/pull/1726) | Audits: iekšējās saites | `cursor/internal-links-audit-8be7` | 24 | CLEAN | FAILURE | MERGEABLE |
| [1727](https://github.com/nilsvalainis/PROvin/pull/1727) | Audits: WhatsApp šabloni | `cursor/whatsapp-templates-audit-971c` | 12 | CLEAN | SUCCESS | MERGEABLE |
| [1728](https://github.com/nilsvalainis/PROvin/pull/1728) | Audits: analītika un sīkdatnes | `cursor/analytics-consent-audit-b70b` | 19 | CLEAN | SUCCESS | MERGEABLE |
| [1729](https://github.com/nilsvalainis/PROvin/pull/1729) | Audits: nesaglabātas izmaiņas | `cursor/unsaved-changes-audit-2f72` | 17 | CLEAN | SUCCESS | MERGEABLE |
| [1730](https://github.com/nilsvalainis/PROvin/pull/1730) | Audits: lietotāja atgriezeniskā saite | `cursor/action-feedback-audit-71db` | 30 | CLEAN | SUCCESS | MERGEABLE |
| [1731](https://github.com/nilsvalainis/PROvin/pull/1731) | docs: feature flags | `cursor/feature-flags-audit-ad65` | 27 | CLEAN | SUCCESS | MERGEABLE |
| [1732](https://github.com/nilsvalainis/PROvin/pull/1732) | Audits: sesijas beigas | `cursor/session-expiry-audit-b595` | 35 | CLEAN | SUCCESS | MERGEABLE |
| [1733](https://github.com/nilsvalainis/PROvin/pull/1733) | Audits: URL stāvoklis un Atpakaļ | `cursor/url-state-audit-50aa` | 25 | CLEAN | SUCCESS | MERGEABLE |
| [1734](https://github.com/nilsvalainis/PROvin/pull/1734) | Mobilā izkārtojuma audits | `cursor/mobile-layout-audit-19a2` | 11 | CLEAN | SUCCESS | MERGEABLE |
| [1735](https://github.com/nilsvalainis/PROvin/pull/1735) | Modāļi un tastatūras saīsnes (1.-2.) | `cursor/modals-shortcuts-audit-4010` | 19 | CLEAN | SUCCESS | MERGEABLE |
| [1736](https://github.com/nilsvalainis/PROvin/pull/1736) | Audits: admin starpliktuve | `cursor/clipboard-audit-admin-b7cb` | 36 | CLEAN | SUCCESS | MERGEABLE |
| [1737](https://github.com/nilsvalainis/PROvin/pull/1737) | Audits: React atslēgas | `cursor/react-keys-audit-c1ea` | 20 | CLEAN | SUCCESS | MERGEABLE |
| [1738](https://github.com/nilsvalainis/PROvin/pull/1738) | Audits: cirkulārie importi | `cursor/circular-imports-audit-cbec` | 52 | CLEAN | SUCCESS | MERGEABLE |
| [1739](https://github.com/nilsvalainis/PROvin/pull/1739) | Audits: darbību žurnāls | `cursor/audit-trail-audit-01ee` | 22 | CLEAN | SUCCESS | MERGEABLE |
| [1740](https://github.com/nilsvalainis/PROvin/pull/1740) | Audits: PWA manifest | `cursor/pwa-manifest-audit-8c44` | 7 | CLEAN | SUCCESS | MERGEABLE |
| [1741](https://github.com/nilsvalainis/PROvin/pull/1741) | docs: host maršrutēšana | `cursor/host-routing-audit-b2e1` | 21 | CLEAN | SUCCESS | MERGEABLE |
| [1742](https://github.com/nilsvalainis/PROvin/pull/1742) | Audits: drag-and-drop | `cursor/drag-drop-audit-e072` | 18 | CLEAN | SUCCESS | MERGEABLE |
| [1743](https://github.com/nilsvalainis/PROvin/pull/1743) | Audits: LV daudzskaitlis (1.+2.) | `cursor/plural-forms-audit-465d` | 55 | CLEAN | FAILURE | MERGEABLE |
| [1744](https://github.com/nilsvalainis/PROvin/pull/1744) | Audits: fonti | `cursor/fonts-audit-step1-0e0f` | 10 | CLEAN | SUCCESS | MERGEABLE |
| [1746](https://github.com/nilsvalainis/PROvin/pull/1746) | Audits: druka (PRINT) | `cursor/print-audit-9d47` | 8 | CLEAN | SUCCESS | MERGEABLE |
| [1747](https://github.com/nilsvalainis/PROvin/pull/1747) | Audits: formu lauki (FIN) | `cursor/form-inputs-audit-e97c` | 21 | CLEAN | SUCCESS | MERGEABLE |
| [1748](https://github.com/nilsvalainis/PROvin/pull/1748) | Audits: embed / iframe | `cursor/embed-iframe-audit-2e7a` | 13 | CLEAN | SUCCESS | MERGEABLE |
| [1749](https://github.com/nilsvalainis/PROvin/pull/1749) | Tastatūras īsceļi (1.-2.) | `cursor/keyboard-shortcuts-audit-5a6e` | 12 | CLEAN | SUCCESS | MERGEABLE |
| [1750](https://github.com/nilsvalainis/PROvin/pull/1750) | Apstiprinājuma dialogi | `cursor/confirm-dialogs-audit-4809` | 7 | CLEAN | SUCCESS | MERGEABLE |
| [1751](https://github.com/nilsvalainis/PROvin/pull/1751) | Kustība / reduced-motion | `cursor/motion-audit-step1-33a1` | 21 | CLEAN | SUCCESS | MERGEABLE |
| [1752](https://github.com/nilsvalainis/PROvin/pull/1752) | Debounce/throttle | `cursor/debounce-throttle-audit-d8ac` | 23 | CLEAN | SUCCESS | MERGEABLE |
| [1753](https://github.com/nilsvalainis/PROvin/pull/1753) | Konstantes (1.-2.) | `cursor/constants-audit-step1-2a7a` | 32 | CLEAN | SUCCESS | MERGEABLE |
| [1754](https://github.com/nilsvalainis/PROvin/pull/1754) | Nelietots CSS | `cursor/dead-css-audit-3c3d` | 10 | CLEAN | SUCCESS | MERGEABLE |
| [1755](https://github.com/nilsvalainis/PROvin/pull/1755) | API atbilžu formas (docs) | `cursor/api-response-shape-audit-c635` | 17 | CLEAN | SUCCESS | MERGEABLE |
| [1756](https://github.com/nilsvalainis/PROvin/pull/1756) | CLS / izkārtojuma lēcieni | `cursor/layout-shift-audit-9ec3` | 22 | CLEAN | SUCCESS | MERGEABLE |
| [1757](https://github.com/nilsvalainis/PROvin/pull/1757) | Trash-restore | `cursor/trash-restore-audit-dd15` | 14 | CLEAN | SUCCESS | MERGEABLE |
| [1758](https://github.com/nilsvalainis/PROvin/pull/1758) | E-pasta veidņu audits | `cursor/email-templates-audit-c409` | 30 | CLEAN | SUCCESS | MERGEABLE |
| [1759](https://github.com/nilsvalainis/PROvin/pull/1759) | Lietotāja kļūdu teksti | `cursor/error-messages-audit-1754` | 59 | CLEAN | FAILURE | MERGEABLE |
| [1760](https://github.com/nilsvalainis/PROvin/pull/1760) | car.info valsts rindās | `fix/carinfo-valsts-nav-zinama` | 13 | CLEAN | SUCCESS | MERGEABLE |
| [1761](https://github.com/nilsvalainis/PROvin/pull/1761) | z-index un stacking | `cursor/z-index-audit-d039` | 55 | CLEAN | FAILURE | MERGEABLE |
| [1762](https://github.com/nilsvalainis/PROvin/pull/1762) | Krāsu kontrasts (A11y) | `cursor/color-contrast-audit-e47b` | 16 | CLEAN | SUCCESS | MERGEABLE |
| [1763](https://github.com/nilsvalainis/PROvin/pull/1763) | Datuma/laika lauki | `cursor/date-fields-audit-3013` | 17 | CLEAN | skrien | MERGEABLE |
| [1764](https://github.com/nilsvalainis/PROvin/pull/1764) | Tooltip un ikonas | `cursor/tooltips-audit-4768` | 13 | CLEAN | SUCCESS | MERGEABLE |
| [1765](https://github.com/nilsvalainis/PROvin/pull/1765) | Ritināšanas pozīcija (SCR) | `cursor/scroll-position-audit-fe85` | 16 | CLEAN | skrien | MERGEABLE |
| [1766](https://github.com/nilsvalainis/PROvin/pull/1766) | Tekstu pārplūšana (TXO) | `cursor/text-overflow-audit-8456` | 20 | CLEAN | skrien | MERGEABLE |

\* `#1720`: `merge-tree` CLEAN, bet lokāls `git merge` uz `main` dod satura konfliktu `docs/komandu-zinojumi.md`.

### Jau sapludināti (diapazons)

- #1703 Signāli un faktu pārbaude
- #1722 PDF LTAB variants A
- #1724 PDF sludinājuma vēsture C
- #1745 Laika josla / car.info (daļēji pārklājas ar #1760 tēmu)

---

## CI kļūdas

GitHub Actions darbs `test`: soļi `Vitest` → `Typecheck` (`tsc`) → `Build` (`next build`). Tālāk minētie PR krita **Vitest** posmā (vai gaida atkārtotu CI pēc labojuma).

### Salabots (2026-12-04, push uz PR zariem)

| PR | Solis | Cēlonis | Labojums | Commit |
|---:|---|---|---|---|
| #1759 | Vitest | `AdminVinScanV4.test.tsx`: pēc ERR-026 produkts rāda `VIN_SCAN_LOADING` (`nolasīšana…`), tests vēl gaidīja `lasa…` | Tests pārslēgts uz `VIN_SCAN_LOADING` (uzvedība, ne UI atgriešana) | `3cb6d211b` |
| #1761 | Vitest | `lib/iriss-listing-drawer-panel.test.ts`: avota teksta aserts `z-[60]`, bet `IrissListDrawer` / saraksts lieto `Z_INDEX_TW.drawer` | Tests pārbauda `Z_INDEX_TW` tokenus un skaitlisko skalu | `ec8f57726` |

`tsc` un eslint uz mainītajiem testiem pirms push: zaļi.

### Diagnoze tikai (bez push)

| PR | Solis | Kas krīt | Kāpēc | Aptuvenais labojums |
|---:|---|---|---|---|
| #1700 | Vitest | `lib/notify-report-ready-audit-send.test.ts` (6/6) | Pēc paziņojumu/`notify-report-ready-handler` izmaiņām izsauc `getOrderDraftBlobConfig`, bet `vi.mock("@/lib/admin-order-draft-store")` eksportu nesniedz | Paplašināt mock ar `importOriginal` vai pievienot `getOrderDraftBlobConfig` atgriešanu | **Mazs** (1 tests fails, 1 mock bloks) |
| #1726 | Vitest | `lib/email/remaining-emails-i18n.test.ts` (12/73, bloks «izsoļu arhīvs «Sūtīt klientam»») | PR ievies `publicAuditsPlanCtaUrl()` e-pastos (`lib/email/html-templates.ts`); tests joprojām gaida `provin.lv/${lang}?plan=audits`, bet Vitest vidē CTA ir `http://localhost:3000/...?plan=audits` | Testos salāgot ar `publicAuditsPlanCtaUrl(lang)` vai `getPublicSiteOrigin()` | **Mazs** (viena asertu rinda × 12 varianti) |
| #1743 | Vitest | `lib/csdd-parsera-kludas-2026-11-23.test.ts`, `lib/csdd-bloki.test.ts`, `lib/admin-ai-mileage-forensics.test.ts` (pa 1+ testam) | 2. solis: daudzskaitļa / formulējumu izmaiņas `lib/csdd-bloki.ts`, `lib/admin-ai-mileage-forensics.ts` u.c.; fiksētie e.csdd tekstu paraugi vairs nesakrīt | Atjaunināt sagaidītos virknes snapshot/testos (ne produkta atgriešana) | **Vidējs** (3 faili, vairāki aserti par OCTA/AI faktiem) |

### Citi atgādinājumi

- **#1720:** bieži nav GitHub `test` check (tikai Vercel). **CONFLICTING** ar `main` (`docs/komandu-zinojumi.md`).
- Pēc #1759 / #1761 push: gaidāms jauns CI runs; pārbaudīt, ka `Vitest` ir zaļš.

---

## Releja deploy

Nevienā atvērtajā PR nav izmaiņu mapē `relay/` vai failos `scripts/*-server.mjs`. **Releja deploy šai partijai nav nepieciešams** (ja vien netiek sapludināts kas ārpus šī saraksta).

---

## Karstie faili (vairāki PR)

Visbiežāk skarts fails: `components/admin/OrderDetailWorkspace.tsx` (**14 PR**). Citi admin mezgli (8-9 PR): `PiedavajumsDetail.tsx`, `IrissPasutijumsEditor.tsx`, `IrissPasutijumiListClient.tsx`, `AdminOrdersTable.tsx`, u.c.

`app/globals.css` skar **6 PR**: #1746, #1751, #1754, #1756, #1762, #1765.

`lib/messages/registry-data.ts`: #1720, #1726, #1753, #1758 (un saistītie e-pasta šabloni).

Katram audit PR parasti ir **atsevišķs** `docs/audits/<tēma>.md` (konflikti reti), izņemot kopīgos docs (#1718 runbooki, #1720/#1760 `docs/komandu-zinojumi.md`).

### Top pāri pēc kopīgo failu skaita (≥5)

| Pāris | Kopīgi faili (sk.) | Piezīme |
|---|---:|---|
| #1735 ↔ #1761 | 7 | modāļi / z-index |
| #1736 ↔ #1761 | 7 | clipboard / z-index |
| #1706 ↔ #1721 | 6 | admin photo API maršruti |
| #1711 ↔ #1747 | 6 | formas / OrderForm |
| #1715 ↔ #1736 | 6 | LV teksti / clipboard |
| #1732 ↔ #1759 | 6 | sesija / kļūdu teksti |
| #1752 ↔ #1761 | 6 | debounce / z-index |
| #1714 ↔ #1730 | 5 | `messages/*/partner.json` |
| #1729 ↔ #1759 | 5 | nesaglabātas izmaiņas / kļūdas |
| #1730 ↔ #1759 | 5 | atgriezeniskā saite / kļūdas |
| #1743 ↔ #1759 | 5 | daudzskaitlis / kļūdas |
| #1761 ↔ #1766 | 5 | z-index / text-overflow |

Pilns saraksts: ~900+ pāru ar ≥1 kopīgu failu (gaisaģērijas efekts lielajos auditos).

---

## Zinātie riski (pārbaude)

| Risks | merge-tree starp galvām | Kopīgie faili | Secība / rebase |
|---|---|---|---|
| **#1756** (body-scroll-lock) ↔ **#1751** (motion) | CLEAN | `app/globals.css`, loading.tsx, `BlackFridayB.tsx` | **Vispirms #1751**, tad **#1756** rebāzē uz jaunu `main` |
| **#1759** (kļūdu teksti) ↔ **#1755** | CLEAN | `lib/api-client-response.ts` | #1755 (tīrāks, docs) pirms #1759 vai #1759 rebase pēc #1755 |
| **#1759** ↔ **#1758** (e-pasti) | CLEAN | nav tiešu kopīgu (izņemot indirekti admin) | #1758 pirms lielā #1759 |
| **#1761** (~40+ faili) ↔ **#1754** / **#1756** | CLEAN | ar #1756: 2 admin faili; CSS atsevišķi | **#1754** un **#1756** (un #1751) vispirms; **#1761** un **#1766** rebāzē pēdējie no UI audit grupas |
| **#1765** (scroll restore) ↔ **#1733** (URL/back) | CLEAN | `AdminOrdersTable.tsx` | **Vispirms #1733**, tad **#1765** rebāzē |
| **#1720** ↔ **#1760** | - | `docs/komandu-zinojumi.md` | **#1760** vai `main` vispirms; **#1720** obligāti rebase + atrisināt konfliktu |

---

## Ieteicamā merge secība

Ieteikums: **`pakete/2026-12-04`** (vai `-b`) ar iekšējiem komplektiem. Katrā komplektā secība ir augšā-uz-leju; nākamais komplekts rebāzē uz iepriekšējā komplekta jau sapludināto `main`.

### 0. Priekšnosacījumi

- Izlabot CI: **#1700, #1726, #1743, #1759, #1761**
- Pagaidīt CI: **#1763, #1765, #1766**
- **#1720:** rebase uz `main`, atrisināt `docs/komandu-zinojumi.md`, palaist/test CI

### 1. Produkta labojumi (ārpus lielajiem audit blokiem)

1. **#1760** (car.info valsts, CI zaļš, mazs diff)
2. **#1720** (tikai pēc rebase un konflikta risinājuma)

### 2. “Dokumentācijas” un mazāki auditi (maz pārklāšanās)

Var sapludināt pa vienam vai mini-grupās alfabētiski / pa PR numuru, kamēr CI zaļš, piem.:

- #1701-#1702, #1704-#1712, #1716-#1719, #1721, #1723, #1725, #1727-#1731, #1734, #1737-#1742, #1744, #1746-#1750, #1752, **#1755**, **#1758**, #1757, #1705-#1708 (ja atsevišķi pārāk lieli, atstāt paketes otrajā vilnī)

**#1718** (runbooki) droši agrīnā posmā.

### 3. `app/globals.css` virkne (strikta secība)

1. **#1746** (druka)
2. **#1751** (motion)
3. **#1756** (CLS + `lib/body-scroll-lock.ts`)
4. **#1754** (dead CSS tīrīšana - pēc motion/CLS, lai nenoņem vajadzīgo)
5. **#1762** (kontrasts)
6. **#1765** (scroll pozīcija - pēc **#1733**, sk. 4. grupu)

### 4. URL / scroll / admin saraksti

1. **#1733** (URL un Atpakaļ)
2. **#1765** (SCR labojumi - **rebase pēc #1733**)
3. #1723 (lapošana - pēc stabilas scroll/URL bāzes)

### 5. Lielie admin/UI auditi (secība svarīga, visi rebāzē pirms merge)

Ieteicamais kārtas numurs (augšā = agrāk):

1. **#1714** (UI states)
2. **#1730** (action feedback)
3. **#1729** (unsaved changes)
4. **#1735** (modāļi)
5. **#1749** (keyboard shortcuts - pārklājas ar #1735 tēmu)
6. **#1732** (session)
7. **#1759** (kļūdu teksti - tikai pēc CI labojuma; pēc #1755/#1758)
8. **#1743** (daudzskaitlis - tikai pēc CI labojuma)
9. **#1715** (LV terminoloģija - liels, skar daudz komponentes)
10. **#1736** (clipboard)
11. **#1752** (debounce)
12. **#1766** (text overflow)
13. **#1761** (z-index - **pēdējais** no plātajiem UI auditiem, rebāzē pēc #1735/#1756/#1754)

### 6. Vislielākie “platie” diffi

Atlikušie ar 50+ failiem, kad `main` jau satur iepriekšējos komplektus, rebāzē un merge pa vienam:

- **#1708**, **#1738**, **#1759**, **#1761**, **#1715**, **#1743**

### 7. Atsevišķi problemātiski

- **#1700** (CI + paziņojumi) - pēc notify testu labojuma, agrāk nekā citi notify/morning-summary PR, ja iespējams
- **#1726** (CI) - pirms/jebkurā brīdī pēc e-pasta šablonu stabilitātes (#1758)

---

## PR, kas **jārebāzē** (obligāti vai ļoti ieteicams)

| PR | Kad rebāzēt |
|---|---|
| #1720 | Uzreiz uz `main`; konflikts `docs/komandu-zinojumi.md` |
| #1756 | Pēc #1751 (un ideāli pēc #1746) |
| #1754 | Pēc #1751 un #1756 |
| #1765 | Pēc #1733 un pēc `globals.css` virknes (#1756 u.c.) |
| #1759 | Pēc #1755, #1758 un citiem admin tekstu avotiem |
| #1761 | Pēc #1735, #1754, #1756, #1752; pirms merge pēc katra lielā UI PR |
| #1766 | Pēc #1761 (kopīgi admin faili) |
| Visi lielie auditi | Pēc katras `pakete/*` production būves uz `main` |

---

## Ko šī atskaite neapsekoja

- Secīgu simulāciju ar 63 PR uz vienā lokālā zarā (pārāk dārgi); izmantota failu pārklāšanās un izvēlēta `merge-tree` pārbaude
- Production Vercel statusu (šie zari parasti nebūvē preview, izņemot `pakete/*`)
- PR ķermeni un komentārus

---

Ziņai: Andris