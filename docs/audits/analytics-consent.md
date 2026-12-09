# Analītikas, konversiju un sīkdatņu piekrišanas audits (PROVIN publiskā vietne)

**Datums:** 2025-12-04  
**Apjoms:** 1. solis - tikai audits, bez produkta izmaiņām. Koda pārbaude un inventārs repozitorijā; bez reāla tīkla izsaukumu pret Google/Meta/TikTok/Vercel.  
**IRISS:** publiskās piedāvājumu / auto koplietošanas lapas `app/p/`, `app/a/` izmanto atsevišķu `<html>` bez `RootHtml` analītikas; admin IRISS ir zem `/admin/iriss`.

---

## 1. Skriptu un notikumu inventārs

| Avots | Kur ielādējas | Piekrišana / režīms | Notikumi / mērķis |
|--------|----------------|---------------------|-------------------|
| **Google tag (gtag.js)** | `components/ConsentAwareAnalytics.tsx` (publiskais `RootHtml`) | Consent Mode v2 **ADVANCED**: `components/RootHtml.tsx` + `lib/google-consent.ts` default `denied`, atjaunina `components/CookieConsent.tsx` | GA4 (`NEXT_PUBLIC_GA_MEASUREMENT_ID`), Google Ads konteiners `AW-18517313147` (`lib/google-ads.ts`), lapas skati, konversija `event` + `conversion` |
| **Google Ads pirkuma konversija** | `components/GoogleAdsPurchaseConversion.tsx` uz `/paldies` | Šauj, ja ir gtag; Consent Mode nosaka sīkdatnes / modelēšanu | `gtag('event','conversion', { value EUR, transaction_id })`, dedupe `sessionStorage` prefikss `provin_gads_purchase_` |
| **Meta Pixel (pārlūks)** | `components/MetaPixel.tsx` caur `ConsentAwareAnalytics` | Tikai ja `localStorage` reklāmas kategorija (`ads`) | `PageView`, `ViewContent`, `Lead`, `InitiateCheckout`, `Purchase` (`lib/meta-pixel.ts`) |
| **Meta CAPI** | `lib/meta-capi.ts`, checkout API un `app/api/webhooks/stripe/route.ts` | Tikai ja `provin_consent` / `provin_attr` / `meta_c` metadata | `InitiateCheckout`, `Purchase` (hash e-pasts/tālrunis serverī) |
| **TikTok Pixel** | Inline SDK `components/ConsentAwareAnalytics.tsx` | Tikai ja `ads` piekrišana | `ttq.page()` pēc `ttq.load`; nav atsevišķu pirkuma notikumu kodā |
| **Vercel Analytics** | `@vercel/analytics/react` `ConsentAwareAnalytics` | **Nav** sasaistīts ar sīkdatņu joslu | Agregēti pageview; custom: `blog_view`, `risk_guide_*`, `sample_report_click` |
| **Vercel Speed Insights** | `@vercel/speed-insights/next` `ConsentAwareAnalytics` | **Nav** sasaistīts ar joslu | Core Web Vitals |
| **Iekšējais ad-visit** | `lib/ad-visit-client.ts` → `POST /api/ad-visit` | Pēc reklāmas piekrišanas, viens ieraksts uz cilni (`provin_ad_visit_done`) | Kanāls/kampaņa/term (bez personas datiem) |
| **UTM / attribūcija** | `lib/ad-attribution.ts`, `components/CookieConsent.tsx` | `provin_attr` sīkdatne tikai ar `ads`; Stripe `metadata.attr` checkoutā | UTM, gclid, fbclid, ttclid, landing |
| **VIN dekodera CTA uzskaite** | `POST /api/vin-dekoders/event` | Nav trešo pušu; bez VIN ķermenī | `cta` + `src` (iekšēja statistika) |
| **Sīkdatņu UI** | `components/CookieConsent.tsx`, tikai `app/[locale]/layout.tsx` | Divas kategorijas: `analytics`, `ads` (`lib/cookie-consent.ts`) | `applyGtagConsent`, `applyMetaConsent`, `provin_consent` HTTP sīkdatne |

**Apjoma slēdzis (admin / sensitīvas lapas):** `lib/analytics-public-scope.ts` - nav analītikas `/admin`, `/api`, `/b2b-demo`, `/lv/demo`, klienta atskaites ceļi, izsoļu arhīvs, `demo.provin.lv`.

**CSP (atbalsts, ne pārvaldība):** `lib/csp.ts` Report-Only atļauj googletagmanager, facebook, tiktok, vercel.

---

## 2. Pārbaudes kopsavilkums

| Joma | Secinājums |
|------|------------|
| Ielāde pirms piekrišanas | gtag.js ielādējas ar default `denied` (ADVANCED). Meta/TikTok SDK netiek ielādēts bez `ads`. **Vercel Analytics / Speed Insights un daļa custom `track()` iet bez piekrišanas.** |
| Consent Mode | Implementēts `lib/google-consent.ts` (default, update, `ads_data_redaction`, `url_passthrough`). |
| Piekrišanas atsaukšana | Atteikums izdzēš `provin_attr` un atjaunina signālus, bet **nav UI atkārtoti atvērt joslu**. |
| Pirkuma konversija | Google/Meta pārlūkā: `sessionStorage` dedupe uz `transaction_id`. Meta CAPI: webhook vienreiz uz sesiju. **Jauna cilne `/paldies` var atkārtot pārlūka Purchase.** |
| EUR / centi | `checkoutAmountCentsToEur` (`lib/google-ads.ts`), pārbaude ar apmaksātu Stripe sesiju (`lib/google-ads-purchase-value.ts`). |
| PII notikumos | Meta pārlūkā bez e-pasta/VIN. CAPI hash. URL `session_id` noņem `/paldies` pirms pikseļiem (`lib/thanks-session.ts`). UTM landing var saturēt query (`land`). |
| Admin izsekošana | Ceļš `/admin` izslēgts; `/admin` layout bez `consentModeDefaults`. |
| UTM līdz pasūtījumam | Pēc `ads` piekrišanas → `provin_attr` → `stripeAttributionMetadataFromRequest` checkout API. |
| Notikumu nosaukumi | Konsekventi platformās; starp platformām atšķiras (gtag `conversion` vs Meta `Purchase` vs Vercel `snake_case`). |

---

## 3. Atradumi

| ID | Vieta | Apraksts | Risks | Ieteikums |
|----|-------|----------|-------|-----------|
| AN-001 | `components/ConsentAwareAnalytics.tsx:90-91` | Vercel `Analytics` un `SpeedInsights` montējas visiem publiskā apjoma apmeklējumiem bez `CookieConsent` pārbaudes. | Juridisks (ePrivacy / Vercel sīkdatnes politika) | **Lēmums Claude/Nils:** vai Vercel rīki ir „striktā nepieciešamie” vai jāieslēdz tikai pēc analītikas piekrišanas / DPA. |
| AN-002 | `components/blog/BlogViewTracker.tsx:25`, `components/home/HomeRiskAuditGuide.tsx:25-27`, `lib/sample-report-click-client.ts:9` | `track()` no `@vercel/analytics` bez consent gate. | Juridisks / datu precizīte (mārketinga piltuve bez izvēles) | Saistīt ar AN-001 vai noņemt custom notikumus līdz piekrišanai. |
| AN-003 | `components/ConsentAwareAnalytics.tsx:94-100`, `components/RootHtml.tsx:47-50`, `lib/google-consent.ts:37-48` | gtag.js un GA/Ads config ielādējas pirms lietotāja klikšķa; noklusējums `denied` + `wait_for_update:500`. | Juridisks (ADVANCED režīms - apzināts produkta lēmums) | **Lēmums Claude/Nils:** dokumentēt privātuma politikā ADVANCED + `url_passthrough`; pārskatīt, ja PTAC prasa BASIC. |
| AN-004 | `app/s/layout.tsx:22`, `app/b/layout.tsx:22`, `components/RootHtml.tsx:61-65` | Klienta / BUSINESS saīsņu izkārtojumi: `RootHtml` **bez** `consentModeDefaults` un **bez** `CookieConsent`, bet `ConsentAwareAnalytics` darbojas (`/s/*`, `/b/*` nav `analytics-public-scope` izņēmumā). | Juridisks (augsts) | Pievienot joslu un Consent Mode stub šiem izkārtojumiem vai izslēgt trešās puses skriptus kā `klienta-atskaite`. |
| AN-005 | `lib/analytics-public.ts:43-48` | TikTok Pixel ID noklusējums `D8CKFMRC77UA4F3IGKA0`, ja nav `NEXT_PUBLIC_TIKTOK_PIXEL_ID` (izņēmums `0`). | Datu precizīte / mārketinga (nevēlamas vidēs) | **Lēmums Claude/Nils:** noklusējumu noņemt; tikai eksplicīts env Production. |
| AN-006 | `components/ConsentAwareAnalytics.tsx:105-112` | TikTok SDK iekšpusē ir `grantConsent`/`revokeConsent`, bet kods sauc tikai `ttq.load` + `ttq.page` (ielāde jau aiz `ads` gate). | Juridisks (zems, ja gate paliek) | Pēc AN-004 labojuma: izsaukt `ttq.grantConsent()` pie piekrišanas un `revokeConsent` pie atteikuma. |
| AN-007 | `components/CookieConsent.tsx:97-165` | Pēc „Nepieciešamās” / „Piekrist” josla pazūd; nav saites „Pārvaldīt sīkdatnes” privātuma politikā vai kājenē. | Juridisks (GDPR/ePrivacy atsaukšana) | Pievienot UI (piem. kājene / privātums) kas atver to pašu paneli un ļauj mainīt `analytics`/`ads`. |
| AN-008 | `lib/analytics-public-scope.test.ts:14`, `components/b2b/*` (Meta `trackMetaLead`) | B2B partneru konta ceļi (`/lv/partneriem/konts/*`) skaitās „publiski” analītikai. | Operacionāls / privātums | **Lēmums Claude/Nils:** vai partneru darbvieta jāizslēdz no pikseļiem kā admin. |
| AN-009 | `components/MetaPurchaseConversion.tsx:19-49`, `lib/meta-capi.ts:480-511`, `app/api/webhooks/stripe/route.ts:103-105` | Meta `Purchase` gan pārlūkā, gan CAPI ar `event_id` = Stripe sesijas id. | Datu precizīte (dedupe atkarīgs no Meta) | Uzturēt `event_id` sinhronizāciju; monitorēt Events Manager dublikātus. |
| AN-010 | `components/MetaPurchaseConversion.tsx:23-28`, `components/GoogleAdsPurchaseConversion.tsx:24-31` | Dedupe tikai `sessionStorage` (uz cilni). Jauna cilne ar derīgu `provin_thanks_session` var atkārtot pārlūka konversiju. | Datu precizīte (pārspīlēti pirkumi) | Apsvērt `localStorage` ar to pašu atslēgu kā Google, vai paļauties tikai uz CAPI/Google server-side modeli. |
| AN-011 | `components/GoogleAdsPurchaseConversion.tsx:15-16`, `lib/google-ads.ts:78-93` | Google Ads konversija mēģina šaut arī bez reklāmas piekrišanas (Consent Mode cookieless / modelēšana). | Juridisks / mārketinga | **Lēmums Claude/Nils:** vai konversiju šaut tikai ja `ads === true`. |
| AN-012 | `lib/ad-attribution.ts:123-124`, `lib/ad-attribution.ts:426-431` | `land` saglabā `pathname + query` (līdz 500 zīmēm) Stripe `attr` / `attr_land_*`. | Privātums (ja URL parametros kādreiz nonāk VIN/e-pasts) | Checkoutā validēt/sāņot `land`; aizliegt sensitīvus query atslēgas. |
| AN-013 | `app/[locale]/paldies/page.tsx:84-87` | Lapā redzams pilns Stripe `session_id` (nav analytics, bet atvērta saite). | Privātums (zems) | Apsvērt parādīt tikai maskētu id klientam. |
| AN-014 | `app/p/layout.tsx:22`, `app/a/layout.tsx:22` | IRISS publiskās lapas bez Vercel/GA/Meta/TikTok. | Informācija (pozitīvi) | Saglabāt atsevišķu apvalku; dokumentēt privātuma politikā. |
| AN-015 | `lib/analytics-public-scope.ts:9-22`, `app/admin/layout.tsx:55` | Admin un sensitīvie ceļi izslēgti no `ConsentAwareAnalytics`. | Informācija (pozitīvi) | Pārbaudīt jaunus tokenized ceļus (kā AN-004). |
| AN-016 | `lib/google-ads.ts:8-9`, `lib/google-ads-purchase-value.ts:14-16` | Pirkuma `value` = Stripe `amount_total` centi / 100, `currency: "EUR"`. | Informācija (pozitīvi) | Regression testi jau `lib/google-ads.test.ts`. |
| AN-017 | `lib/meta-capi.ts:139-147`, `lib/meta-pixel.ts:148-159` | Pārlūka notikumi bez VIN/e-pasta; CAPI lieto SHA-256 hash. | Informācija (pozitīvi) | Nepievienot VIN/e-pastu gtag/fbq parametros. |
| AN-018 | `lib/ad-visit-client.ts:5-18`, `components/CookieConsent.tsx:90-94` | `ad-visit` tikai pēc piekrišanas, vienu reizi uz sesiju. | Informācija (pozitīvi) | - |
| AN-019 | Visa koda bāze (sk. inventāru) | Dažādi nosaukumi: Vercel `risk_guide_view`, Meta `Lead`, gtag `conversion`, iekšējais `cta_audit`. | Operacionāls (atskaites) | Uzturēt iekšēju kartējumu mārketinga atskaitēm (nav jāvienāda platformās). |
| AN-020 | `components/ConsentAwareAnalytics.tsx:17-25`, `52` | Mainīgais `gaAllowed` faktiski lasa `ads`, ne `analytics` (Meta/TikTok). | Koda uzturēba | Pārdēvēt (`adsAllowed`); komentāros skaidrot split analytics/ads. |

---

## 4. IRISS publiskās lapas (īsumā)

- **`/p/*`**, **`/a/*`:** atsevišķs HTML, bez PROVIN analītikas komponentēm (AN-014).  
- **`/admin/iriss/*`:** admin apjoms, analītika izslēgta (AN-015).  
- Sociālie TikTok URL `components/IrissSocialIcons.tsx` nav reklāmas pikselis.

---

## 5. Implementācijas statuss (2. solis, PR #1728)

| ID | Statuss | Komentārs |
|----|---------|-----------|
| AN-004 | **Salabots** | `/s/*`, `/b/*` izslēgti `lib/analytics-public-scope.ts` - `ConsentAwareAnalytics` nemontējas (bez jaunas joslas). |
| AN-006 | **Salabots** | `lib/tiktok-consent.ts`, `CookieConsent`, `ttq.grantConsent()` ielādē; `revokeConsent` pie atteikuma. |
| AN-010 | **Salabots** | `lib/browser-purchase-dedupe.ts` + `localStorage` TTL 7 d. Google/Meta pārlūka konversijām. |
| AN-012 | **Salabots** | `buildAttributionLandingUrl` noņem sensitīvus query no `land`. |
| AN-013 | **Salabots** | `maskThanksCheckoutSessionId` uz `/paldies`. |
| AN-020 | **Salabots** | `adsAllowed` / `readAdsPixelAllowed` `ConsentAwareAnalytics`. |
| AN-001, AN-002, AN-003, AN-005, AN-008, AN-011 | Atvērts | **Lēmums Claude/Nils** - `it.todo` testos. |
| AN-007, AN-009 | Atvērts | UI atkārtotai piekrišanai; Meta dedupe monitorings. |

`ANALYTICS_CONSENT_KNOWN_DEBT_COUNT = 8` (`lib/analytics-consent-audit.test.ts`).

## 6. Nākamie soļi

1. Juridiski lēmumi: AN-001, AN-002, AN-003, AN-005, AN-008, AN-011.  
2. AN-007 (pārvaldīt sīkdatnes UI), AN-009 (Events Manager uzraudzība).

---

## 7. Verifikācija šajā solī

- Nav veikta pārlūka / production tīkla analīze.  
- Nav mainīti reklāmu kontu ID vai konversiju etiķetes.  
- Nav Stripe/Meta/Google API izsaukumu.