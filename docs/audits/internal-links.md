# Iekšējo saišu un navigācijas integritātes audits

Datums: 2025-12-04 (1. solis audits; 2. solis - drošie labojumi LNK-001-005, LNK-010).

**Parāds (2. solis):** `INTERNAL_LINKS_KNOWN_DEBT_COUNT` **15 → 9** (`lib/internal-links-audit.test.ts`).

Metode: salīdzināti `app/**` `page.tsx` maršruti ar galveno navigāciju (`Footer`, `lib/site-rail-sections.ts`), admin izvēlni (`AdminSidebar`, `lib/admin-menu-catalog.ts`, `lib/admin-global-search.ts`, `lib/iriss-mobile-menu.ts`), `INDEXABLE_PUBLIC_PATHS` / `lib/seo-sitemap.ts`, kā arī izlases pārbaude `href` / `Link` / `router.push` / e-pastu veidnēs.

Leģenda: **Salauzts** = navigācija vai saturs ved uz maršrutu, kas nav `app/` lapā un nav dokumentēts redirect/rewrite. **Parāds** = darbojas (redirect/rewrite), bet nav konsekventi vai grūti atklājams.

---

## Kopsavilkums

| Kategorija | Novērtējums |
|------------|-------------|
| Galvenā publiskā navigācija + admin izvēlne | Visi statiski href atbilst `app/` lapām (sk. `lib/internal-links-audit.test.ts`) |
| Sitemap vs maršruti | `INDEXABLE_PUBLIC_PATHS` sakrīt ar `app/[locale]/…/page.tsx` |
| E-pasta absolūtie URL | Klientu AUDITS CTA centralizēts (`publicAuditsPlanCtaUrl`); atlikuši citi šabloni (LNK-014) |
| Apzināti bāreņi | Dažas admin lapas bez izvēlnes; `/vin-dekoders` ārpus kājenes |

---

## Atradumi

### LNK-001 · Labots (2. solis)

- **Fails:rinda:** `lib/public-audits-cta-url.ts`, `lib/messages/shared-blocks.ts`
- **Mērķis:** `https://provin.lv`
- **Kāpēc:** Apex hosts bez `www` un bez `/{locale}`; producē papildu 308 ķēdi, neatšķiras no `lib/dealer-send-message.ts` (`https://www.provin.lv/lv?plan=audits`).
- **Ieteikums:** Vienota konstante ar `getPublicSiteOrigin()` + noklusējuma locale vai `?plan=audits`.

### LNK-002 · Labots (2. solis)

- **Fails:rinda:** `lib/email/html-templates.ts` (operatora atmaksas HTML)
- **Mērķis:** `emailButton("https://provin.lv", …)`
- **Kāpēc:** Klienta HTML e-pastā poga ved uz apex, nevis kanonisko lapu.
- **Ieteikums:** Lietot `DEALER_NO_DATA_AUDIT_CTA_URL` pēc LNK-001 labojuma vai `block.audits_cta` šablonu.

### LNK-003 · Labots (2. solis)

- **Fails:rinda:** `lib/admin-whatsapp-messages.ts`, `lib/dealer-send-message.ts`
- **Mērķis:** `Pasūtīt: https://provin.lv` (fallback teksts)
- **Kāpēc:** Dublē LNK-001; apiet `shared-blocks` un e-pasta šablonus.
- **Ieteikums:** Importēt kopīgo CTA URL; saglabāt vienu avotu WA un e-pastam.

### LNK-004 · Labots (2. solis, locale no konteksta)

- **Fails:rinda:** `lib/business-link-legal.ts`, `components/business-link/BusinessLinkForm.tsx`
- **Mērķis:** `/lv/lietosanas-noteikumi`, `/lv/privatuma-politika`
- **Kāpēc:** Lapa `/b/[token]` nav zem `[locale]`; saites vienmēr latviešu juridiskajām lapām, arī ja partnera konteksts ir EN/DE/RU.
- **Ieteikums:** Noteikt valodu no `businessLink` ieraksta vai rādīt relatīvas saites ar `next-intl` wrapperi. **lēmums Claude/Nils:** vai `/b/` vienmēr LV juridiski.

### LNK-005 · Labots (2. solis)

- **Fails:rinda:** `components/business-link/BusinessPartnerLinkPage.tsx`
- **Mērķis:** tāpat `/lv/…` noteikumi
- **Kāpēc:** Kā LNK-004 partnera zīmola Business lapā.
- **Ieteikums:** Kā LNK-004.

### LNK-006

- **Fails:rinda:** `components/admin/AdminSidebar.tsx:67-68`, `app/admin/(dashboard)/konsultacijas/page.tsx`
- **Mērķis:** `/admin/konsultacijas`
- **Kāpēc:** Maršruts eksistē; komentārs izvēlnē apzināti paslēpts; iekšējo linku ārpus tiešām darba plūsmām maz.
- **Ieteikums:** Atstāt slēptu vai atjaunot izvēlnes ierakstu. **lēmums Claude/Nils**

### LNK-007

- **Fails:rinda:** `lib/iriss-mobile-menu.ts:51-52`, `app/admin/iriss/atskaite/page.tsx`
- **Mērķis:** `/admin/iriss/atskaite`
- **Kāpēc:** Lapa ir; izvēlnē paslēpta; pieejama caur admin globālo meklēšanu (`admin-global-search.ts:91`).
- **Ieteikums:** Atgūt mobilās izvēlnes ierakstu vai dokumentēt kā tikai meklēšanai. **lēmums Claude/Nils**

### LNK-008

- **Fails:rinda:** `app/admin/(dashboard)/statistika/page.tsx:190`, `app/admin/(dashboard)/pretrunu-statistika/page.tsx`
- **Mērķis:** `/admin/pretrunu-statistika`
- **Kāpēc:** Nav `AdminSidebar` grupā; tikai saite no WEB statistikas un nedēļas cron e-pasta (`app/api/cron/contradiction-feedback-weekly/route.ts:28`).
- **Ieteikums:** Pievienot WEB grupai vai atstāt kā dziļo saiti. **lēmums Claude/Nils**

### LNK-009

- **Fails:rinda:** `components/Footer.tsx:96-103`, `app/[locale]/vin-dekoders/page.tsx`
- **Mērķis:** `/vin-dekoders`
- **Kāpēc:** Indeksējams (`INDEXABLE_PUBLIC_PATHS`), bet nav kājenes/sliežu navigācijā; iekšējie SEO linki (`VinCheckArticle`, u.c.) ved uz lapu.
- **Ieteikums:** Pievienot kājenē vai apzināti turēt tikai SEO iekšsaitēm. **lēmums Claude/Nils**

### LNK-010 · Labots (2. solis)

- **Fails:rinda:** `lib/admin-global-search.ts`
- **Mērķis:** (trūkst) `/admin/izsolu-arhivs`, `/admin/b2b-demo`
- **Kāpēc:** `AdminSidebar` un `proMenuCatalog` satur šīs sadaļas; globālā meklēšana tās neatrod.
- **Ieteikums:** Papildināt `ADMIN_SEARCH_SECTIONS` ar tiem pašiem href kā izvēlnē.

### LNK-011

- **Fails:rinda:** `lib/admin-menu-catalog.ts:188`, `app/admin/(dashboard)/dilera-dati/page.tsx:11`
- **Mērķis:** `/admin/dilera-dati`
- **Kāpēc:** Nav atsevišķas lapas - servera `redirect` uz `/admin/vin-scan` ar parametriem; izvēlnes href tehniski der, bet grūti grāmatvedībai/analītikai atdalīt.
- **Ieteikums:** Izvēlnē likt tiešu `/admin/vin-scan` vai saglabāt alias ar komentāru. **lēmums Claude/Nils**

### LNK-012

- **Fails:rinda:** `app/[locale]/partneriem/konts/pakas/page.tsx`
- **Mērķis:** `/partneriem/konts/pakas`
- **Kāpēc:** `redirect` uz `/partneriem/konts`; repozitorijā nav iekšēju linku uz `pakas` (meklēšana tukša).
- **Ieteikums:** Noņemt page vai atjaunot B2B konta navigāciju uz pakām. **lēmums Claude/Nils**

### LNK-013

- **Fails:rinda:** `app/[locale]/pasutit/page.tsx`, `components/admin/AdminUnpaidOrdersPanel.tsx:373`
- **Mērķis:** `/pasutit`, `/lv/pasutit`
- **Kāpēc:** Publiska lapa pāradresē uz `/{locale}#home-hero`; admin komentāros joprojām minēts `/lv/pasutit` kā iekšējais operators.
- **Ieteikums:** Dokumentēt kā alias; operatora UI lietot kanonisko sākumlapas fragmentu.

### LNK-014

- **Fails:rinda:** `lib/messages/__snapshots__/template-parity.test.ts.snap` (vairākas rindas), `lib/email/html-templates.ts`
- **Mērķis:** jaukti `https://provin.lv` un `https://www.provin.lv/lv`
- **Kāpēc:** E-pastos un plain-text blokos nav viena kanoniskā formāta; GSC jau izseko apex redirectus.
- **Ieteikums:** Centralizēt absolūtos URL caur `getPublicSiteOrigin()` visos klienta šablounos.

### LNK-015

- **Fails:rinda:** `components/business-link/BusinessLinkForm.tsx:4`, `components/business-link/BusinessPartnerLinkPage.tsx:4`
- **Mērķis:** `next/link` nevis `@/i18n/navigation`
- **Kāpēc:** `/b/` maršruts ārpus `[locale]` layout; relatīvās saites bez locale prefiksa, izņemot cieti `/lv/…` (LNK-004).
- **Ieteikums:** Apzināts dizains; ja `/b/` iegūst valodu, pāriet uz `Link` no next-intl. **lēmums Claude/Nils**

---

## Middleware / rewrite (nav kļūdas)

Šie publiskie ceļi **nav** atsevišķi `app/[locale]/…/page.tsx`, bet ir apzināti:

| Publisks URL | Faktiskā lapa |
|--------------|----------------|
| `/{locale}/izvele/{token}` | `app/izsoles-izvele/[locale]/[token]/page.tsx` |
| `/{locale}/atskaite/{token}` | `app/klienta-atskaite/[locale]/[token]/page.tsx` |
| `/faq`, `/samples`, … | `next.config.ts` redirect uz `/{locale}/…` |

---

## Automatizācija

- `lib/internal-links-audit.ts` - maršrutu un navigācijas salīdzināšana.
- `lib/internal-links-audit.test.ts` - zaļš tests izvēlnei; `INTERNAL_LINKS_KNOWN_DEBT_COUNT` un `it.todo` katram LNK-*.

---

## Nākamais solis (3. fāze)

Prioritāte: LNK-014 (pārējie e-pasta absolūtie URL, piem. `listing_peek` sūtīšanā), tad biznesa lēmumi LNK-006, LNK-007, LNK-008, LNK-009, LNK-011, LNK-012, LNK-015.