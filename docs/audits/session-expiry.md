# Sesijas beigas un tīkla pārtraukums

Datums: 2026-12-04. **1. solis:** audits un parāds. **2. solis (PR #1732):** drošie UX labojumi bez sesiju ilgumu, auth loģikas un izskata maiņas.

## 2. solis - izlabots

- `lib/safe-internal-return-path.ts` - drošs `?next=` (noraida `//`, `https://`, u.c.).
- `lib/session-expiry-client.ts` - `SESSION_EXPIRED_MESSAGE_LV`, workspace/Iriss/demo/partner palīgfunkcijas.
- PRO workspace / IRISS: 401 nerāda «Saglabāts»; sesijas teksts; autosave **neatkārto** 401/403.
- B2B partneris: 401 → `router.replace` uz `/partneriem?next=…`; login lasa `next`; tīkla un 401 atšķirtība `catch`.
- B2B demo: SSR `requireB2bDemoPageActor(ceļš)` ar `next`; klienta fetch rāda LV kļūdu (t.sk. sesija); login pēc `next`.
- **Nav darīts (lēmums Claude/Nils):** SE-002 globāla admin pāradresācija, SE-010, SE-021; SE-007 logout bez `next` atstāts apzināti.

Atlikušais parāds: `SESSION_EXPIRY_KNOWN_DEBT_COUNT` (13 `it.todo`) failā `lib/session-expiry-audit.test.ts`.

## Mērķis

Pārbaudīt, ko lietotājs redz, ja:

- sesija beidzas darbības vidū (`401` / `403`);
- pazūd internets (`fetch` / XHR `TypeError`, status `0`);
- viena cilne izlogojas, otra turpina darbu;
- pēc atkārtotas ielogošanās jāatgriežas tajā pašā lapā (`next` / iekšējs ceļš).

Tvērums: **PRO admin** (`/admin`), **IRISS** (admin zarā), **B2B partneris** (`/partneriem`), **B2B demo** (`/b2b-demo`).

## Sesiju ilgumi (fakti, bez UI taimeriem)

| Konteeksts | Mekanisms | Derīgums / dīkstāve |
|------------|-----------|---------------------|
| PRO admin (parole) | `provin_admin_session` | JWT `exp` 7 dienas; sīkdatnes `maxAge` 7 d. (`lib/admin-auth.ts:25-25`, `237-246`) |
| PRO admin (Google) | tā pati sīkdatne + Blob stāvoklis | 30 d. bez aktivitātes (`ADMIN_GOOGLE_SESSION_IDLE_MS`, `lib/admin-google-session-live.ts:8`); `lastSeen` atjaunošana līdz 1x/h (`lib/admin-google-sessions.ts:37`) |
| IRISS darbinieks | `provin_staff_session` | Sīkdatne līdz 12 h; servera ieraksts idle 2 h (`lib/staff-session-token.ts:18-21`, `lib/staff-store.ts`) |
| B2B partneris | `provin_b2b_partner` | 7 dienas (`lib/b2b-partner-server-session.ts:8`) |
| B2B demo | atsevišķa demo sesija | 7 dienas (`lib/b2b-demo-session-token.ts:6`) |

Nav neviena admin / partner / demo UI elementa, kas rādītu atpakaļskaiti vai brīdinātu pirms sesijas beigām.

## Klienta `fetch` / API inventārs (kopsavilkums)

| Apgabals | Aptuvenais apjoms | Autentifikācija | Kā apstrādā 401 |
|---------|-------------------|-----------------|------------------|
| PRO pasūtījuma darba zona | `OrderDetailWorkspace.tsx` + `lib/admin-workspace-persist-client.ts` | `credentials: "include"` uz `/api/admin/order-draft` | Kļūda `http_401`, UI «Nav saglabāts», bez pāradresācijas |
| PRO admin ~200 komponenti ar `fetch("/api/admin/...")` | Dažādi | Middleware + route `getAdminSession()` vai staff sadaļu karte | **Nav** kopīga klienta slāņa; daļa rāda LV tekstu, daļa klusi |
| IRISS pasūtījumi / piedāvājumi | `IrissPasutijumsEditor.tsx`, `PiedavajumsDetail.tsx`, loģistika, sludinājumi, u.c. | Staff/admin API ceļi pēc `decideAdminApiAccess` | 401 bieži kā «Kļūda 401» + autosave atkārtošana |
| B2B partneris | `B2bPartnerHome`, `WalletHome`, `RawData`, `PackPicker`, `BulkVin`, `Archive`, `Requisites`, u.c. | `/api/partner/*` | Daļēji: 401 → `/partneriem`; daudz vietu apvieno 401 ar tīkla kļūdu |
| B2B demo | `B2bDemoOrdersClient`, `SettingsForm`, `AuctionStub`, `UsersPanel`, `LoginForm` | `/api/b2b-demo/*` | Servera lapas `redirect` uz login; klienta fetch bieži klusi vai vispārīga kļūda |

Pilns saraksts nav iekļauts (simtiem izsaukumu); 2. solī prioritāte - kopīgs `fetch` wrapperis vai hooks pa produktu.

---

## Atradumi

### SE-001 - Admin lapu navigācija bez sesijas: drošs `next`

- **Fails:rinda:** `middleware.ts:104-113`, `app/admin/login/page.tsx:21-24`, `lib/admin-auth.ts:157-161`
- **Scenārijs:** Lietotājs atver `/admin/orders/cs_test` bez sīkdatnes.
- **Uzvedība:** `307` uz `/admin/login?next=%2Fadmin%2Forders%2F...`. `next` tiek pieņemts tikai, ja sākas ar `/admin` un nav `/admin/login`.
- **Risks:** Zems (laba prakse).
- **Ieteikums:** Saglabāt kā etalonu partner/demo `next` parametram 2. solī.

### SE-002 - Admin: API `401` atvērtā lapā nepāradresē uz login

- **Fails:rinda:** `lib/admin-workspace-persist-client.ts:260-292`, `components/admin/OrderDetailWorkspace.tsx:1769-1788`, lielākā daļa `components/admin/**/*.tsx` ar `fetch`
- **Scenārijs:** Operators rediģē pasūtījumu; sesijas sīkdatne beidzas; autosave vai ✨ POST atgriež `401`.
- **Uzvedība:** Lapa paliek atvērta; darba zona rāda «Nav saglabāts!» / kļūdu; **nav** automātiskas pāradresācijas uz `/admin/login?next=...`.
- **Risks:** Augsts - operators domā, ka saglabā, vai atkārto darbu nesaprotami.
- **Ieteikums (2. solis):** Kopīgs `onAdminApiResponse(res)` - pie `401` modāls «Sesija beigusies» + `location.href` uz login ar `next`; lokālais melnraksts paliek (`commitWorkspaceLocalNow` jau palīdz PRO).

### SE-003 - PRO workspace autosave: `401` nerāda «Saglabāts» (pareizi)

- **Fails:rinda:** `lib/admin-workspace-persist-client.ts:281-292`, `330-342`, `components/admin/OrderDetailWorkspace.tsx:1786-1795`
- **Scenārijs:** PATCH `/api/admin/order-draft` atgriež `401`.
- **Uzvedība:** `http_401` ir «hard failure»; statuss `error`, virsraksts «Nav saglabāts!»; teksts paliek pārlūkā.
- **Risks:** Zems maldināšanai par saglabāšanu; augsts, ja nav login ceļa (sk. SE-002).
- **Ieteikums:** Pievienot skaidru LV tekstu «Sesija beigusies - pieslēdzies vēlreiz» blakus «Nav saglabāts!».

### SE-004 - IRISS pasūtījums: `401` autosave atkārto līdz 8 reizēm

- **Fails:rinda:** `components/admin/IrissPasutijumsEditor.tsx:588-592`, `640-649`, `lib/iriss-order-save-status.ts:30-35`
- **Scenārijs:** Darbinieka `provin_staff_session` beidzas (idle 2 h) atvērtā pasūtījuma redaktorā.
- **Uzvedība:** Kļūda «Kļūda 401 - unauthorized»; `irissAutosaveShouldRetry` to uzskata par atkārtojamu (nav konflikts / empty).
- **Risks:** Vidējs - lieki PATCH, mulsinošs sarkanais statuss bez login soļa.
- **Ieteikums:** `401`/`403` noņemt no retry; uzreiz rādīt «Sesija beigusies» un pāradresēt (ar `next`).

### SE-005 - IRISS pasūtījums: tīkls vs serveris atšķirts (labi)

- **Fails:rinda:** `components/admin/IrissPasutijumsEditor.tsx:164-165`, `602-605`, `791-800`, `lib/iriss-order-save-status.ts:21-22`
- **Scenārijs:** Offline vai `Failed to fetch`.
- **Uzvedība:** `navigator.onLine` + teksts «Nav interneta - saglabāsies vēlāk» vai «Tīkla kļūda: ...»; atkārtošana ar backoff.
- **Risks:** Zems.
- **Ieteikums:** Reizināt šo modeli B2B demo sarakstam (SE-012).

### SE-006 - IRISS darbinieks vs PRO admin: atsevišķas sīkdatnes un API karte

- **Fails:rinda:** `lib/staff-auth.ts:78-87`, `lib/staff-roles.ts:430-445`, `middleware.ts:85-91`
- **Scenārijs:** Darbinieks ar `pasutijumi` tiesību; PRO `/admin/orders` lapa nav pieejama (forbidden), bet `/api/admin/iriss-pasutijumi/*` strādā.
- **Uzvedība:** Middleware `decideAdminApiAccess` atļauj tikai sadaļu API; staff nevar izsaukt `getAdminSession()`-only maršrutus (piem. `/api/admin/order-draft`).
- **Risks:** Zems (pēc dizaina); jāņem vērā dokumentācijā operatoriem.
- **Ieteikums:** 2. solī - staff 401 copy atšķirībā no PRO admin.

### SE-007 - Admin logout: `next` netiek saglabāts

- **Fails:rinda:** `components/admin/AdminSidebar.tsx:424-426`, `components/admin/IrissStaffAppShell.tsx:82-84`, `app/api/admin/logout/route.ts:9-19`
- **Scenārijs:** Pēc «Iziet» operators vēlas atgriezties uz to pašu pasūtījumu.
- **Uzvedība:** Pāradresācija uz `/admin/login` **bez** `next`; logout noņem gan admin, gan staff sīkdatni.
- **Risks:** Zems (apzināta iziešana).
- **Ieteikums:** Nav obligāti mainīt; ja prasa UX - logout no konteksta lapas ar `?next=`.

### SE-008 - Vairākas cilnes: izlogojoties vienā, otra turpina līdz nākamajam API

- **Fails:rinda:** `app/api/admin/logout/route.ts:10-18`, `lib/admin-workspace-persist-client.ts:63-71` (citu cilņu konflikti)
- **Scenārijs:** Cilnē A «Iziet»; cilnē B vēl redzams pasūtījums un autosave.
- **Uzvedība:** B invalidā sesijā saņem `401` vai `403`; nav `storage` / `BroadcastChannel` logout sinhronizācijas.
- **Risks:** Vidējs - iespējams zaudēt nesaglabātās izmaiņas, ja operators nesaprot 401.
- **Ieteikums (2. solis):** Pēc veiksmīga logout `localStorage` signāls vai `BroadcastChannel` «session_revoked» visās cilnēs.

### SE-009 - Admin login: tīkla kļūda atsevišķi (labi)

- **Fails:rinda:** `components/admin/LoginForm.tsx:54-55`
- **Scenārijs:** `POST /api/admin/login` met `TypeError`.
- **Uzvedība:** «Tīkla kļūda»; ievadītie lauki paliek.
- **Risks:** Zems.
- **Ieteikums:** Etalons partner/demo formām.

### SE-010 - Admin AI: `401` teksts bez pāradresācijas

- **Fails:rinda:** `lib/admin-ai-client-errors.ts:20`, `117-118`
- **Uzvedība:** «Nav admin piekļuves - pārlogojies admin panelī».
- **Risks:** Vidējs - teksts ir, bet operators paliek lapā.
- **Ieteikums (lēmums Claude/Nils):** Vai pietiek ar tekstu, vai obligāta poga «Pieteikties» ar `next`.

### SE-011 - B2B partneris: `401` → `/partneriem` bez paskaidrojuma un bez `next`

- **Fails:rinda:** `components/b2b/B2bPartnerHome.tsx:125-127`, `265-267`, `B2bPartnerWalletHome.tsx:376-378`, `B2bPartnerRawData.tsx:41-43`
- **Scenārijs:** Sesija beidzas VIN pasūtījuma formā.
- **Uzvedība:** `router.replace("/partneriem")`; forma un ievade pazūd; pēc login partneris nonāk kontā, **ne** atpakaļ formā.
- **Risks:** Augsts B2B plūsmai.
- **Ieteikums (2. solis):** `?next=` uz iekšēju `/partneriem/...` ceļu; flash ziņa «Sesija beigusies»; **lēmums Claude/Nils:** vai rādīt modālu pirms replace.

### SE-012 - B2B partneris: daudz fetch bez `401` atšķirības no tīkla kļūdas

- **Fails:rinda:** `components/b2b/B2bPartnerBulkVin.tsx:185-187`, `223-225`, `components/b2b/B2bPartnerArchive.tsx:131-134`, `B2bPartnerRequisites.tsx:111-119`
- **Scenārijs:** `401` bulk pārbaudē vai arhīvā.
- **Uzvedība:** Rāda `payNetwork` / `profileSaveError` vai klusi atstāj vecos datus.
- **Risks:** Augsts - izskatās kā «internets», ne sesija.
- **Ieteikums:** Kopīga `handlePartnerApi(res)` kā SE-011.

### SE-013 - B2B partneris: login bez atgriešanās URL

- **Fails:rinda:** `components/b2b/B2bPartnerLogin.tsx:73-73`
- **Scenārijs:** Neielogots lietotājs atvēris deep link uz `/partneriem/...`.
- **Uzvedība:** Veiksmīga login vienmēr `router.push("/partneriem/konts")`.
- **Risks:** Vidējs.
- **Ieteikums:** `next` parametrs līdzīgi admin (tikai `/partneriem` prefiks).

### SE-014 - B2B demo: servera SSR `redirect` uz login bez `next`

- **Fails:rinda:** `lib/b2b-demo-page.ts:9-9`, `app/b2b-demo/login/page.tsx` (nav `searchParams next`)
- **Scenārijs:** Demo sesija beigusies uz `/b2b-demo/pasutijumi/new`.
- **Uzvedība:** `redirect` uz `/b2b-demo/login`; pēc login vienmēr `/b2b-demo/pasutijumi` (`B2bDemoLoginForm.tsx:42`).
- **Risks:** Vidējs demo klientiem.
- **Ieteikums:** `next` tikai zem `/b2b-demo`.

### SE-015 - B2B demo: klienta fetch ignorē `401` (pasūtījumu saraksts)

- **Fails:rinda:** `components/b2b-demo/B2bDemoOrdersClient.tsx:68-78`
- **Scenārijs:** Saraksta ielāde pēc sesijas beigām.
- **Uzvedība:** Ja `!res.ok`, dati netiek atjaunoti; **nav** kļūdas ziņas; lietotājs redz novecojušu SSR sarakstu.
- **Risks:** Vidējs.
- **Ieteikums:** `401` → `window.location` uz login ar `next`; citām kļūdām - LV banners.

### SE-016 - B2B demo: saglabāšana `401` vs tīkls (daļēji labi)

- **Fails:rinda:** `components/b2b-demo/B2bDemoSettingsForm.tsx:38-45`, `B2bDemoOrdersClient.tsx:267-275`
- **Scenārijs:** PATCH settings vai pasūtījums bez sesijas.
- **Uzvedība:** Servera `error` (piem. «Nepieciešama pieteikšanās.» no `lib/b2b-demo-api.ts:10`) vs catch «Tīkla kļūda.».
- **Risks:** Vidējs - teksts ir, bet nav login CTA.
- **Ieteikums:** Vienota `401` apstrāde kā SE-014.

### SE-017 - B2B demo izsoles stub: kļūdas bez sesijas/tīkla šķirtnes

- **Fails:rinda:** `components/b2b-demo/B2bDemoAuctionStub.tsx:13-41`
- **Scenārijs:** `refresh`/`save` ar beigušos sesiju.
- **Uzvedība:** `refresh` klusi neizdodas; `save` rāda vispārīgu kļūdu.
- **Risks:** Zems (iekšējais demo).
- **Ieteikums:** Minimāli - `401` → login.

### SE-018 - Dealer Check / VIN skenēšana: skaidrs LV `401` (labi, bez login)

- **Fails:rinda:** `components/admin/AdminDealerCheckPage.tsx:90-100`, `234-235`, `AdminVinScanPanel.tsx` (grep «Nav admin sesijas»)
- **Scenārijs:** Sesija beigusies pārbaudes formā.
- **Uzvedība:** «Nav admin sesijas» / «Ielādē lapu no jauna» - **ne** automātiska pāradresācija.
- **Risks:** Vidējs - atkarīgs no SE-002 politikas.
- **Ieteikums:** Saskaņot ar kopējo admin `401` handleri.

### SE-019 - `sendBeacon` client-event: beigusī sesija klusi (204)

- **Fails:rinda:** `app/api/admin/order-draft/client-event/route.ts:35-36`
- **Scenārijs:** Telemetrija par nesaglabātām izmaiņām pēc logout.
- **Uzvedība:** `204` bez ķermeņa - apzināti nerada kļūdu pārlūkā.
- **Risks:** Zems (tikai žurnāls).
- **Ieteikums:** Nav mainīt.

### SE-020 - Partnera sesijas termiņš vs paroles maiņa

- **Fails:rinda:** `lib/b2b-partner-server-session.ts:15-33`, `80-80`
- **Scenārijs:** Partneris maina paroli citā ierīcē; vecā sīkdatne vēl līdz `exp`.
- **Uzvedība:** Ja `pv` nesakrīt, serveris atmet sesiju (`401`).
- **Risks:** Zems, bet mulsinoši bez SE-011/012 teksta.
- **Ieteikums:** LV ziņa «Parole nomainīta - pieslēdzies vēlreiz» pie invalid `pv`.

### SE-021 - Staff TOTP challenge derīgums 5 min

- **Fails:rinda:** `lib/staff-auth.ts:197-197`
- **Scenārijs:** Login forma ar `challenge`, lietotājs kavējas >5 min.
- **Uzvedība:** `401` «Nepareizs 2FA kods» (neprecīzs iemesls).
- **Risks:** Zems.
- **Ieteikums (lēmums Claude/Nils):** Atsevišķs teksts «2FA solis novecojis - sāc no jauna».

### SE-022 - PRO: lokālais darba zonas melnraksts pēc servera kļūdas (labi)

- **Fails:rinda:** `components/admin/OrderDetailWorkspace.tsx:1749-1750`, `1770-1771`, `lib/admin-workspace-persist-client.ts:44-45`
- **Scenārijs:** Jebkura persist kļūda, ieskaitot `401`.
- **Uzvedība:** `commitWorkspaceLocalNow`; lietotājam teikts, ka teksts paliek pārlūkā.
- **Risks:** Zems datu zaudējumam.
- **Ieteikums:** Saglabāt; login pēc SE-002 ar `next`.

---

## Nākamie soļi (pēc 2. solī)

1. Admin kopīgs 401/redirect slānis (SE-002, SE-010).
2. Staff TOTP novecojuma teksts (SE-021).
3. Papildu manuāla pārbaude: divas cilnes, staff idle 2 h.

## Atsauce testiem

Katram `SE-xxx` atbilst `it.todo` failā `lib/session-expiry-audit.test.ts` un konstante `SESSION_EXPIRY_KNOWN_DEBT_COUNT`.