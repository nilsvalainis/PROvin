# Embed skripti, iframe un starplogu komunikācija

Datums: 2026-12-04. Apjoms: PROVIN publiskā vietne, B2B partneru embed, IRISS/PRO admin. Pārbaude statiska (repo, bez reāla tīkla, bez Stripe/CSDD izsaukumiem).

## 2. solis (PR #1748) - drošie labojumi

| ID | Statuss |
|----|---------|
| EMB-002 | **Labots** - `__PROVIN_BUSINESS_BOOTED` (`public/embed/provin-business.js`) |
| EMB-012 | **Labots** - `detachOpener()` (`lib/admin-open-window.ts`) |
| EMB-013 | **Labots** - `detachOpener(w)` konsultācijas/dīlera PDF ceļos |
| EMB-014 | **Labots** - `noopener,noreferrer` / `detachOpener` admin VIN/CC foto cilnēs |
| EMB-001 | Atlikts (lēmums Claude/Nils; fonts PR #1744) |
| EMB-003-011, 015-018 | Atlikts (`it.todo` ar «lēmums Claude/Nils») |
| Papildu 2. solī | YouTube `referrerPolicy`; drukas iframe `title="Druka"`; **nav** mainīts: VNC, analītika, CSP, PDF kods, embed fonti |

Atlikušie parādi testos: `EMBED_IFRAME_KNOWN_DEBT_COUNT = 14`.

## Inventārs

| Veids | Ceļš / komponente | Piezīme |
|-------|-------------------|---------|
| Partnera embed | `public/embed/provin-business.js` | Vienīgais fails `public/embed/*` |
| B2B maršruts | `app/b/p/[partnerId]/route.ts` | Referer/domēns, redirects uz `/b/{token}` |
| Domēnu loģika | `lib/b2b-partner-embed.ts`, `lib/business-partner-link.ts` | Jau unit testēts |
| Framing galvenes | `next.config.ts`, `lib/csp.ts` | `X-Frame-Options: SAMEORIGIN`, enforcing `frame-ancestors 'self'` |
| Admin priekšskatījumi | `AdminReportPreviewDialog`, `UnifiedMileageIframe`, `AdminDealerRefundDialog` | `srcDoc` |
| IRISS | `FileModal`, `PrintButton` (slēpts iframe), `IrissListingsLoginPanel` (noVNC) |
| Publiska | `SampleReportLightbox`, `AboutB41`, `IrissYoutubePreview` | PDF / YouTube |
| Analītika admin | `app/admin/(dashboard)/statistika/page.tsx` | `NEXT_PUBLIC_ANALYTICS_EMBED_URL` |
| Starplogs | `window.postMessage` / `message` klausītāji | **Nav** lietojuma kodā (izņ. `pdf.worker` vendor) |
| Maksājumi | Stripe Checkout Session redirect | Nav first-party Stripe iframe; CSP `frame-src` sagatavots 3DS |
| Captcha B2B | `B2bTurnstile.tsx` | Cloudflare skripts, ne iframe |

## Framing un clickjacking (kopsavilkums)

- Visa vietne: `Content-Security-Policy: frame-ancestors 'self'` (enforcing) + `X-Frame-Options: SAMEORIGIN` (`next.config.ts`). Svešas lapas **nevar** iegult admin, checkout vai `/b/*` ceļus cross-origin.
- Admin drukas HTML dokumenti (`adminHtmlDocumentHeaders`): `frame-ancestors 'none'` un `X-Frame-Options: DENY` (`lib/csp.ts`).
- Partnera embed **nav** iframe: trešās puses lapa ielādē JS no `https://www.provin.lv/embed/provin-business.js` un rāda Shadow DOM pogu. Clickjacking risks ir partnera lapā (viltus poga), ne PROVIN iframe ietvaros.

## Atradumi (parāds)

Formāts: **ID** | fails:rinda | scenārijs | risks | ieteikums | lēmums

---

### EMB-001

- **Statuss:** Atlikts (lēmums Claude/Nils; fonts maina PR #1744).
- **Vieta:** `public/embed/provin-business.js:156-162`
- **Scenārijs:** Poga pie `ensureFont()` injicē `https://fonts.googleapis.com/...` partnera lapas `<head>`.
- **Risks:** Stingra partnera CSP (`font-src` / `style-src` bez Google) - Inter neielādējas; vizuāla degradācija. Nav PROVIN servera kļūda, bet partneris var vainot embed.
- **Ieteikums:** Dokumentācijā partneriem (admin snippets bloks) minēt CSP: atļaut `fonts.googleapis.com` un `fonts.gstatic.com`, vai nākamajā solī piedāvāt self-host fontu variantu no `provin.lv`.
- **Lēmums Claude/Nils:** Vai saglabāt Google Fonts embed ceļā, vai hostēt Inter no PROVIN domēna?

---

### EMB-002

- **Statuss:** Labots 2. solī (`globalThis.__PROVIN_BUSINESS_BOOTED` agrs `return`).
- **Vieta:** `public/embed/provin-business.js:174-181`
- **Scenārijs:** Partneris ievieto `<script async src="...provin-business.js">` divas reizes (CMS kļūda).
- **Risks:** Divi `MutationObserver` un dubulti `DOMContentLoaded` listeneri; lieka CPU. Viena poga joprojām aizsargāta ar `host.__provinBusiness` (`:91-96`).
- **Ieteikums:** Globāls skripta līmeņa guards (`window.__PROVIN_BUSINESS_BOOTED`) vai idempotents boot.
- **Lēmums:** Vienkāršs koda labojums, bez biznesa izvēles.

---

### EMB-003

- **Statuss:** Atlikts (lēmums Claude/Nils).
- **Vieta:** `public/embed/provin-business.js:165-173`, `152-153`
- **Scenārijs:** Offline / bloķēts CDN; nav tīkla uz `provin-business.js` atkārtotas ielādes vai fontu fetch.
- **Risks:** Poga vienkārši neparādās (nav `data-provin-business` mount) vai paliek ar sistēmas fontu bez kļūdas ziņas partnera konsolei.
- **Ieteikums:** Ne obligāti UI; opcional `console.warn` režīmā, ja `buildHref` ok, bet fonts 10s neielādējas; partnera dokumentācijā minēt uzticamu `script` URL.
- **Lēmums:** Vai partnerim sniegt diagnostikas režīmu (`data-debug`)?

---

### EMB-004

- **Statuss:** Atlikts (lēmums Claude/Nils).
- **Vieta:** `public/embed/provin-business.js:105-106`, `lib/business-partner-link.ts:57-63`
- **Scenārijs:** Pogas saitei `rel=noopener`, `referrerPolicy=no-referrer-when-downgrade`. Serveris prasa `Referer` no partnera domēna un `https` sludinājuma URL.
- **Risks:** Teorētiski reti: ja partnera lapa kad būtu `http`, pilns Referer uz `https` PROVIN var nesakrist ar gaidām (šobrīd sludinājumam tikai `https`).
- **Ieteikums:** Atstāt kā ir (tikai HTTPS partneriem); dokumentēt, ka HTTP auto lapas netiek atbalstītas.
- **Lēmums Claude/Nils:** Apstiprināt: **tikai HTTPS** partnera sludinājumi (nav izņēmumu).

---

### EMB-005

- **Statuss:** Atlikts (lēmums Claude/Nils; analītikas embed netiek mainīts).
- **Vieta:** `app/admin/(dashboard)/statistika/page.tsx:218-223`
- **Scenārijs:** Admin iegulst ārējo dashboard (`getAnalyticsEmbedUrl()`), `sandbox="allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox"`.
- **Risks:** Ja env `NEXT_PUBLIC_ANALYTICS_EMBED_URL` nogadītu nepareizu hostu, šis konteksts ļauj izpildīt skriptus admin sesijas ietvarā (tikai lietotāji ar admin piekļuvi + env uzticamība).
- **Ieteikums:** Allowlist hosti kodā (piem. `*.plausible.io`) papildus env; `referrerpolicy` samazināt noplūdes.
- **Lēmums Claude/Nils:** Vai pietiek ar env + šo sandbox kombināciju, vai obligāta host allowlist?

---

### EMB-006

- **Statuss:** Atlikts (lēmums Claude/Nils; VNC iframe netiek mainīts).
- **Vieta:** `components/admin/IrissListingsLoginPanel.tsx:187-192`
- **Scenārijs:** noVNC `iframe` ar `allow="clipboard-read; clipboard-write"`, **bez** `sandbox`, **bez** `referrerPolicy`.
- **Risks:** Augsta privilēģija: pilns pārlūka konteksts VNC serverim. Tikai admin; kompromitēts VNC URL = ievērojams iekšējās tīkla risks.
- **Ieteikums:** IP/host allowlist maršrutā, kas izsniedz `vncUrl`; apsvērt `sandbox` ar minimālu `allow` kopu, ja noVNC to atļauj.
- **Lēmums Claude/Nils:** Vai VNC paliek bez sandbox (pragmatisms) ar stingru URL ģenerēšanu?

---

### EMB-007

- **Statuss:** Atlikts (lēmums Claude/Nils; PDF kods netiek mainīts).
- **Vieta:** `components/home/SampleReportLightbox.tsx:95`
- **Scenārijs:** Publisks PDF `iframe` (`src` uz `/samples/...`), bez `sandbox`.
- **Risks:** Zems: same-origin statisks PDF; teorētiski PDF parser exploits pārlūkā (vispārīgs vendor risks).
- **Ieteikums:** Opcional `sandbox` bez `allow-scripts` ja pārlūks joprojām rāda PDF; vai palikt kā ir un sekot pārlūku CVE.
- **Lēmums:** Nav steidzams; pārraudzība.

---

### EMB-008

- **Statuss:** Atlikts (lēmums Claude/Nils; PDF priekšskatījums netiek mainīts).
- **Vieta:** `components/admin/iriss-autoparks-v2/FileModal.tsx:87`
- **Scenārijs:** Admin PDF priekšskatījums `iframe src={url}` (autentificēts API), bez `sandbox`.
- **Risks:** Vidējs admin kontekstā: ļaunprātīgs PDF no uzņēmuma krātuves varētu mēģināt izmantot pārlūka PDF spraudni.
- **Ieteikums:** `sandbox` bez skriptiem vai turpināt atvērt iOS ārpus iframe (jau ir `isIosWebKit` ceļš).
- **Lēmums Claude/Nils:** Prioritāte zemāka par VNC (EMB-006).

---

### EMB-009

- **Statuss:** Atlikts (lēmums Claude/Nils).
- **Vieta:** `components/admin/UnifiedMileageIframe.tsx:20-34`
- **Scenārijs:** `srcDoc` ar inline CSS un ārēju `fonts.googleapis.com` linku; `sandbox="allow-same-origin"` (bez `allow-scripts`).
- **Risks:** Ārējais fontu piepraisījums no iframe dokumenta; ja kādreiz `buildUnifiedMileageTableHtml` iekļautu skriptus, tie netiktu palaisti (sandbox bez allow-scripts - labi).
- **Ieteikums:** Izmantot jau iebundētās `report-inter` fontus `srcDoc` vietā Google Fonts (mazāka CSP/starploku atkarība).
- **Lēmums:** Koda uzlabojums, nav partneru ietekmes.

---

### EMB-010

- **Statuss:** Daļēji 2. solī (`referrerPolicy="strict-origin-when-cross-origin"`); pilns akcepts atlikts (lēmums Claude/Nils).
- **Vieta:** `components/IrissYoutubePreview.tsx:26-32`, `components/about/AboutB41.tsx:46-51`
- **Scenārijs:** YouTube embed bez `sandbox`, plašs `allow`.
- **Risks:** Standarta trešās puses video iegulšana; uzticība google.com / youtube-nocookie.com.
- **Ieteikums:** `youtube-nocookie.com` jau lietots; opcional `loading=lazy` un privātuma teksts lapā.
- **Lēmums:** Akceptēt kā industrija standartu.

---

### EMB-011

- **Statuss:** Daļēji 2. solī (slēptajam iframe `title="Druka"`); šablona drošības pārskats atlikts (lēmums Claude/Nils).
- **Vieta:** `components/admin/iriss-autoparks-v2/PrintButton.tsx:46-61`
- **Scenārijs:** Slēpts `iframe` drukai, `src` uz admin A4 lapu ar `?print=1`, bez `sandbox`.
- **Risks:** Same-origin admin saturs ar pilnu JS - apzināts (drukāšanas `print()`). Slikti URL varētu izpildīt skriptus drukas kontekstā.
- **Ieteikums:** Pārliecināties, ka `?print=1` lapas nesatur lietotāja HTML; paliek tikai servera šabloni.
- **Lēmums:** Dokumentēt kā apzinātu same-origin drukas šablonu.

---

### EMB-012

- **Statuss:** Labots 2. solī (`detachOpener` pēc `writeHtml` / `navigate` / `openGeneratedFileUrl`).
- **Vieta:** `lib/admin-open-window.ts:28-29`, `84-85`, `115-116`
- **Scenārijs:** `openWindowSyncThen` / `openGeneratedHtmlDocument` / `openGeneratedFileUrl` atver logu **bez** `noopener`, lai pēc `await` iestatītu URL (iOS Safari).
- **Risks:** Atvērtajam logam ir `window.opener` uz admin lapu (tabnabbing), ja logs navigē uz trešās puses URL.
- **Ieteikums:** Pēc navigācijas uz gala URL izsaukt `popup.opener = null` (kā `PiedavajumsDetail.tsx:541`); saglabāt sinhrono atvēršanu.
- **Lēmums Claude/Nils:** Vai obligāti nullēt `opener` pēc `location.href` uzstādīšanas visos ceļos?

---

### EMB-013

- **Statuss:** Labots 2. solī (`detachOpener(w)` pēc satura / navigācijas).
- **Vieta:** `components/admin/ConsultationDetailWorkspace.tsx:449-456`, `components/admin/AdminDealerCheckDelivery.tsx:106-115`
- **Scenārijs:** `window.open("", "_blank")` pirms `await`, pēc tam `document.write` vai `location.href` - bez `noopener`.
- **Risks:** Tas pats kā EMB-012: iespējams `opener` uz admin līdz navigācijai.
- **Ieteikums:** Apvienot ar `admin-open-window` helperi un vienotu `opener = null` pēc satura ielādes.
- **Lēmums:** Sekot EMB-012.

---

### EMB-014

- **Statuss:** Labots 2. solī.
- **Vieta:** `components/admin/AdminOrderVinScanCard.tsx:372`, `components/admin/AdminQuickEvalDetail.tsx:204`, `components/admin/AdminCcVinPhotoProbeButton.tsx:142`
- **Scenārijs:** `window.open(url, "_blank")` vai named window `provin-vin-scan` bez `noopener,noreferrer`.
- **Risks:** Tabnabbing pret admin, ja ārējā VIN lapa ir ļaunprātīga.
- **Ieteikums:** Pievienot `noopener,noreferrer` kur sinhronā atvēršana to atļauj; named window gadījumā `opener = null` uzreiz pēc open.
- **Lēmums:** Zems risks (tikai admin, zināmi avoti) - tomēr labot rindkopa.

---

### EMB-015

- **Statuss:** Atlikts (lēmums Claude/Nils; `UnifiedMileageIframe` sandbox/fonts netiek mainīts).
- **Vieta:** `components/admin/AdminReportPreviewDialog.tsx:117-121`, `components/admin/AdminDealerRefundDialog.tsx:534-538`
- **Scenārijs:** `srcDoc` priekšskati ar `sandbox=""` (stingrākais režīms).
- **Risks:** Zems. E-pasta HTML priekšskatā `preview` nāk no servera - jāturpina sanitizēt ģenerēšanā.
- **Ieteikums:** Saglabāt šo paraugu citiem admin `srcDoc` iframe; pārbaudīt, ka servera preview HTML neiekļauj skriptus.
- **Lēmums:** Paraugs citiem (nav parāds, bet EMB-009/008 var pieskaņot).

---

### EMB-016

- **Statuss:** Atlikts (lēmums Claude/Nils).
- **Vieta:** (trūkums) visā lietotnē izņemot `public/vendor/pdfjs`
- **Scenārijs:** Nav `postMessage` / `addEventListener("message")` first-party kodā.
- **Risks:** Nav starplogu ziņu validācijas parāda, jo nav integrācijas. Ja nākotnē Stripe Elements / iframe partneri - vajadzēs origin allowlist.
- **Ieteikums:** Nākamajā embed solī: ja tiek ieviests `postMessage` (piem. partnera checkout widget), obligāta `event.origin` pārbaude un shēmas validācija.
- **Lēmums Claude/Nils:** Apstiprināt: šobrīd **neieviešam** postMessage bez spec.

---

### EMB-017

- **Statuss:** Atlikts (lēmums Claude/Nils).
- **Vieta:** `public/embed/provin-business.js:14-182`, `components/admin/AdminB2bPartnerEmbed.tsx:16-20`
- **Scenārijs:** Skripts IIFE, neeksportē `window.PROVIN`; globāla piesārņošana **nav**. Admin snippets vienmēr rāda `www.provin.lv` URL (ne preview env).
- **Risks:** Preview/staging testi no admin joprojām ved uz produkcijas skriptu (apzināts komentārā `:17-18`).
- **Ieteikums:** Ja kādreiz vajag staging embed, atsevišķs `data-origin` vai env-driven snippet ģenerēšana adminā.
- **Lēmums Claude/Nils:** Vai partneriem **vienmēr** tikai produkcijas `provin.lv` embed (pašreizējā politika)?

---

### EMB-018

- **Statuss:** Atlikts (lēmums Claude/Nils).
- **Vieta:** `components/b2b/B2bTurnstile.tsx:6-51`, `lib/csp.ts:51-67`
- **Scenārijs:** B2B login/quote ielādē Cloudflare Turnstile **skriptu** (ne iframe PROVIN pusē). CSP Report-Only atļauj `challenges.cloudflare.com`.
- **Risks:** Trešās puses JS partneru/B2B publiskajā lapaā; standarta bot aizsardzība.
- **Ieteikums:** Sekot CSP pārejai no Report-Only uz enforcing, lai Turnstile netiktu salauzts.
- **Lēmums:** Jau zināms CSP projekts (sk. `docs/audits-2026-10/darba-uzdevums.md` P9).

---

## Kas ir apzināti labi (ne parāds)

- Partnera klikšķa validācija: domēns, Referer, sludinājuma `https`, VIN lapas saturā (`app/b/p/[partnerId]/route.ts`).
- Embed skripta saite ar `noopener` un Shadow DOM izolāciju no partnera CSS.
- Clickjacking: `frame-ancestors 'self'` / admin HTML `none`.
- Stripe: Hosted Checkout (redirect), nav mūsu checkout iframe.
- Dubulta poga vienam hostam: `__provinBusiness` guards.

## Nākamais solis (ārpus šī PR)

- Lēmumi Claude/Nils par atlikušajiem EMB (sk. `it.todo` `lib/embed-iframe-audit.test.ts`).
- Fonts embed: PR #1744; CSP enforcing: atsevišķs darbs (P9).