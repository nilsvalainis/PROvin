# Klienta tīkla noturība (AUDITS)

Datums: 2026-12-04. **1. solis:** inventārs. **2. solis (PR #1711):** `lib/client-fetch-timeout.ts` (20 s noklusējums, `timeout` / `network` / `abort`), integrācija P1/P2 plūsmās.

| Implementēts | Detalizēti |
|--------------|------------|
| Kopīgais palīgs | `clientFetchWithTimeout`, `CLIENT_FETCH_LONG_TIMEOUT_MS` (60 s), `adminOrderAutomationFetch`, `irissLongClientFetch` |
| P1 checkout | `OrderForm`, `ProvinSelectSection`, B2B pack/topup, business/client-link, `OrderUpsellPayButton` (`finally`) |
| P1 admin workspace | `fetchCanonicalWorkspace` un PATCH `admin-workspace-persist-client.ts` |
| P1 admin automātika | `OrderDetailWorkspace` admin API, `generateAdminAiText` |
| P2 | VIN dekoders, Autoparks `ap2-save` / Serviss / Iegade, IRISS loģistika + Aivars chat |
| Atlikušais parāds | `CLIENT_NET_KNOWN_DEBT_COUNT = 4` (`lib/client-network-resilience-audit.test.ts` it.todo) |

Konteksts: lēns vai īslaicīgi pazudušs mobilais internets publiskajā lapā, pasūtījuma plūsmā, PRO admin un IRISS.

## Metodoloģija

Automātiska skenēšana: `fetch(` izsaukumi mapē `components/` (494 rindas), +/- 20 rindas kontekstā meklēti `AbortController` / `signal`, `try/catch`, `void fetch` (fire-and-forget). Papildus rokas pārbaude kritiskajām plūsmām.

| Rādītājs | Vērtība |
|---------|--------|
| `fetch` komponentēs | 494 |
| Fire-and-forget (`void fetch`) | 68 |
| Ar abort/timeout tuvumā | 9 |
| Bez abort un bez catch (await) | 157 |
| Ar try/catch tuvumā | 346 |

Kritēriji (katram izsaukumam, kur iespējams):

1. Ielādes stāvoklis un pogas bloķēšana pret dubultklikšu.
2. Timeout / `AbortController` (nekarājas bezgalīgi).
3. Neveiksme: skaidra LV kļūda un iespēja atkārtot.
4. Unmount / navigācija prom: atcelts pieprasījums, nav sacensības (meklēšanā).
5. Neglabāti formas dati pie tīkla kļūdas vai atsvaidzināšanas.
6. Stripe checkout pāradresācija, ja tīkls pazūd pusceļā.

Smagums: **P1** (nauda / datu zudums / bezgalīgs busy), **P2** (slikta pieredze, daļēji risinājumi), **P3** (labojams vēlāk).

## Esošie palīgi (labā prakse)

| Palīgs | Vieta | Kas jau ir |
|--------|-------|------------|
| `clientFetchWithTimeout` | `lib/client-fetch-timeout.ts` | Kopīgs termiņš, `ClientFetchResult` |
| `requestCompanyVerify` | `lib/b2b-company-verify-client.ts` | Timeout, abort, LV kļūdas, `runCompanyVerifyPanelAction` vienmēr noņem busy |
| `enqueueWorkspacePersist` | `lib/admin-workspace-persist-queue.ts` | Rindas serializācija pa `sessionId` |
| `persistWorkspaceState` | `lib/admin-workspace-persist-client.ts` | `keepalive` navigācijai, `WORKSPACE_SAVE_FAILED_LABEL` |
| `readIrissLocalBackup` / `writeIrissLocalBackup` | `lib/iriss-order-save-status.ts` | Piedāvājuma redaktora lokālais backup |
| `followStripeCheckoutUrl` | `lib/meta-pixel.ts` | Pāradresācija uz Stripe sesijas URL |
| Admin meklēšana | `components/admin/AdminGlobalSearch.tsx:154-185` | Debounce 300 ms, abort, `alive` flags |
| VIN dekoders | `components/vin-decoder/VinDecoderTool.tsx:203-234` | `reqId` sacensību aizsardzība |
| MINI CSDD lookup | `components/pricing/ProvinPricingHero.tsx:280-296` | Abort + timeout uz vienam lookup |

## Galvenais inventārs (tabula)

| Komponente `fails:rinda` | Problēma | Smagums | Ieteikums |
|--------------------------|----------|---------|-----------|
| `components/OrderForm.tsx:254` | `/api/checkout` bez timeout/abort; tikai `catch` ar `te("network")`; forma nekas netiek glabāts pārlūkā | P1 | Kopīgs checkout fetch ar termiņu (30-45 s); `sessionStorage` melnraksts; disabled `loading` jau ir |
| `components/OrderForm.tsx:224` | Operatora `/api/operator-order` tāpat bez termiņa | P2 | Tas pats helperis kā checkout |
| `components/OrderUpsellPayButton.tsx:60` | Upsell fetch bez timeout; veiksmīgā redirect gadījumā `busy` paliek true (lapa aiziet prom, bet mobilajā lēnā Stripe vari atgriezties uz busy) | P2 | Timeout + `finally` busy; pēc `followStripeCheckoutUrl` optional `busy` reset |
| `components/home/ProvinSelectSection.tsx:133` | PROVIN SELECT checkout identisks OrderForm (nav timeout, nav melnraksta) | P1 | Kopīga `submitPublicCheckout()` |
| `components/pricing/ProvinPricingHero.tsx:247` | Test-pricing checkout fetch bez abort (tikai `setLoading` finally) | P2 | Tas pats timeout slānis kā mini lookup |
| `components/business-link/BusinessLinkForm.tsx:71` | Biznesa saites checkout bez timeout | P2 | Kopīgs publiskais helperis |
| `components/client-link/ClientLinkForm.tsx:65` | Klienta saites checkout bez timeout | P2 | Kopīgs publiskais helperis |
| `components/home/HomeRiskAuditGuide.tsx:145` | `listing-peek` bez abort (lēns 3G) | P3 | AbortController uz unmount + timeout |
| `components/vin-decoder/VinDecoderTool.tsx:218` | Servera fetch bez timeout (ir `reqId` sacensībai) | P2 | Timeout ar LV `labels.plateError` |
| `components/vin-decoder/VinDecoderTool.tsx:212` | Kļūdas telemetrijas `void fetch` (OK) | P3 | Atstāt; nav UI |
| `components/blog/BlogComments.tsx:32` | Komentāru ielāde bez abort pie ātras navigācijas | P3 | Abort uz `slug` maiņu |
| `components/blog/BlogComments.tsx:52` | Iesniegšana: pārbaudīt loading/disable (rokas) | P3 | Poga disabled kamēr `loading` |
| `components/b2b/B2bPartnerLogin.tsx:52` | Login fetch bez timeout | P2 | 20 s timeout + LV kļūda |
| `components/b2b/B2bPartnerPackPicker.tsx:72` | Partner checkout Stripe bez timeout | P1 | Kopīgs checkout helperis |
| `components/b2b/B2bPartnerTopupDialog.tsx:62` | Top-up checkout bez timeout | P1 | Kopīgs checkout helperis |
| `components/b2b/B2bPartnerBulkVin.tsx:173` | Ilgi bulk API bez kopīga timeout | P2 | Progress + abort pogā "Atcelt" |
| `components/b2b/B2bPartnerWalletHome.tsx:359` | Wallet purchase bez timeout | P2 | Timeout + atkārtot |
| `components/iriss-offer-public/IrissOfferPublicActions.tsx:61` | Klienta piedāvājuma atbilde bez timeout | P2 | Timeout; pogas busy |
| `components/iriss-piedavajumi/PdClientActions.tsx:306` | PD atbilde bez timeout | P2 | Timeout; busy |
| `lib/admin-workspace-persist-client.ts:166` | GET workspace bez timeout | P2 | Termiņš + retry 1x |
| `lib/admin-workspace-persist-client.ts:260` | PATCH workspace bez timeout (ir `keepalive`) | P1 | Timeout; saglabāt rindā un rādīt `WORKSPACE_SAVE_FAILED_LABEL` |
| `components/admin/OrderDetailWorkspace.tsx` | Desmitiem fetch (33+ rindas): gandrīz nekur nav client timeout | P1 | Pakāpeniski uz kopīgu admin fetch slāni; prioritāte AI/automātikas pogām |
| `components/admin/LoginForm.tsx:1` | Admin login (skatīt fails) bez timeout | P2 | 20 s timeout |
| `components/admin/AdminGlobalSearch.tsx:154` | Labs paraugs (abort + debounce) | - | Referencēt citiem |
| `components/admin/useDealerDataJobControls.ts:99` | Dīlera datu polls bez kopīga timeout | P2 | Abort uz `sessionId` maiņu |
| `components/admin/IrissPasutijumsEditor.tsx:1547` | Pasūtījuma saglabāšana: daudzi await fetch bez termiņa; ir `sessionStorage` handoff | P1 | Timeout uz PATCH; saglabāt autosave statusu |
| `components/admin/IrissPasutijumsEditor.tsx:939` | `read-listing` var karāties mobilajā | P2 | Abort + timeout, LV ziņa |
| `components/admin/iriss-piedavajumi/PiedavajumsDetail.tsx:423` | **Labi:** `localStorage` backup pirms servera saglabāšanas | - | Paplašināt uz citiem PD laukiem |
| `components/admin/iriss-piedavajumi/PiedavajumsDetail.tsx:347` | PATCH bez timeout | P2 | Timeout + backup jau palīdz refresh |
| `components/admin/IrissOrderRoom.tsx:1068` | Room sync fetch bez timeout | P2 | Abort uz room unmount |
| `components/admin/IrissPasutijumiListClient.tsx:474` | Drag-reorder: secīgi GET+PATCH bez timeout | P2 | Vienots timeout; rollback UI |
| `components/admin/iriss-logistika/IrissLogistikaClient.tsx:261` | Loģistikas kartes daudzie fetch (11+) bez timeout | P1 | Kopīgs `irissLogisticsFetch` ar 25-30 s |
| `components/admin/iriss-logistika/IrissLogistikaCargoPlan.tsx:1283` | Plāna saglabāšana: daļēji `.catch(() => null)` | P2 | LV kļūda, ne klusā null |
| `components/admin/iriss-logistika/IrissLogistikaNewPurchase.tsx:153` | Jauns pirkums POST bez timeout | P2 | Busy + timeout |
| `components/admin/iriss-autoparks-v2/AutoparksV2Iegade.tsx:212` | Failu augšupielāde `.catch(() => null)` | P2 | Rādīt kļūdu un "Mēģini vēlreiz" |
| `components/admin/iriss-autoparks-v2/AutoparksV2Serviss.tsx:50` | GET `.catch(null)` bez lietotāja ziņas | P2 | Kļūdas stāvoklis panelī |
| `components/admin/iriss-autoparks-v2/AutoparksV2List.tsx:342` | Jauna auto izveide bez timeout | P2 | Timeout |
| `components/admin/IrissMobileMenuHome.tsx:52` | `void fetch` badge/cargo (fire-and-forget) | P3 | **Lēmums Claude/Nils:** vai rādīt offline banner |
| `components/admin/IrissKomandaAivaramChat.tsx:355` | Waybill API virkne bez timeout (mobilais Aivars) | P1 | Timeout + atkārtot; prioritāte lauka darbam |
| `components/admin/IrissWaybillMobileForm.tsx` | (sk. saistīto chat) Pavadzīmes mobilā | P1 | Skat. `docs/iriss-audits/atradumi.md` UX + tīkls |
| `components/admin/mobile/AdminMobileVinCameraSheet.tsx:124` | OCR fetch ar abort (labi) | - | Paraugs admin mobile |
| `components/admin/useOrderPresence.ts:23` | Presence `void fetch` | P3 | Pieņemami; nav kritiski |
| `components/b2b-demo/B2bDemoOrdersClient.tsx:73` | Demo pasūtījumi bez timeout | P3 | Demo vide - zemāka prioritāte |

## Stripe checkout īpaši

| Solis | Uzvedība | Risks |
|-------|----------|-------|
| POST `/api/checkout` (un varianti) | `OrderForm`, `ProvinSelectSection`, B2B, pricing | Pēc veiksmīga JSON `followStripeCheckoutUrl` uzreiz maina `window.location.href` (`lib/meta-pixel.ts:218`) |
| Tīkls pazūd pēc 200, pirms redirect | Lietotājs paliek ar aizpildītu formu; `loading` false `finally` | P1 ja timeout nav - bezgalīgs busy |
| Tīkls pazūd uz Stripe lapas | Ārpus PROVIN kodbāzes | Dokumentēt BUJ: atkārtot pasūtījumu / pārbaudīt e-pastu |
| Upsell `OrderUpsellPayButton` | Tikai `.catch` atbrīvo busy | Karājošs fetch = busy bezgalīgi (P2) |

## Formu datu saglabāšana

| Plūsma | Mekanisms | Tīkla atsvaidzināšana |
|--------|-----------|----------------------|
| PRO admin order workspace | Server PATCH + localStorage hidratācija (`admin-workspace-persist-client`) | Daļēji aizsargāts; GET/PATCH bez timeout |
| IRISS pasūtījums | `sessionStorage` handoff (`IrissPasutijumsEditor`) | Daļēji |
| IRISS piedāvājums (PD) | `localStorage` backup (`PiedavajumsDetail`) | Labi pret refresh |
| Publisks pasūtījums | Nav melnraksta | **P1** datu zudums refresh |
| Autoparks v2 | Galvenokārt servera saglabāšana | Kļūdas bieži klusas (`.catch(null)`) |

## Kopīgie ieteikumi (2. solis, ārpus šī PR)

1. Jauns `lib/client-fetch.ts`: `timeoutMs`, `signal`, vienotas LV kļūdas (`Tīkla kļūda. Mēģini vēlreiz.`), optional retry tikai idempotents GET.
2. Checkout: viena funkcija visām publiskajām plūsmām + sessionStorage melnraksts.
3. Admin/ IRISS: pakāpeniska migrācija, sākot no PATCH workspace un IRISS loģistikas.
4. UX lēmumi (fire-and-forget badge u.c.) - skat. `it.todo` failā `lib/client-network-resilience-audit.test.ts`.

## Tests un parāds

- `CLIENT_NET_KNOWN_DEBT_COUNT = 4` (`lib/client-network-resilience-audit.test.ts`).
- `lib/client-fetch-timeout.test.ts` - vienības testi palīgam.
- Detalizēti B2B company verify testi jau `lib/b2b-company-verify-client.test.ts`; workspace persist `lib/admin-workspace-persist-reliability.test.ts`.

## Nav šī audita tvērumā

- Servera pusē timeout (API routes, relay).
- PDF ģenerēšana, īstie Stripe/Dropbox/CSDD izsaukumi.
- Pilnā 494 rindu tabula (atkārtojas); paplašināšana pēc prioritātes P1 saraksta.