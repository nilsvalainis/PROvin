# LV terminoloģijas un UI tekstu audits (1. solis)

Datums: 2025-12-04. Apjoms: `messages/**`, `components/**`, `app/**`, e-pastu šabloni (`lib/messages`, `lib/email`). PDF ģenerēšanas kods tikai lasīts, nav labots.

Mērķis: inventārs un vārdnīca pirms 2. soļa (tekstu un i18n labojumi). Aktīvs aizsargs: `lib/lv-terminology-audit.test.ts` + `lib/lv-terminology-audit.ts`.

## Vārdnīca (ieteicamā forma)

| Jēdziens | Ieteicamais LV UI | Kur obligāti | Piezīmes |
| --- | --- | --- | --- |
| Dīlera servisa avots | **Oficiālā dīlera dati** (virsraksts/PDF lauks) | Klienta atskaite, OFICIĀLĀ DĪLERA DATI bloks | Ne «Dīlera dati», ne «dealer data», ne «Official dealer data» klienta tekstā |
| B2B produkta kods | **DĪLERA DATI** / īsā etiķete partnerim | `messages/lv/partner.json`, B2B kabinets | Atsevišķs produkta nosaukums; saturs joprojām ir oficiālie ieraksti |
| PROVIN produkti | **PROVIN MINI**, **PROVIN AUDITS** | Publiskā vietne, juridiskie teksti | Liels burts, bez «.LV» produkta nosaukumā |
| Publiskais zīmols | **PROVIN.LV** | Kājene, juridiskie, B2C e-pasts | B2B parakstā tikai **PROVIN** (sk. `lib/email/email-i18n-audit.test.ts`) |
| IRISS nav | **Autoparks**, **Loģistika**, **Pavadzīmes** | `ADMIN_NAV_LABELS` | Angļu «waybill» tikai kodā, ne UI |
| Pavadzīme | **Pavadzīme** / **Pavadzīmes** | IRISS admin | Ne «waybill» lietotājam |
| Pogas atkārtot | **Mēģināt vēlreiz** (poga) | Admin saglabāšanas/kļūdu pogas | Publika kļūdās bieži **Mēģini vēlreiz** - jāizvēlas viena līnija |
| Saglabāšana | **Saglabāt** / **Saglabāts** / **Saglabā…** | Admin | Vienots elipses simbols `…`, ne `...` (izņēmumi jau ir parāds) |
| Defise tekstā | tikai **`-`** (ASCII) | Visur klienta/operatora redzamā tekstā | Aizliegts `—` un `–` (`.cursor/rules/no-em-dash.mdc`) |
| Uzruna | **lēmums vēl nav** | Publika vs admin | FAQ lieto «tu»; noteikumi «Klients/Jūs» - sk. `it.todo` testos |

## Prioritātes

- **P1**: obligātie nosaukumi, zīmols, klientam redzams produkta vārds.
- **P2**: konsekvence (pogas, defises, admin kļūdas), bet nav juridisks risks.
- **P3**: stilistika, iekšējie komentāri, koda identifikatori pret UI.

## Automātiski konstatētais parāds (baseline)

Skenētājs: `scanLvTerminologyDebt()`; mapas `messages`, `components`, `app`, `lib/messages`, `lib/email`; izslēgts `*pdf*`, `*.test.*`. Komentāru rindas (arī `{/* */}`) nesaskaitās.

`LV_TERMS_KNOWN_DEBT_COUNT = 0` (2025-12-04, PR #1715 otra iterācija). Iepriekšējie 15 em/en dash API/admin tekstos aizstāti ar `-`.

Jaunam parādam jāpalielina `LV_TERMS_KNOWN_DEBT_COUNT` un `LV_TERMS_BASELINE_KEYS` apzināti kopā ar labojumu.

### Admin/IRISS pogas (tā pati PR iterācija)

- `lib/admin-ui-copy.ts`: `ADMIN_UI_SAVE_BUSY` (`Saglabā…`), `ADMIN_UI_RETRY` (`Mēģināt vēlreiz`).
- Izmanto `admin-save-state`, IRISS autosave/iestatījumi/pasūtījums un admin kļūdu teksti (ne publiskā `messages/lv`).

## Rokas inventārs (galvenie atradumi)

### P1 - obligātie nosaukumi un zīmols

| Fails:rinda | Problēma | Ieteikums |
| --- | --- | --- |
| `messages/lv/faq.json:25` | «Dīlera dati» FAQ atbildē | «Oficiālā dīlera dati» vai skaidrot B2B saīsinājumu |
| `messages/lv/meta.json:21` | «dīlera datu cenām» meta | «oficiālā dīlera datu» |
| `messages/lv/legal.json:65` | «Oficiālā dīlera servisa vēstures dati» | Salāgot ar kanonu «Oficiālā dīlera dati» vai apstiprināt juridisko variantu |
| `messages/lv/partner.json:145` | `titleDealer`: «DĪLERA DATI» | OK kā B2B produkts; blakus tekstos skaidrot pilno nosaukumu |
| `components/admin/AdminSidebar.tsx:80` | `dealerCheck: "Dīlera dati"` | Operatoram: «Oficiālā dīlera dati» vai «Dīlera pārbaude» pēc Nila |
| `components/admin/AdminSendReportDialog.tsx:23` | `dealer: "Dīlera dati"` | Kā augšā |
| `lib/dealer-data-availability.ts:102` | «oficiālā dīlera dati» maza burta | Virsrakstiem «Oficiālā dīlera dati» |

### P2 - konsekvence (pogas, valoda, defises)

| Fails:rinda | Problēma | Ieteikums |
| --- | --- | --- |
| `messages/lv/order.json:49` u.c. | «Mēģini vēlreiz» | Publikai atstāt vai salāgot (lēmums Claude/Nils) |
| Admin/IRISS | «Mēģināt vēlreiz», `Saglabā…` | **Labots** caur `lib/admin-ui-copy.ts` |
| `messages/lv/faq.json:20` | «tavu auto», «Katrā» | Salīdzināt ar legal «Klients» |

### P3 - zems risks / dokumentācija

| Temats | Stāvoklis |
| --- | --- |
| PROVIN AUDITS / MINI rakstība | `messages/lv` konsekventi ar lielajiem burtiem |
| Autoparks / Loģistika | `ADMIN_NAV_LABELS` (`AdminSidebar.tsx:87-88`) |
| waybill vs Pavadzīme | UI latviski; kods angliski (OK) |
| PROVIN.LV kājene vs PROVIN B2B | Atbilst `business-legal-lv.mdc` |
| Garās svītras komentāros `components/**` | Nav klienta teksts; nav jāsteidz mainīt |

## Ko šis solis nemaina

- Neviens produkta UI izskats vai teksts dzīvajā kodā (izņemot audita infrastruktūru).
- PDF renderētāji (`lib/client-report-pdf*`, `lib/dealer-pdf*` u. tml.) - tikai lasīti.
- `package-lock.json`, atkarības.

## Nākamais solis (2)

1. Nila lēmums: tu/Jūs (sk. vitest `it.todo`).
2. P1 virsraksti FAQ/meta/legal + admin izvēlne.
3. Samazināt `LV_TERMS_KNOWN_DEBT_COUNT`, aizstājot em dash ar `-`.
4. partner.json: vai B2B tituls paliek «DĪLERA DATI» ar skaidrojumu zem virsraksta.

Tests: `npx vitest run lib/lv-terminology-audit.test.ts`