# PWA manifest, ikonu un «Pievienot sākuma ekrānam» audits

Datums: 2026-12-04. Apjoms: PROVIN publiskā vietne (`provin.lv`), PRO admin (`/admin`), IRISS admin (`/admin/iriss`), B2B partneru portāls (`/{locale}/partneriem`), B2B demo (`demo.provin.lv` / `/b2b-demo`).

Zīmola noteikums: publiski **PROVIN.LV**; admin un B2B produktos **PROVIN** (bez `.LV`); **IRISS** atsevišķi.

**2. solis (2026-12-04):** drošie, neredzamie labojumi (`lib/pwa-manifest-static.ts`, `next.config.ts`, manifest `id`, PRO `icons` metadata). Atvērtais parāds: **12** (`PWA_MANIFEST_KNOWN_DEBT_COUNT`).

## Kopsavilkums

| Produkts | Manifest | apple-touch / icons metadata | theme-color (gaišs/tumšs) | SW |
| --- | --- | --- | --- | --- |
| Publiskā vietne | Nav | `/favicon.ico`, `/icon`, `/apple-icon` | Viens `#030304` | Nav |
| PRO admin | `public/admin/manifest.webmanifest` (+ `id`) | Manifest + metadata (`/icon`, `/apple-icon`) | Viewport: abi režīmi; manifest: tikai gaišais | `public/admin/sw.js` (push) |
| IRISS admin | `public/admin/iriss/manifest.webmanifest` (+ `id`) | Pilns komplekts metadata + PNG | Viewport: abi; manifest: tikai gaišais | `public/admin/iriss/sw.js` |
| B2B partneri | Nav | Manto publisko; `appleWebApp` dažās landing lapās | Manto publisko `#030304` | Nav |
| B2B demo | Nav | Nav | `#F26522` (tikai demo layout) | Nav |

## Statusu leģenda

- **Atvērts** - gaida lēmumu vai dizainu
- **Labots (2. solis)** - implementēts šajā zarā
- **Apstiprināts** - apzināts stāvoklis, izmaiņa nav vajadzīga

## Atradumi

### PWA-001 | Atvērts

| Lauks | Vērtība |
| --- | --- |
| **Fails:rinda** | `app/[locale]/layout.tsx:48-86` |
| **Scenārijs** | Apmeklētājs grib pievienot provin.lv sākuma ekrānam. |
| **Risks** | Nav web app manifest publiskajam frontam. |
| **Ieteikums** | **Lēmums Claude/Nils (Dizaineris):** vai vajag manifest ar **PROVIN.LV**. |

### PWA-002 | Atvērts

| Lauks | Vērtība |
| --- | --- |
| **Fails:rinda** | `app/[locale]/layout.tsx:30-31` |
| **Scenārijs** | Safari statusa josla publiskajās lapās. |
| **Risks** | `themeColor` bez `prefers-color-scheme`. |
| **Ieteikums** | Dokumentēt tumšo režīmu vai paplašināt vēlāk. |

### PWA-003 | Atvērts

| Lauks | Vērtība |
| --- | --- |
| **Fails:rinda** | `app/[locale]/layout.tsx:48-86` |
| **Scenārijs** | iOS standalone publiskajai lapai. |
| **Risks** | Nav `appleWebApp`. |
| **Ieteikums** | **Lēmums Claude/Nils (Dizaineris)** ja shortcut vajadzīgs. |

### PWA-004 | Atvērts

| Lauks | Vērtība |
| --- | --- |
| **Fails:rinda** | `public/admin/manifest.webmanifest` |
| **Scenārijs** | Android Install PRO admin. |
| **Risks** | Trūkst 192x192 un maskable. |
| **Ieteikums** | **Lēmums Claude/Nils (Dizaineris):** PRO ikonu komplekts. |

### PWA-005 | Atvērts

| Lauks | Vērtība |
| --- | --- |
| **Fails:rinda** | `public/admin/manifest.webmanifest`, `app/icon.tsx` |
| **Scenārijs** | PRO PWA ikona. |
| **Risks** | Kopīgās publiskās `/icon`, `/apple-icon`. |
| **Ieteikums** | **Lēmums Claude/Nils (Dizaineris):** atsevišķas admin ikonas. |

### PWA-006 | Atvērts

| Lauks | Vērtība |
| --- | --- |
| **Fails:rinda** | `public/admin/manifest.webmanifest:9-10`, `useAdminMobileViewport.ts` |
| **Scenārijs** | PRO admin tumšā tēma instalētajā lietotnē. |
| **Risks** | Manifest krāsas tikai gaišās. |
| **Ieteikums** | **Lēmums Claude/Nils (Dizaineris)** pēc krāsu saskaņošanas. |

### PWA-007 | Atvērts

| Lauks | Vērtība |
| --- | --- |
| **Fails:rinda** | `public/admin/iriss/manifest.webmanifest:9-10` |
| **Scenārijs** | IRISS PWA tumšā tēma. |
| **Risks** | Manifest krāsas tikai gaišās. |
| **Ieteikums** | **Lēmums Claude/Nils (Dizaineris)** pēc krāsu saskaņošanas. |

### PWA-008 | Labots (2. solis)

| Lauks | Vērtība |
| --- | --- |
| **Fails:rinda** | `app/admin/layout.tsx` (`icons` metadata) |
| **Labojums** | Tie paši `/icon` un `/apple-icon` URL kā manifestā (Safari meta). |

### PWA-009 | Atvērts

| Lauks | Vērtība |
| --- | --- |
| **Fails:rinda** | `public/admin/manifest.webmanifest` (`scope: /admin/`) |
| **Scenārijs** | PRO PWA aptver arī `/admin/iriss/`. |
| **Risks** | Sajaukts PRO/IRISS instalācijas konteksts. |
| **Ieteikums** | Scope sašaurināšana mainītu navigāciju instalētajā lietotnē - atlikts. Instalēt IRISS atsevišķi no `/admin/iriss`. |

### PWA-010 | Atvērts

| Lauks | Vērtība |
| --- | --- |
| **Fails:rinda** | `app/[locale]/partneriem/*` |
| **Scenārijs** | B2B partnera konts telefonā. |
| **Risks** | Nav partneru manifest. |
| **Ieteikums** | **Lēmums Claude/Nils (Dizaineris).** |

### PWA-011 | Atvērts

| Lauks | Vērtība |
| --- | --- |
| **Fails:rinda** | `app/[locale]/layout.tsx:79-85` |
| **Scenārijs** | B2B konta ikonas. |
| **Risks** | Publiskās PROVIN.LV ikonas. |
| **Ieteikums** | Kopā ar PWA-010 manifest. |

### PWA-012 | Atvērts

| Lauks | Vērtība |
| --- | --- |
| **Fails:rinda** | `app/b2b-demo/layout.tsx` |
| **Scenārijs** | B2B demo īsceļš. |
| **Risks** | Nav manifest. |
| **Ieteikums** | **Lēmums Claude/Nils (Dizaineris)** ja demo jāinstalē. |

### PWA-013 | Atvērts

| Lauks | Vērtība |
| --- | --- |
| **Fails:rinda** | `app/b2b-demo/layout.tsx` |
| **Scenārijs** | Demo zīmols uz sākuma ekrāna. |
| **Risks** | Nav manifest `name` (title/layout joprojām «IRISS B2B demo», `#F26522`). |
| **Ieteikums** | **Lēmums Claude/Nils (Dizaineris)** - nosaukums/krāsas nemainītas 2. solī. |

### PWA-014 | Apstiprināts

| Lauks | Vērtība |
| --- | --- |
| **Fails:rinda** | `middleware.ts:360-365` |
| **Secinājums** | Manifesti bez auth (pareizi A2HS). Tests: `lib/pwa-manifest-audit.test.ts`. |

### PWA-015 | Labots (2. solis)

| Lauks | Vērtība |
| --- | --- |
| **Fails:rinda** | `lib/pwa-manifest-static.ts`, `next.config.ts` |
| **Labojums** | `X-Robots-Tag: noindex, nofollow` admin manifestiem un IRISS PWA ikonām. B2B manifestu failu nav. |

### PWA-016 | Labots (2. solis)

| Lauks | Vērtība |
| --- | --- |
| **Fails:rinda** | `lib/pwa-manifest-static.ts`, `next.config.ts` |
| **Labojums** | `Cache-Control: public, max-age=0, must-revalidate` + manifest `id` atjaunināšanai. |

### PWA-017 | Apstiprināts

| Lauks | Vērtība |
| --- | --- |
| **Fails:rinda** | `public/admin/manifest.webmanifest` |
| **Secinājums** | `start_url` paliek `/admin/dashboard` (2. solis nemaina). |

### PWA-018 | Apstiprināts

| Lauks | Vērtība |
| --- | --- |
| **Fails:rinda** | `public/admin/iriss/manifest.webmanifest`, `lib/iriss-pwa.ts` |
| **Secinājums** | `start_url` / `scope` saskaņoti; nav mainīti. |

## Positīvi

- **IRISS** etalons (ikonas, SW, scope).
- **PRO admin** `appleWebApp`, viewport, safe-area CSS.
- **demo.provin.lv** izolēts no PROVIN `/admin` (host middleware).

## Nākamais solis

Dizaina PR: PWA-004-PWA-007, PWA-010-PWA-013. Scope PWA-009 tikai ar UX analīzi.