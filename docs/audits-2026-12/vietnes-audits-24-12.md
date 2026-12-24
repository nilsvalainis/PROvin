# Vietnes audits 24.12.2026 (PROVIN.LV publiskās lapas)

Zars `feat/vietnes-audits-24-12`, bāze `feat/majaslapa-24-12` (PR #1941). Mērīts pret lokālu ražošanas būvi (`npm run e2e:build` + `e2e/support/stack.mjs`, izdomātas vērtības, ārējie pieprasījumi bloķēti), skatlogi 390, 768 un 1280 px. Lapas: sākumlapa LV/EN/RU/DE, BUJ, noteikumi, paldies, VIN pārbaude, VIN dekoderis, pakalpojumi un paraugi, par mums, blogs, partneriem, privātums, 404 un e-pastu saišu lapas (`/s`, `/p`, `/a`, `/b`, `/papildinajums`, `/klienta-atskaite`, `/izsoles-izvele`, `/apmaksa`) ar nederīgu tokenu.

Svarīgi: laiki ir lokāli (bez tīkla), tāpēc ticami ir svari, pieprasījumu skaits un izkārtojuma lēcieni, nevis milisekundes.

## Mērījumi (pirms labojumiem; labojumi svaru nemaina)

| Lapa | Pieprasījumi | Pārsūtīts (gzip) | JS | CLS | Garie uzdevumi |
|---|---|---|---|---|---|
| Sākumlapa 390 | 44 | 696 KB | 338 KB | 0,002 | 0-2, kopā līdz 15 ms virs 50 ms |
| Sākumlapa 1280 | 41 | 779 KB | 308 KB | 0,020 | 0-2, līdz 51 ms |
| BUJ 390 | 44 | 706 KB | 325 KB | 0,000 | 0 |
| Pakalpojumi 390 | 49 | 756 KB | 355 KB | 0,000 | 1 (5 ms) |
| Par mums 390 | 43 | 682 KB | 317 KB | 0,000 | 0 |
| Noteikumi 390 | 42 | 673 KB | 309 KB | 0,000 | 0 |

Horizontāla ritināšana nevienā skatlogā nav. Lielākie resursi sākumlapā: fona tekstūra 104 KB (telefons) un 235 KB (dators), Inter latin 48 KB, latin-ext 85 KB, cyrillic 19 KB, lapas skripts 42 KB. Konsolē tikai `/_vercel/*` 404 (tie pastāv tikai Vercel, lokāli nav).

Pārbaudīts un kārtībā: title (22-62 rakstzīmes) un description (73-151) visās lapās; canonical un 4 valodu hreflang + x-default (gan `<head>`, gan sitemap); `lang` atribūts; viens H1 (izņemot iekšējo `/view`); OG/Twitter; JSON-LD parsējas (WebSite, Organization, ItemList ar cenām 99,99 un 24,99, FAQPage, BreadcrumbList); sitemap 46 adreses, visas 200; robots.txt; nav mirušu iekšējo saišu; lv/en/ru/de ziņojumu atslēgas sakrīt; formu laukiem ir nosaukumi, kļūdām `role="alert"`, `aria-invalid` un `aria-describedby`; tastatūras secība loģiska, ir «Uz saturu», fokuss redzams visur.

## LABOTS (izskats un teksti nemainās)

Pierādījums: 12 ekrānuzņēmumi (6 lapas x 390/1280) pirms un pēc ir pikseļu ziņā identiski; axe pārbaude pēc labojumiem; jauni uzvedības testi `e2e/public-a11y.spec.ts`.

| Nr | Ko redz klients | Pierādījums | Labojums |
|---|---|---|---|
| L1 | Ekrāna lasītājs VIN laukam sākumlapā («Pārbaudīt bez maksas») un `/vin-dekoders` nolasa «LV VIN kods vai numurzīme Pārbaudīt bez maksas →». Pogas teksts ir laukā nosaukumā. | axe + accessible name, `components/vin-decoder/VinDecoderTool.tsx` (label ietver pogu) | `aria-label` laukam |
| L2 | Valodas pogai datorā nosaukums bija «Valoda», redzamais «LV» nosaukumā nav (WCAG 2.5.3), tāpēc balss vadība «nospied LV» nestrādā. Visās publiskajās lapās datorā. | axe `label-content-name-mismatch`, `components/HeaderClient.tsx:91` | nosaukums «Valoda: LV» |
| L3 | BUJ: 11 neiezīmēti apgabali (`region`), ekrāna lasītājā neatšķirami. | axe `landmark-unique`, `components/FaqPageT1.tsx:59` | apgabals nosaukts ar savu jautājumu (`aria-labelledby`) |
| L4 | Pakalpojumi: `article` ar lomu `tabpanel` nav atļauts, palīgtehnoloģijas var neatpazīt paneli. | axe `aria-allowed-role`, `components/services/ServicesCatalog.tsx:178` | `div` (CSS lieto klasi, ne tagu) |
| L5 | Paraugu atskaišu saitēm redzamais «PDF» nebija nosaukumā. | axe, `ServicesCatalog.tsx:234` | nosaukumā pievienots «PDF» |
| L6 | EN, RU un DE sākumlapā atsauksmes ir latviešu klientu citāti bez `lang`: ekrāna lasītājs tos lasa angļu/krievu/vācu izrunā. | `components/home/v6/HomeReviewsV6.tsx` | `lang="lv"` uz citātu, ja lapas valoda nav LV |

## PILTUVE (3. punkts)

Esošais stāvoklis bāzes zarā (`e21cb9a`): četri soļi jau tiek skaitīti, bet ar pašu dienas skaitītāju (`lib/order-steps*.ts`, `/api/order-steps`), nevis Vercel notikumiem, un adminā statistikas lapā ir kartīte `AdminOrderStepsCard` ar šo un iepriekšējo nedēļu. Vercel jau sūta tikai `blog_view`, `sample_report_click`, VIN dekodera CTA un riska ceļveža notikumus, nevienu no četriem soļiem. Tāpēc **jaunus Vercel notikumus nepievienoju** (dublētu skaitītāju, un pasūtīšanas plūsmā būtu otrs ierakstīšanas ceļš). Pievienots tikai trūkstošais: kartītē pie katra soļa tagad ir **daļa (%) no iepriekšējā soļa**, abām nedēļām (`stepShares` ar testiem). Lēmums Nilam: A2 zemāk.

## NELABOTS: maina izskatu vai klienta tekstu (A/B ar ieteikumu)

| Nr | Ko redz klients | Pierādījums | A | B | Ieteikums |
|---|---|---|---|---|---|
| A1 | Sīkais teksts uz tumša fona ir par blāvu: kājenes virsraksti «Kontakti» u.c. (11 px) #71717b uz #030304 = 4,27:1 (vajag 4,5); 11 px birkas 4,04:1 (sākumlapas BUJ numuri); «Numurzīme» pārslēdzējs 3,52:1; «MĒRĶIS» 4,26:1. 23 mezgli visās lapās. | axe `color-contrast`, kopsavilkums skripts | toni nedaudz gaišāki (#7c7c86 dod 4,99:1 uz #030304 un 4,73:1 uz #0b0c10; «Numurzīme» pārslēdzējam vajag gaišāku toni vai tumšāku fonu), praktiski nemanāmi | atstāt | A |
| A2 | Piltuves kartīte: skaitļi un % jau ir; Vercel notikumi nav. Vercel pielāgotie notikumi (`track`) prasa maksas plānu, un pašu skaitītājs ir precīzāks (viens solis vienā apmeklējumā). | `lib/order-steps*.ts` | atstāt pašu skaitītāju (ieteikums) | papildus sūtīt 4 notikumus uz Vercel | A |
| A3 | Telefonā mazi pieskārienu mērķi (WCAG 2.5.8 vajag 24 px): «Lasīt visu» 60x13, kājenes saites 20 px augstas, «Iesūtīt sludinājumu →» 22 px, noteikumu saites DE 768 px 19,5 px. | axe `target-size`, mērījums `getBoundingClientRect` | vertikāls polsterējums +6 px (lapa garāka ~0,3 %) | atstāt | A |
| A4 | Pakalpojumu cenu joslā `tablist` satur saites (ielogošanās ikona): `aria-required-children`. | axe, `ServicesCatalog.tsx:123-146` | ikonu saites ārpus `tablist` (izkārtojuma pārbūve) | atstāt | A, bet ar makeru |
| A5 | E-pastā saite `/apmaksa/{token}` ar nederīgu vai beigušos tokenu rāda tikai neformatētu tekstu «Saite nav derīga.» (bez lapas, valodas, saites uz vietni). | `app/apmaksa/[token]/route.ts:20-48`, atbilde `text/plain` | maza lapa LV/EN ar pogu uz pasūtīšanu | atstāt | A |
| A6 | `/par-mums` video priekšskatījums tiek ielādēts no `i.ytimg.com` (YouTube) pirms sīkdatņu piekrišanas, trešās puses pieprasījums. | `components/about/AboutB41.tsx:73` | priekšskatījumu glabāt `public/` (izskats tāds pats) | atstāt | A |
| A7 | Inter `cyrillic` fonts (19 KB, augsta prioritāte) tiek priekšielādēts arī LV, EN, DE lapās, kur nav kirilicas. | `<link rel="preload">` x3 sākumlapā, `components/RootHtml.tsx:11` | atsevišķs fonta komplekts RU, pārējiem latin + latin-ext (kirilica ielādējas tikai pēc vajadzības) | atstāt | A, ar RU pārbaudi |
| A8 | Fona tekstūras PNG 104 KB (telefons) un 235 KB (dators). Bezzudumu WebP ir lielāks (109/259 KB), palete -12 % bet maina rastra tonējumu. | sharp salīdzinājums | tikai ar zudumiem (rada joslas gradientā, nevēlams) | atstāt | B |
| A9 | EN, RU, DE sākumlapā bloga kartītes un blogs ir tikai latviski. | ekrāna teksts `/ru`, `/de` | tulkot virsrakstus vai paslēpt bloku citās valodās | atzīmēt tikai `lang="lv"` | Nila lēmums |
| A10 | 404 lapas atbild ar statusu 404, bet `robots` meta saka `index, follow`. Meklētājam statuss ir noteicošs, bez kaitējuma. | `/lv/neeksiste` | pievienot `noindex` | atstāt | B |
| A11 | Teksta lauku fokuss sākumlapā ir tikai 1 px apmales krāsas maiņa uz #5c9dff (iztur 2.4.7, vāja redzamība). | `components/home/v6/hero-v6.module.css:274` | 2 px gredzens | atstāt | A |
| A12 | `/par-mums` teksts «Kas ir IRISS» sākumā ir #424243 (2,05:1), kamēr to neizgaismo ritināšana; ar `prefers-reduced-motion` jāpārbauda, vai teksts uzreiz pilnā krāsā. | axe 79 mezgli | pārbaudīt un labot | atstāt | pārbaudīt |

Piezīme: `FAQPage` strukturētie dati vairs neveido rich results komerciālām vietnēm (Google, 2023). Neskādē, bet arī nedod redzamu efektu. `priceRange` ir «24,99 €-99,99 €», Google parasti rāda formātu «24.99-99.99 EUR»; nemainīju.

## NAV PĀRBAUDĪTS

- Reāli tīkla laiki, LCP un INP uz www.provin.lv un Vercel kešs (pret www neko nelaidu).
- RU un DE iekšējās lapas (pārbaudītas tikai sākumlapas četrās valodās; ziņojumu atslēgu paritāte pārbaudīta visām).
- E-pastu saišu lapas ar derīgiem tokeniem (vajag īstus datus); pārbaudīti tikai nederīgu tokenu stāvokļi.
- Reālā ekrāna lasītāja izruna; pārbaudīti nosaukumi un lomas ar axe un Playwright.
- Maksājuma plūsma pret īsto Stripe (e2e ar viltotu Stripe ir zaļš).
