# PWA manifest, ikonu un «Pievienot sākuma ekrānam» audits

Datums: 2026-12-04. Apjoms: PROVIN publiskā vietne (`provin.lv`), PRO admin (`/admin`), IRISS admin (`/admin/iriss`), B2B partneru portāls (`/{locale}/partneriem`), B2B demo (`demo.provin.lv` / `/b2b-demo`). Tikai koda un konfigurācijas pārbaude (bez produkta labojumiem šajā solī).

Zīmola noteikums audits laikā: publiski **PROVIN.LV**; admin un B2B produktos **PROVIN** (bez `.LV`); **IRISS** atsevišķi.

## Kopsavilkums

| Produkts | Manifest | apple-touch / icons metadata | theme-color (gaišs/tumšs) | SW |
| --- | --- | --- | --- | --- |
| Publiskā vietne | Nav | `/favicon.ico`, `/icon`, `/apple-icon` | Viens `#030304` | Nav |
| PRO admin | `public/admin/manifest.webmanifest` | Tikai caur manifest (`/icon`, `/apple-icon`) | Viewport: abi režīmi; manifest: tikai gaišais | `public/admin/sw.js` (push) |
| IRISS admin | `public/admin/iriss/manifest.webmanifest` | Pilns komplekts metadata + PNG | Viewport: abi; manifest: tikai gaišais | `public/admin/iriss/sw.js` |
| B2B partneri | Nav | Manto publisko; `appleWebApp` dažās landing lapās | Manto publisko `#030304` | Nav |
| B2B demo | Nav | Nav | `#F26522` (tikai demo layout) | Nav |

IRISS admin ir etalons instalējamai PWA (192/512/maskable, atsevišķs scope, module SW). Pārējos produktos ir atvērti parādi (sk. ID zemāk).

## Atradumi

### PWA-001

| Lauks | Vērtība |
| --- | --- |
| **Fails:rinda** | `app/[locale]/layout.tsx:48-86` |
| **Scenārijs** | Apmeklētājs grib pievienot provin.lv sākuma ekrānam (Android Chrome / Safari). |
| **Risks** | Nav `Metadata.manifest` un nav `public/**/*.webmanifest` publiskajam frontam. A2HS nav standarta PWA UX; iOS rāda tikai «Pievienot sākumlapai» bez pilna web manifest. |
| **Ieteikums** | **Lēmums Claude/Nils (Dizaineris):** vai publiskajai lapai vajag instalējamu shortcut. Ja jā - atsevišķs manifest ar `name`/`short_name` **PROVIN.LV**, `start_url` ar lokali, `scope` `/`, ikonas un krāsas saskaņā ar zīmolu. |

### PWA-002

| Lauks | Vērtība |
| --- | --- |
| **Fails:rinda** | `app/[locale]/layout.tsx:30-31` |
| **Scenārijs** | Safari / Chrome statusa josla publiskajās lapās. |
| **Risks** | `viewport.themeColor` ir viens `#030304` bez `prefers-color-scheme` media. Ja tiks ieviests gaišs publiskais režīms, meta nesinhronizēsies. |
| **Ieteikums** | Ja paliek tikai tumšais dizains - dokumentēt kā apzinātu. Citādi pievienot media vaļus kā admin layout. |

### PWA-003

| Lauks | Vērtība |
| --- | --- |
| **Fails:rinda** | `app/[locale]/layout.tsx:48-86` (nav `appleWebApp`) |
| **Scenārijs** | Salīdzinājums ar `app/[locale]/partneriem/page.tsx:30` un admin layout. |
| **Risks** | Publiskajai vietnei nav `appleWebApp` meta. iOS standalone nosaukums un status josla netiek vadīta (atšķirībā no partneru landing lapām). |
| **Ieteikums** | Ja PROVIN.LV shortcut ir vajadzīgs - pievienot `appleWebApp` ar title **PROVIN.LV**. Citādi atstāt bez (tikai pārlūks). |

### PWA-004

| Lauks | Vērtība |
| --- | --- |
| **Fails:rinda** | `public/admin/manifest.webmanifest:11-23` |
| **Scenārijs** | Android «Install app» PRO admin. |
| **Risks** | Manifestā ir tikai `512x512` un `180x180` (caur `/icon` un `/apple-icon`). Trūkst `192x192` un `purpose: maskable` (Chrome instalācijas un adaptive icon prasības). |
| **Ieteikums** | **Lēmums Claude/Nils (Dizaineris):** PRO admin ikonu komplekts `public/admin/` (192, 512, maskable), kā IRISS. |

### PWA-005

| Lauks | Vērtība |
| --- | --- |
| **Fails:rinda** | `public/admin/manifest.webmanifest:12-22`, `app/icon.tsx`, `app/apple-icon.tsx` |
| **Scenārijs** | PRO admin PWA ikona sākuma ekrānā. |
| **Risks** | PRO admin manifest norāda uz publiskajām ģenerētajām `/icon` un `/apple-icon` (balts fons, «PROVIN» teksts), ne atsevišķu PRO admin zīmolu. Var sajaukt ar publisko īsceļu un ar IRISS ikonām. |
| **Ieteikums** | **Lēmums Claude/Nils (Dizaineris):** atsevišķas PRO admin ikonas, manifest ceļi uz `/admin/...`. |

### PWA-006

| Lauks | Vērtība |
| --- | --- |
| **Fails:rinda** | `public/admin/manifest.webmanifest:9-10`, `app/admin/layout.tsx:40-43`, `components/admin/useAdminMobileViewport.ts:52-68` |
| **Scenārijs** | iOS standalone PRO admin tumšajā sistēmas tēmā. |
| **Risks** | Manifest `theme_color` / `background_color` fiksēti `#F2F2F7`, bet runtime `theme-color` meta tiek mainīts uz `#000000` tumšajā režīmā. Splash / OS chrome var būt gaišs, saturs tumšs. |
| **Ieteikums** | Manifestā atspoguļot tumšo krāsu vai dokumentēt ierobežojumu; saskaņot ar `adminMobileThemeColor`. |

### PWA-007

| Lauks | Vērtība |
| --- | --- |
| **Fails:rinda** | `public/admin/iriss/manifest.webmanifest:9-10`, `app/admin/iriss/layout.tsx:38-42` |
| **Scenārijs** | IRISS PWA instalēta tumšajā režīmā. |
| **Risks** | Tā pati kā PWA-006: manifest tikai `#E9ECF1`, bet viewport un `irissPwaThemeColor('dark')` dod `#060607`. |
| **Ieteikums** | Atjaunināt manifest `theme_color` / `background_color` pēc dizaina vai pieņemt light-only splash. |

### PWA-008

| Lauks | Vērtība |
| --- | --- |
| **Fails:rinda** | `app/admin/layout.tsx:27-37` (nav `icons`), `app/admin/iriss/layout.tsx:29-35` |
| **Scenārijs** | iOS «Add to Home Screen» no PRO admin lapas bez manifest lasīšanas. |
| **Risks** | PRO admin metadata nesatur `icons.apple` / `icons.icon`; tikai `manifest` saite. Safari dažkārt izmanto tikai meta, nevis manifest ikonas. |
| **Ieteikums** | Līdzīgi IRISS layout - explicit `icons` metadata uz tiem pašiem avotiem kā manifest. |

### PWA-009

| Lauks | Vērtība |
| --- | --- |
| **Fails:rinda** | `public/admin/manifest.webmanifest:5-6`, `public/admin/iriss/manifest.webmanifest:5-6` |
| **Scenārijs** | Lietotājs instalē PRO PWA, pēc tam atver `/admin/iriss/pasutijumi` tajā pašā instalētajā lietotnē. |
| **Risks** | PRO `scope` ir `/admin/`, tas iekļauj visu IRISS koku. Nav automātiskas pārslēgšanās uz IRISS manifestu; iespējama sajūta «PROVIN admin» ar IRISS saturu (atšķirīgs start_url un ikona no IRISS PWA). |
| **Ieteikums** | UX: PRO scope sašaurināt (piem. `/admin/dashboard`, `/admin/orders`, izņemot `/admin/iriss/`) vai dokumentēt «instalē atsevišķi IRISS no /admin/iriss». |

### PWA-010

| Lauks | Vērtība |
| --- | --- |
| **Fails:rinda** | `app/[locale]/partneriem/page.tsx:30`, `app/[locale]/partneriem/konts/page.tsx:8-13`, `app/[locale]/partneriem/konts/layout.tsx` (bez metadata) |
| **Scenārijs** | B2B partneris strādā konta sadaļā telefonā. |
| **Risks** | Nav `manifest.webmanifest` ar `start_url` uz `/{locale}/partneriem/konts`, `scope` uz partneru ceļiem. `appleWebApp` ir tikai landing/reģistrācijas lapās, ne kontā. A2HS atver publisko ikonu un ne obligāti kontu. |
| **Ieteikums** | **Lēmums Claude/Nils (Dizaineris):** atsevišķs B2B partneru manifest (`name` **PROVIN**, `short_name` **PROVIN**), `start_url`/`scope` uz `/lv/partneriem/konts` (un citas locales). |

### PWA-011

| Lauks | Vērtība |
| --- | --- |
| **Fails:rinda** | `app/[locale]/layout.tsx:79-85`, `app/[locale]/partneriem/konts/layout.tsx:28-38` |
| **Scenārijs** | B2B konts izmanto publiskās ikonas. |
| **Risks** | Partneru konts manto **PROVIN.LV** publiskās ikonas (`/icon`, `/apple-icon`), ne B2B/PROVIN partneru vizuālu. Zīmola nošķiršana īsceļā vājāka. |
| **Ieteikums** | B2B ikonas kopā ar PWA-010 manifest. |

### PWA-012

| Lauks | Vērtība |
| --- | --- |
| **Fails:rinda** | `app/b2b-demo/layout.tsx:7-17` |
| **Scenārijs** | Darbinieks atver `demo.provin.lv` telefonā un grib īsceļu. |
| **Risks** | Nav manifest, nav `appleWebApp`, nav apple-touch metadata. Tikai `themeColor: #F26522`. Instalācija, ja notiek, izmanto noklusējuma pārlūka favicon. |
| **Ieteikums** | Ja demo ir jālieto kā PWA: manifest ar `start_url` `/b2b-demo/pasutijumi` (vai login), `scope` `/b2b-demo/`. |

### PWA-013

| Lauks | Vērtība |
| --- | --- |
| **Fails:rinda** | `app/b2b-demo/layout.tsx:8`, `app/b2b-demo/layout.tsx:15`, `components/b2b-demo/B2bDemoShell.tsx:9` |
| **Scenārijs** | B2B demo zīmols uz ierīces sākuma ekrāna. |
| **Risks** | Metadata title «IRISS B2B demo» un oranžs akcent `#F26522` mijas ar IRISS admin un ar PROVIN B2B partneru portālu. Bez manifest `name`/`short_name` nav skaidras izvēles. |
| **Ieteikums** | **Lēmums Claude/Nils (Dizaineris):** nosaukt produktu (piem. «PROVIN B2B» vai «IRISS B2B demo») un vienot ikonas/krāsas ar izvēlēto zīmolu. |

### PWA-014

| Lauks | Vērtība |
| --- | --- |
| **Fails:rinda** | `middleware.ts:256-265`, `middleware.ts:360-365` |
| **Scenārijs** | Neautentificēts pieprasījums uz `/admin/manifest.webmanifest`. |
| **Risks** | Matcher izlaiž ceļus ar punktu (`.*\..*`), tāpēc manifesti **netiek** redirectoti uz login un **nav** 401. Tas ir pareizi instalācijai; HTML `/admin/*` joprojām aizsargāts. |
| **Ieteikums** | Nekas kritiska; saglabāt. Pārbaudīt periodiski pēc matcher izmaiņām. |

### PWA-015

| Lauks | Vērtība |
| --- | --- |
| **Fails:rinda** | `next.config.ts:172-333` (nav `/admin/manifest.webmanifest` utt.), `app/admin/layout.tsx:30`, `app/robots.ts:12-13` |
| **Scenārijs** | Mekētājs indeksē admin PWA resursus. |
| **Risks** | Admin HTML ir `robots: noindex` un `robots.txt` disallow `/admin`, bet statiskie `manifest.webmanifest` un `/admin/iriss/icon-*.png` **nav** ar `X-Robots-Tag: noindex` (atšķirībā no `/icon`, `/apple-icon` publiskajiem). JSON var parādīties meklēšanā neatkarīgi no HTML. |
| **Ieteikums** | `next.config.ts` headers: `/admin/manifest.webmanifest`, `/admin/iriss/manifest.webmanifest`, `/admin/iriss/icon-:path*`. |

### PWA-016

| Lauks | Vērtība |
| --- | --- |
| **Fails:rinda** | `next.config.ts:172-333`, `public/admin/*.webmanifest` |
| **Scenārijs** | Deploy pēc manifest satura izmaiņām. |
| **Risks** | Nav explicit `Cache-Control` admin manifestiem (Vercel/static noklusējums - ilgs publiskais kešs). Vecs manifest pēc deploy var palikt CDN/pārlūkā. |
| **Ieteikums** | Īss `public, max-age=0, must-revalidate` vai versijas `id` laukā manifest. IRISS SW manifest ieliek cache-first - pārliecināties, ka versioning stratēģija ir. |

### PWA-017

| Lauks | Vērtība |
| --- | --- |
| **Fails:rinda** | `public/admin/manifest.webmanifest:4-5`, `app/admin/layout.tsx:28-29` |
| **Scenārijs** | Pēc instalācijas atver PRO admin shortcut. |
| **Risks** | `start_url` ir `/admin/dashboard`, `name` **PROVIN** (bez `.LV`) - atbilst zīmola noteikumam admin kontekstam. Ja operators gaidīja tieši pasūtījumu sarakstu, ir viens klikšķis uz dashboard (apzināts). |
| **Ieteikums** | Ja mobilais noklusējums ir cits - pārrunāt `start_url` (piem. `/admin/orders` phone). Nav bloķējošs defects. |

### PWA-018

| Lauks | Vērtība |
| --- | --- |
| **Fails:rinda** | `public/admin/iriss/manifest.webmanifest:4-6`, `lib/iriss-pwa.ts:2-4` |
| **Scenārijs** | IRISS shortcut atvēršana. |
| **Risks** | `_` (zems): `start_url` `/admin/iriss/pasutijumi` un `scope` `/admin/iriss/` ir saskaņoti ar kodu. Instalējot no citas IRISS lapas, start_url joprojām ved uz pasūtījumiem (var būt vēlams). |
| **Ieteikums** | Dokumentēts kā OK; optional `start_url` ar `?source=homescreen` analītikai. |

## Positīvi (bez parāda ID)

- **IRISS** (`lib/iriss-pwa.test.ts`, `public/admin/iriss/manifest.webmanifest`): pilns ikonu komplekts, maskable, atsevišķs SW, start_url/scope, `apple-touch-icon`, `viewportFit: cover`, safe-area CSS admin mobilajā.
- **PRO admin** (`app/admin/layout.tsx`): `appleWebApp`, `viewportFit: cover`, `maximumScale: 1`, dark/light `themeColor` viewport, `robots: noindex`.
- **demo.provin.lv** (`lib/b2b-demo-host.ts`, `middleware.ts:132-141`): PROVIN publiskais un `/admin` nav sasniedzams demo hostā - manifestu sajaukšana starp hostiem mazāka.

## Nākamais solis (ārpus šī PR)

Implementācijas PR pēc prioritātes: PWA-004-PWA-011 (ikonas un manifesti), PWA-006-PWA-007 (tumšais theme), PWA-015-PWA-016 (SEO un kešs). Katram atradumam atbilst `it.todo` tests `lib/pwa-manifest-audit.test.ts`.