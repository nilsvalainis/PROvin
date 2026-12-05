# Aprīkojums PDF - svarīgākās (izceltās) opcijas

Nila lēmums 03.12.2026 (variants A). Kods: `lib/pdf-equipment-groups.ts` (`EQUIPMENT_FEATURE_PRIORITY`, `buildEquipmentLayout`).

> **05.12.2026 (Nils):** automātiskas izcelšanas NAV. «Svarīgākais aprīkojums» PDF = tikai admina manuāli izceltās (zvaigzne «Komplektācija»); ja nav neviena - bloks netiek rādīts. Zemāk aprakstītie svari / secība vairs neizvēlas izcēlumus (paliek tikai kā opciju klasifikācija).

## Kā sistēma izvēlas

1. Katrai dīlera komplektācijas rindai nosaka «svarīgo opciju» - pēc zināmo kodu tabulas (BMW S-kodi, Mercedes, VW grupas PR kodi) vai apraksta atslēgvārdiem (EN/DE/LV/RU).
2. Katrai opcijai ir kategorija un svars (lielāks - vērtīgāks):

| Svars | Opcija | Kategorija |
|---|---|---|
| 100 | M Sport / S line / AMG Line / R-Line / RS / GTI | paka |
| 95 | Panorāmas / stikla jumts, lūka | komforts |
| 90 | LED / Matrix / Laser / Xenon lukturi | tehnika |
| 88 | Adaptīvā kruīza kontrole (ACC, Distronic, Stop&Go) | drošība |
| 85 | Head-Up displejs | multimēdija |
| 82 | Premium audio (Harman Kardon, B&O, Burmester, Bose) | multimēdija |
| 80 | 360° kamera / Surround View | drošība |
| 78 | Joslu / aklās zonas asistents | drošība |
| 76 | Pneimopiekare / adaptīvā šasija | tehnika |
| 74 | Pilnpiedziņa (xDrive, 4MATIC, quattro, 4Motion) | tehnika |
| 72 | Navigācija | multimēdija |
| 71 | Elektriskas bīdāmās durvis | komforts |
| 70 | Sēdekļu ventilācija / masāža / komforta sēdekļi | komforts |
| 68 | Ādas salons | komforts |
| 66 | Climatronic / 2-4 zonu klimata kontrole | komforts |
| 62 | Atpakaļskata kamera | drošība |
| 60 | Parkošanās sensori (PDC) | drošība |
| 58 | Automātiskā pārnesumkārba | tehnika |
| 56 | Keyless / Comfort Access | komforts |
| 54 | Sēdekļu apsilde | komforts |
| 50 | Sakabe | tehnika |
| 40 | Vieglmetāla diski | tehnika |
| 38 | Parastā kruīza kontrole | drošība |

3. Izvēlas pēc svara dilstoši, katru opciju vienreiz, **ne vairāk par 6**. Vienkāršāko nerāda, ja ir vērtīgākā (ACC > parastā kruīza kontrole, 360° > atpakaļskata kamera).
4. **Nekad automātiski:** negatīvās rindas («Without… / Bez… / Nav… / Ohne…») un tehniskie / ražošanas kodi (akumulators, plāksnītes, «Installation differentiation» u.c.). Piederumi nav opcija («Gearshift knob», «Steering wheel leather», «Navigation preparation», «Driver assistance preparation»).
5. **Admina izvēle pārraksta automātisko.** Adminā «Komplektācija» tabulā katrai rindai ir zvaigzne:
   - pilna zvaigzne - rinda ir PDF «Svarīgākais aprīkojums» (tumša - izcelta manuāli, pelēka - automātiski);
   - viens spiediens: izceltu - noņem («off», nekad netiek izcelta), neizceltu - izceļ («on», vienmēr augšā, pirmā);
   - manuāli izceltās rāda visas (līdz 12); brīvās vietas līdz 6 aizpilda automātiski;
   - izvēle glabājas melnrakstā `auto_records.equipmentHighlights` (atslēga - kods + apraksts), PDF to ņem vērā.
6. Neviena rinda nepazūd: noņemtā izcelšana paliek savā grupā.

## Toyota / Lexus OE build sheet (03.12)

Rindas formātā «Kategorija. Vērtība (saīsinājumi)» (piem. «Seat heater. D&p & rr1») PDF rāda ar tīru nosaukumu angliski («Heated seats (front + 2nd row)») - `lib/oem-build-sheet-equipment.ts` (kategoriju vārdnīca + saīsinājumi, bez AI). Adminā paliek oriģināls.
- «X. Without / W/o / None / Not equipped» - negatīvs (arī citiem zīmoliem), nekad nav svarīgajā un grupās.
- Vērtība bez jēgas («Front seat. D&p») un ražošanas rindas - «Citi kodi» (tikai skaits).
- Vārdnīcā zināmām kategorijām svarīgā opcija tikai skaidri norādīta: Toyota bāzes LED lukturi, joslu asistents un AVS netiek izcelti, lai vietu dabū panorāmas jumts, ACC, 360° kamera, navigācija, bīdāmās durvis, sēdekļu ventilācija.
- Atbalsta arī formātu «vērtība kategorija» («With (all range acc) cruise control») un pielipušus pseido kodus.

## Telefonā (admin, ≤767px)

«Komplektācija» pēc noklusējuma sakļauta vienā rindā («Komplektācija 54 · ★ 6»); sakļautā stāvoklī redzamas tikai izceltās rindas (ar zvaigznēm), pieskāriens izvērš visu tabulu. Telefonā opciju kodus nerāda (tikai nosaukums + zvaigzne); datorā un PDF A4 kodi paliek. Pogas ≥44px.
