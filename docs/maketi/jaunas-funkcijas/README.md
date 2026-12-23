# Jaunas funkcijas - 5 maketi

Tikai maketi, lietotnes kods nav mainīts. Atvērt `index.html` (viens fails, bez tīkla). Augšā izvēlas stāvokli, saules / mēness poga maina gaišo un tumšo režīmu. «Jautājumi» savāc atbildes, piemēram, «1A 2A 3A 4A 5A».
Visi klienti, auto un VIN ir izdomāti. Auto bildes vietā ir vienkāršs zīmējums.

![Ekrāni](ekrani-390.webp)

| Nr. | Jautājums | A (ieteicams) | B |
| --- | --- | --- | --- |
| 1 | Kad dīlera datu parasti nav? | Dīlera paketi nevar izvēlēties | Var, ja atzīmē rūtiņu |
| 2 | Kas ir saraksta augšā? | Ar avansu, tad ilgākais klusums | Tie, kam ir jauni auto |
| 3 | Pagājušas 48 stundas, izvēles nav | Atgādinājums Nilam, atmaksu apstiprina viņš | Nauda aiziet automātiski |
| 4 | Cena klientam | Viena summa, «Aptuveni 17 900 €» | No - līdz, «17 500 - 18 500 €» |
| 5 | Pasūtījums ir «Gaida» | Izpildes termiņš turpina skaitīties | Termiņš apstājas |

Apjoms: S - līdz 10 failiem, M - 10 līdz 25 faili, L - vairāk par 25 (vispirms novērtējums). Tas ir novērtējums pēc koda apskates.

## 1. Dīlera dati tikai tur, kur tie mēdz būt

- **Problēma:** klients samaksā par datiem, kuru šim auto parasti nav, un pēc tam gaida naudu atpakaļ.
- **Kā strādā:** pēc VIN vai numurzīmes dīlera pakete kļūst bāla ar rindu «Šim auto dīlera datu parasti nav» un paliek izvēlēts PROVIN audits. Variantā B pakete ir aktīva, bet vajag atzīmi. BMW 2019 paliek kā tagad.
- **Kur kodā:** `lib/dealer-data-availability.ts` (`dealerCheckoutPrecheck`), `components/pricing/ProvinPricingHero.tsx`, `components/home/v6/HeroOrderCardV6.tsx`, servera pārbaude pirms apmaksas. Numurzīmei `dealerCheckoutPrecheck` tagad neko neatgriež, tāpēc marka un gads jāņem no CSDD atbildes. Rindu «CSDD reģistrā: ...» šajā zarā un #1924 neatradu, tā jāpievieno.
- **Apjoms:** M.
- **Risks:** prognoze var kļūdīties, un A variantā zaudējam pirkumu, kuram dati būtu bijuši. Ja klients jau bija izvēlējies dīlera datus, izvēle pāriet no 24,99 € uz 99,99 €, tāpēc cena vienmēr ir uz pogas. Ja CSDD neatbild, viss paliek kā tagad.
- **Jautājums:** A vai B? Ieteikums A: tas novērš atmaksu, nevis tikai brīdina.

## 2. Kam jāatbild

- **Problēma:** nav redzams, kuram IRISS klientam sen nav dota ziņa.
- **Kā strādā:** divas grupas, katrā augšā ilgākais klusums, pa labi jauno auto skaits. Pieskāriens atver «Zvanīt», «WhatsApp», «Runāju». Pēc «Runāju» piezīme un atgādinājums pēc 7, 14 vai 30 dienām; klients pazūd līdz šai dienai. Saglabāšanu var atsaukt.
- **Kur kodā:** jauna lapa zem `app/admin/iriss/`, dati no `lib/iriss-communication-timeline.ts` un `lib/iriss-advance.ts`, jauno auto skaits kā pasūtījumu sarakstā (#1939), izskats no `components/admin/ios/ui.tsx`. Atgādinājumam jauns neobligāts lauks pasūtījumā.
- **Apjoms:** M.
- **Risks:** zvani un WhatsApp ārpus sistēmas nav redzami, tāpēc dienu skaits ir pareizs tikai tad, ja lieto «Runāju». Vecajiem pasūtījumiem bez ierakstiem jāskaita no izveides dienas.
- **Jautājums:** ar avansu augšā (A) vai ar jauniem auto augšā (B)? Ieteikums A: šie klienti jau ir samaksājuši.

## 3. Datu nav - klienta izvēle

- **Problēma:** kad datu nav, izvēle starp naudu un auditu notiek sarakstē.
- **Kā strādā:** privāta saite, divas vienāda platuma kartītes, nauda pirmā, nekas nav izvēlēts iepriekš. Izvēli fiksē tikai «Apstiprināt». Auditam vispirms redzams aprēķins, tad maksājums. Kamēr nav samaksāts, izvēli var mainīt.
- **Kur kodā:** tas pats princips kā izsoļu arhīva izvēlei: `lib/auction-archive-offer*.ts`, `app/izsoles-izvele`, `app/api/izvele`, `components/auction-archive-choice`. Piemaksa no `lib/order-upsell.ts`, atmaksa no `AdminDealerRefundDialog.tsx`. Saiti nosūta Nils.
- **Apjoms:** M, bet tas ir maksājumu darbs.
- **Risks:** solījums «naudu atgriežam» jāizpilda arī tad, ja neviens neskatās. Vienlaikus nedrīkst notikt gan atmaksa, gan piemaksa.
- **Jāizlemj:** maketā piemaksa ir 80,00 €, kā prasīts, bet esošais kods to noapaļo uz 79,99 € (lēmums 02.12.). Summu rēķina no reāli samaksātā, 19,99 € ir piemērs.
- **Jautājums:** pēc 48 stundām atgādinājums Nilam (A) vai automātiska atmaksa (B)? Ieteikums A: atbilst tagadējam noteikumam, ka atmaksa nekad nenotiek automātiski. Atgādinājumam jāatkārtojas, līdz nauda atgriezta.

## 4. Izlase klientam

- **Problēma:** auto klientam jāsūta pa vienam, un atbildes pazūd sarakstē.
- **Kā strādā:** Nils izsoļu sarakstā atzīmē auto un spiež «3 auto - Izveidot saiti». Pirms sūtīšanas redz un var labot katru cenu. Klients pie katra auto spiež «Nē» ar iemeslu vai «Interesē». Atbildes parādās pie katra auto. Maketā tas ir saistīts: klienta atbildes redzamas «Nils: atbildes».
- **Kur kodā:** saraksts `components/admin/IrissListingVehicleCard.tsx`, cena `lib/iriss-listings-cost.ts`, bojājumi `lib/iriss-listings-damage.ts`, saite pēc `lib/iriss-car-share*.ts` parauga, klienta lapa blakus `app/p` un `app/a`. Klienta lapā tikai Dzintarzeme Auto.
- **Apjoms:** L.
- **Risks:** auto izsolē var pārdot, pirms klients atbild, un cena var mainīties. Saitē jāglabā cena un bilde no izveides brīža. Klients nedrīkst redzēt izsoles nosaukumu, solījumu un mūsu izmaksas.
- **Jautājums:** viena summa (A) vai no - līdz (B)? Ieteikums A: vieglāk salīdzināt, un vārds «Aptuveni» paliek.

## 5. Nākamais darbs un «Gaida»

- **Problēma:** jāpārskata viss saraksts, lai saprastu, ko darīt tagad, un pasūtījumi, kur gaidām citus, jaucas pa vidu.
- **Kā strādā:** augšā viens darbs ar iemeslu un termiņu. «Gaida» prasa, ko gaidām, un datumu; bez tiem saglabāt nevar. Gaidošie ir aizvērtā grupā apakšā un izvēlētajā datumā atgriežas sarakstā.
- **Kur kodā:** `components/admin/AdminOrdersPhoneList.tsx`, `lib/admin-orders-phone-groups.ts`, gatavība no `lib/pre-send-check.ts`, glabāšana pēc `lib/admin-audit-complete-store.ts` parauga (mazs fails uz pasūtījumu). Krāsu filtri maketā nav zīmēti, tie paliek kā #1928.
- **Apjoms:** M.
- **Risks:** «Viss ielasīts» jāaprēķina droši, citādi karte ved uz nepabeigtu darbu. Gaidošs pasūtījums var nokavēt termiņu, tāpēc atlikušais laiks redzams arī grupā.
- **Jautājums:** termiņš turpinās (A) vai apstājas (B)? Ieteikums A: klientam solītais laiks nemainās.

## Pārbaudīts

Chromium, izklikšķinātas visu 5 maketu plūsmas 320 (tumšs), 390 (gaišs) un 1280 px (gaišs); visi stāvokļi apskatīti arī 390 px tumšā režīmā. Sāniskas ritināšanas nav, pogas un lauki vismaz 44 px, ievade vismaz 16 px, tīkla pieprasījumu nav. Īstā iPhone nav pārbaudīts.
