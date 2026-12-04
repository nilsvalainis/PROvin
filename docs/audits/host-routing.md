# Domēnu un host-bāzētās maršrutēšanas audits

Datums: 2026-12-04. **1. solis:** lasīšanas audits. **2. solis (šis PR):** droši labojumi (preview noindex, robots, analītika, absolūtās saites, Stripe origin). Bez DNS/domēnu iestatījumu un bez `/b2b-demo` bloķēšanas uz `www` (HOST-001).

**Atvērtā parāda reģistrs:** `HOST_ROUTING_KNOWN_DEBT_COUNT` (`lib/host-routing-audit.test.ts`) = **6** (HOST-001, 003, 005, 012, 013, 018).

## Kopsavilkums

1. **`demo.provin.lv`** middleware slānī stingri ierobežo maršrutus uz B2B demo (`/b2b-demo`, `/api/b2b-demo`); PROVIN mārketings, `/admin`, `/api/checkout` un lielākā daļa API uz šī hosta dabū 404. Tas atbilst B2B demo nošķiršanas mērķim vienā virzienā.
2. **`www.provin.lv` (un preview `*.vercel.app`)** joprojām kalpo pilnu PROVIN lietotni, tai skaitā **`/b2b-demo`** un **`/admin`**. Ja biznesa noteikums ir „B2B demo saturs tikai caur `demo.provin.lv`”, šī ir galvenā atšķirības nepilnība.
3. **Kanons un absolūtās saites** lielākoties nāk no `NEXT_PUBLIC_SITE_URL` un `getPublicSiteOrigin()` (SEO, OAuth callback, daļa checkout). Paralēli **`getSiteOrigin()`** e-pastos un dažos servera `fetch` ceļos **nenormalizē** apex uz `www`, un **`VERCEL_URL` fallback** Stripe atgriešanās URL var novest uz preview domēnu, ja production env nav aizpildīts.
4. **Preview `*.vercel.app`** nav globāla `noindex`; publiskais `[locale]` izkārtojums atļauj indeksāciju, `robots.txt` / `sitemap.xml` satur production URL, bet tiek pasniegts arī no preview hosta. Analītika (ieskaitot Vercel Analytics) preview hostiem nav izslēgta pēc hostname (izņemot `demo.*`).
5. **Drošība un host galvene:** produkta sadalījums un CSRF paļaujas uz `Host` / `x-forwarded-host` (Vercel tipiski pārraksta uzticami). Tie nav derīgi kā vienīgais aizsardzības slānis ārpus platformas reverse proxy.

**Infrastruktūra (nav pārbaudīta šajā solī, lēmums Claude/Nils):** DNS ieraksti `provin.lv` apex, `www`, `demo`; Vercel projekta domēnu sasaiste; vai preview deploymentiem vienmēr ir production `NEXT_PUBLIC_SITE_URL`; vai `demo.provin.lv` ir atsevišķā Vercel alias vai kopīgs projekts.

---

## Atrastumi

### HOST-001

| Lauks | Vērtība |
| --- | --- |
| **Fails:rinda** | `middleware.ts:152-156`, `lib/b2b-demo-host.ts:2-4`, `next.config.ts:319-331` |
| **Scenārijs** | Partneris vai klients atver `https://www.provin.lv/b2b-demo` (vai preview `https://<branch>.vercel.app/b2b-demo`). |
| **Risks** | B2B demo UI un API pieejami zem galvenā PROVIN zīmola / hosta, ne tikai `demo.provin.lv`. Ja nošķiršana ir juridiska vai zīmola prasība, tas ir apieti. SEO: ceļš ir `noindex`, bet saturs joprojām tiek pasniegts. |
| **Ieteikums** | Produkta lēmums: vai `/b2b-demo` uz `www` ir apzināts (preview / iekšējiem testiem). Ja nē - middleware redirect uz `https://demo.provin.lv/...` vai 404 uz `www` un preview, atstājot tikai demo hostu. |
| **Statuss** | **Atvērts** (lēmums Claude/Nils; 2. solī nemainīts). |

### HOST-002

| Lauks | Vērtība |
| --- | --- |
| **Fails:rinda** | `lib/b2b-demo-host.ts:41-50`, `middleware.ts:133-141` |
| **Scenārijs** | Lietotājs mēģina `https://demo.provin.lv/lv`, `https://demo.provin.lv/admin/iriss`, `https://demo.provin.lv/api/checkout`. |
| **Risks** | Zems (kontrole darbojas): PROVIN publiskais saturs un admin netiek renderēts uz demo hosta. |
| **Ieteikums** | Saglabāt; papildu testus (E2E) pret regresiju. Pārbaudīt, ka jauni top-level maršruti netiek aizmirsti `isB2bDemoAllowedPath` ārpusē. |
| **Statuss** | **Aizsargāts** (`lib/b2b-demo-host.test.ts`, `HOST-002` `host-routing-audit.test.ts`). |

### HOST-003

| Lauks | Vērtība |
| --- | --- |
| **Fails:rinda** | `middleware.ts:133`, `middleware.ts:158`, `lib/b2b-demo-host.ts:14-15` |
| **Scenārijs** | Pieprasījums ar manipulētu `Host` galveni (teorētiski ārpus Vercel) vai neatbilstība starp `Host` un `x-forwarded-host`. |
| **Risks** | Vidējs tikai pie nepareizi konfigurēta reverse proxy. Uz Vercel edge `Host` parasti atbilst TLS SNI. Middleware **neizmanto** `x-forwarded-host` B2B/apex lēmumiem, atšķirībā no admin CSRF. |
| **Ieteikums** | Dokumentēt, ka host maršrutēšana prasa uzticamu edge. Ja kādreiz self-host: vienoties uz vienu avotu (`x-forwarded-host` no proxy) visā middleware. |
| **Statuss** | **Atvērts** (dokumentācija / infra). |

### HOST-004

| Lauks | Vērtība |
| --- | --- |
| **Fails:rinda** | `lib/admin-api-gate.ts:119-129`, `157-168` |
| **Scenārijs** | POST no `https://demo.provin.lv` uz `https://www.provin.lv/api/admin/...` ar admin sīkdatni (cross-subdomain). |
| **Risks** | Zems: `Sec-Fetch-Site: same-site` netiek pieņemts; `Origin` no demo nav `allowedAdminApiOrigins` bez sesijas. Tas ir apzināts komentārs failā. |
| **Ieteikums** | Saglabāt `same-origin` politiku. Ja kadreiz vajag cross-subdomain admin API, skaidri paplašināt allowlist, nevis atvērt `same-site`. |
| **Statuss** | **Aizsargāts** (esošie `lib/admin-api-gate.test.ts` testi). |

### HOST-005

| Lauks | Vērtība |
| --- | --- |
| **Fails:rinda** | `lib/seo-redirects.ts:6-18`, `middleware.ts:158-185`, `next.config.ts:122-126` |
| **Scenārijs** | Apmeklētājs vai bot atver `https://provin.lv/lv/pakalpojumi` bez `www`. |
| **Risks** | Zems SEO: dubultu hostu risks mazināts - 308 uz `https://www.provin.lv/...`. Admin / speciālie ceļi apex redirectā netiek lokāļoti piespiedu kārtā (sk. `skipPrefix`). |
| **Ieteikums** | **Lēmums Claude/Nils (DNS):** apex `A`/`AAAA` un `www` CNAME uz Vercel; pārliecināties, ka tikai šī redirect ķēde ir kanons. |
| **Statuss** | **Atvērts** (infra); kods jau redirecto (`middleware.ts`). |

### HOST-006

| Lauks | Vērtība |
| --- | --- |
| **Fails:rinda** | `lib/site-url.ts:6-20`, `app/[locale]/layout.tsx:49`, `lib/admin-google-oidc.ts:44-45` |
| **Scenārijs** | Production `NEXT_PUBLIC_SITE_URL=https://provin.lv` (apex). |
| **Risks** | Zems: `getPublicSiteOrigin()` normalizē uz `https://www.provin.lv` - `metadataBase`, canonical, Google OAuth `redirect_uri` (ja nav `ADMIN_GOOGLE_REDIRECT_URI`). |
| **Ieteikums** | Env dokumentācijā skaidri ieteikt `https://www.provin.lv`. Palīdzīgi: `.env.example:29-30`. |
| **Statuss** | **Aizsargāts** (`lib/site-url.test.ts`). |

### HOST-007

| Lauks | Vērtība |
| --- | --- |
| **Fails:rinda** | `lib/email/mail-config.ts:4-8`, `lib/b2b-partner-verify-mail.ts:18`, `lib/notify.ts:29` |
| **Scenārijs** | Tranzakcijas e-pasts ar saiti uz admin/pasūtījumu; env `NEXT_PUBLIC_SITE_URL=https://provin.lv` (bez `www`). |
| **Risks** | Vidējs UX/SEO: **`getSiteOrigin()`** atgriež apex vai `https://${VERCEL_URL}`, **bez** www normalizācijas, atšķirībā no `getPublicSiteOrigin()`. Saites e-pastos var šķērsoties ar kanonisko `www`. |
| **Ieteikums** | 2. solī: vienot e-pasta/servera absolūtās saites uz `getPublicSiteOrigin()` vai kopīgu helperi. |
| **Statuss** | **Atrisināts** (`lib/email/mail-config.ts` → `getPublicSiteOriginFromEnv`). |

### HOST-008

| Lauks | Vērtība |
| --- | --- |
| **Fails:rinda** | `app/api/checkout/route.ts:136-170`, `app/api/client-link/checkout/route.ts:79-82`, `lib/email/mail-config.ts:7-8` |
| **Scenārijs** | Preview deployment vai misconfigured env: `NEXT_PUBLIC_SITE_URL` tukšs, bet `VERCEL_URL=feat-xyz.vercel.app`; klients veic checkout. |
| **Risks** | Augsts operacionāli: Stripe `success_url` / `cancel_url` var norādīt uz **preview** hostu. Pēc maksājuma lietotājs nonāk uz pagaidu URL; production cookie/WWW nesakrīt. |
| **Ieteikums** | Production obligāti aizpildīt `NEXT_PUBLIC_SITE_URL`. Preview: bloķēt reālu checkout vai piespiest tikai test Stripe ar atsevišķu env. Neizmantot `VERCEL_URL` kā fallback, ja `NODE_ENV === 'production'`. |
| **Statuss** | **Atrisināts** (`getTrustedPaymentOrigin`, checkout API maršruti). |

### HOST-009

| Lauks | Vērtība |
| --- | --- |
| **Fails:rinda** | `app/[locale]/layout.tsx:78`, `middleware.ts` (nav vercel host zara) |
| **Scenārijs** | Meklētājs vai saite atklāj `https://<hash>.vercel.app/lv`. |
| **Risks** | Vidējs SEO/zīmols: lapām `robots: { index: true }`; nav globāla `X-Robots-Tag: noindex` preview hostiem. Iespējams dublēts indeksējams saturs (kanons metadata joprojām no env). |
| **Ieteikums** | Middleware vai layout: ja hostname `.vercel.app` vai `VERCEL_ENV === 'preview'`, uzlikt `noindex` visam publiskajam frontam. **Lēmums Claude/Nils:** Vercel „Deployment Protection” / robots preview. |
| **Statuss** | **Atrisināts** (`lib/host-deployment.ts`, `middleware.ts` `applyPreviewIndexingHeaders`). |

### HOST-010

| Lauks | Vērtība |
| --- | --- |
| **Fails:rinda** | `app/robots.ts:5-39`, `lib/seo-sitemap.ts` (caur `app/sitemap.ts:8-9`) |
| **Scenārijs** | `curl https://<preview>.vercel.app/robots.txt` un `/sitemap.xml`. |
| **Risks** | Vidējs: atbildē **`sitemap`** un URL saraksts norāda uz **production** `getPublicSiteOrigin()`, bet fails tiek pasniegts no preview hosta. Var mulsināt botus un QA. |
| **Ieteikums** | Preview hostos atgriezt `Disallow: /` vai atsevišķu minimālu robots; neservēt production sitemap no preview. |
| **Statuss** | **Atrisināts** (`app/robots.ts` + `shouldBlockPublicIndexing`; production robots nemainīts). |

### HOST-011

| Lauks | Vērtība |
| --- | --- |
| **Fails:rinda** | `lib/analytics-public-scope.ts:26-30`, `components/ConsentAwareAnalytics.tsx:58-59`, `90-91` |
| **Scenārijs** | Preview `*.vercel.app/lv` ar piekrišanu sīkdatnēm. |
| **Risks** | Zems/vidējs mērījumu kvalitāte: `demo.provin.lv` izslēgts, bet **`.vercel.app` nav**. Vercel Analytics + GA/Meta var skaitīt preview trafiku kā „produkciju”. |
| **Ieteikums** | Paplašināt `isPublicSiteAnalyticsHost` ar `.vercel.app` un lokāliem dev hostiem. |
| **Statuss** | **Atrisināts** (`lib/analytics-public-scope.ts`, `isVercelAppHostname`). |

### HOST-012

| Lauks | Vērtība |
| --- | --- |
| **Fails:rinda** | `lib/thanks-session.ts:52-68`, `lib/admin-auth.ts:98-104`, `middleware.ts:56-60` |
| **Scenārijs** | Sesija uz `www.provin.lv`, pēc tam apmeklējums `demo.provin.lv` (vai otrādi). |
| **Risks** | Zems (pozitīvi): sīkdatnēm **nav** `Domain=.provin.lv` - tās ir host-scoped. Admin sesija uz demo netiek „pārnesta” automātiski (atsevišķi hosti). |
| **Ieteikums** | Saglabāt host-only cookies, ja saglabā strikto demo nošķiršanu. Dokumentēt, ka cross-subdomain SSO nav paredzēts. |
| **Statuss** | **Atvērts** (dokumentācija; kods nemainīts apzināti). |

### HOST-013

| Lauks | Vērtība |
| --- | --- |
| **Fails:rinda** | `next.config.ts:30-34` |
| **Scenārijs** | Pirmā HTTPS vizīte uz jebkuru `*.provin.lv` apakšdomēnu. |
| **Risks** | Zems: `Strict-Transport-Security` ar `includeSubDomains; preload` attiecas uz visu zonu, ieskaitot `demo.provin.lv`. Nepareizs HTTP serviss apakšdomēnā kļūst grūtāk novēršams. |
| **Ieteikums** | **Lēmums Claude/Nils (infra):** pārliecināties, ka visi `provin.lv` apakšdomēni vienmēr servē tikai HTTPS. |
| **Statuss** | **Atvērts** (infra). |

### HOST-014

| Lauks | Vērtība |
| --- | --- |
| **Fails:rinda** | `app/admin/login/page.tsx:44-45`, `lib/request-origin.ts:6-11` |
| **Scenārijs** | Admin login lapā rāda/canonicalize URL no pašreizējā pieprasījuma (`getRequestOrigin`), nevis no env. |
| **Risks** | Zems drošībai (OAuth izmanto `getPublicSiteOrigin`), vidējs UX: preview URL admin UI; iespējama operatora apjukums kopējot saites. |
| **Ieteikums** | Rādīt publiskos/admin linkus tikai no `getPublicSiteOrigin()` production režīmā. |
| **Statuss** | **Atrisināts** (`getTrustedAdminUiOrigin`, `app/admin/login/page.tsx`). |

### HOST-015

| Lauks | Vērtība |
| --- | --- |
| **Fails:rinda** | `app/api/izvele/[token]/route.ts:30-35` |
| **Scenārijs** | POST uz izsoles izvēles API ar `Origin` headeri, kas sakrīt ar `req.headers.get('host')`, bet ne ar faktisko publisko hostu. |
| **Risks** | Zems uz Vercel; teorētiski vājāks same-origin check nekā admin API (balsta uz `Host` + `req.url`). |
| **Ieteikums** | Salāgot ar `allowedAdminApiOrigins` vai env-based origin allowed list. |
| **Statuss** | **Atrisināts** (`app/api/izvele/[token]/route.ts` - salīdzina ar `req.url` origin, ne `Host` galveni). |

### HOST-016

| Lauks | Vērtība |
| --- | --- |
| **Fails:rinda** | `lib/meta-capi.ts:336-355` |
| **Scenārijs** | Checkout webhook / servera events ar `referer` no preview `*.vercel.app`. |
| **Risks** | Zems: preview URL var nonākt kā `event_source_url` Meta CAPI, ja referer atļauts ( `.vercel.app` ir allowlist). Mērījumu troksnis. |
| **Ieteikums** | Production CAPI: noraidīt `.vercel.app` referer vai vienmēr lietot `getPublicSiteOrigin()`. |
| **Statuss** | **Atrisināts** (`lib/meta-capi.ts`). |

### HOST-017

| Lauks | Vērtība |
| --- | --- |
| **Fails:rinda** | `lib/email/client-email-contact.ts:81-82`, `lib/email/email-layout.ts:325` |
| **Scenārijs** | Klienta e-pasta kājene ar saiti uz vietni. |
| **Risks** | Zems (pozitīvi): fiksēts `https://www.provin.lv/lv`, **ne** no request host - nav host header injection e-pasta kājenē. |
| **Ieteikums** | Saglabāt; pārējos e-pasta šablonus līdzīgi auditēt pret `getSiteOrigin()` atvasinājumiem (sk. HOST-007). |
| **Statuss** | **Aizsargāts**; citi šabloni caur HOST-007. |

### HOST-018

| Lauks | Vērtība |
| --- | --- |
| **Fails:rinda** | `middleware.ts:256-265`, `app/admin/layout.tsx:30` |
| **Scenārijs** | `https://<preview>.vercel.app/admin` bez sesijas; `https://www.provin.lv/admin`. |
| **Risks** | Vidējs operacionāli: admin UI pieejams uz **jebkura** deployment hosta, ja ir pareizie noslēpumi un OAuth allowlist. Nav host-based admin bloķēšanas preview. |
| **Ieteikums** | **Lēmums Claude/Nils:** Vercel Deployment Protection preview; vai middleware bloķē `/admin` uz `.vercel.app` izņemot autentificētus iekšējus darbus. |
| **Statuss** | **Atvērts** (infra / produkta lēmums; preview joprojām atver admin ar cred). |

---

## 2. solis: implementētie faili

| Apgabals | Faili |
| --- | --- |
| Preview indeksācija | `lib/host-deployment.ts`, `middleware.ts` |
| robots.txt preview | `app/robots.ts` |
| Analītika | `lib/analytics-public-scope.ts` |
| E-pasta / servera origin | `lib/email/mail-config.ts`, `lib/site-url.ts` |
| Stripe checkout URL | `app/api/checkout/route.ts`, `app/api/client-link/checkout/route.ts`, `app/api/business-link/checkout/route.ts`, `app/api/checkout/test-pricing/route.ts`, `app/api/checkout/partner/topup/route.ts` |
| Meta CAPI | `lib/meta-capi.ts` |
| Admin login UI | `app/admin/login/page.tsx` |
| Izsoles POST CSRF | `app/api/izvele/[token]/route.ts` |

## Nākamais solis (atsevišķi)

HOST-001 (`/b2b-demo` uz `www`), HOST-018 (preview admin aizsardzība), HOST-003/005/012/013 (infra/dokumentācija).