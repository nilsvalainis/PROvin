# AI apmācība (TRAINING_V2) un AI kritiķis (AI_CRITIC_ENABLED)

Abi pēc noklusējuma ir izslēgti. Vēsture: panelis uzbūvēts 10.2026, pārbūvēts drošai ieslēgšanai 23.12.2026.

## AI apmācība

```
✨ / FLASH MAX uzraksta riskus un apskati  -> AI teksts tiek atcerēts (ai-training/drafts/<id>.json)
Nils labo un nosūta atskaiti               -> AI teksts pret nosūtīto -> 0-3 ieteikumi «Gaida»
Nils panelī: Apstiprināt / Labot / Noraidīt -> tikai tad AI to redz nākamajos pasūtījumos
«Atsaukt»                                   -> AI to vairs nesaņem (citos serveros līdz 30 s)
```

- Apmācība pati AI neizsauc: 0 €. AI kontekstā iemācītais ir līdz 3 000 zīmēm un aizstāj veco automātisko atmiņu (līdz 10 500 zīmēm), ko neviens neapstiprināja.
- Mācās tikai no `technical_risks` un `inspection`: tur ir agregātu zināšanas. Citu lauku labojumi ir par konkrēto auto.
- Ieteikums ir viens teikums. Teikumi par konkrēto auto (datumi, km, pārdevējs, «fiksēts») izkrīt.
- `Noraidīt` -> «Nav taisnība» (AI saņem aizliegumu) vai «Vienkārši nevajag» (AI neuzzina neko). Izmestais un izlabotais no jauna neparādās.
- «Nolasīt vecās atskaites»: porcijām, līdz «Gaida» ir ap 30. Vecajām AI teksts nav saglabāts, tāpēc tur ir teikumi no atskaites, ne labojumi.

### Kas ir galvenais (kods uzvar)
1. Likumi kodā: `law-*.ts`, `provin-style-canon`, sadales piedziņas tabula, `lib/unit-facts`, situācijas karte, faktu lapa.
2. Nila ar roku rakstīts teksts (`ai-field-origin`).
3. Kodā rakstītās agregātu pakas (`provin-aggregate-case-rules.ts`).
4. Iemācītais.

`lib/training-guards.ts` to pārbauda divreiz: apstiprinot (panelis pasaka iemeslu un nesaglabā) un katrā lietošanas reizē. Ja kodā vēlāk parādās cits likums, vecais ieraksts pats zaudē spēku. To, ko kods jau saka, nemāca un aizliegt nevar. Ja iemācītais izrādās vispārīgs likums, to pārnes uz kodu ar testu.

### Dati
| Kas | Kur (blakus pasūtījumu melnrakstiem, privāts Blob) |
|---|---|
| Zināšanas, lēmumi, pauze | `provin_audit_knowledge_items.json` |
| Pēdējais AI teksts | `ai-training/drafts/<id>.json` |
| Ko AI saņēma pasūtījumā | `ai-training/usage/<id>.json` |

Zināšanās nav klientu vārdu, VIN, numurzīmju, e-pastu, tālruņu un numuru: pārbauda pie ieteikuma, apstiprināšanas, labošanas un lietošanas. Vārdu, kura pasūtījumā nav, kods nepazīst - to redz cilvēks pirms apstiprināšanas. AI teksts (`drafts`) ir tāds pats kā pasūtījuma melnrakstā, bez e-pastiem un tālruņiem.

Krātuves lasīšanas kļūda nekad nav «tukša bāze»: raksts apstājas, panelis pasaka, ka nekas nav saglabāts; AI un sūtīšana turpina bez iemācītā.

## AI kritiķis

- Deterministiskie sargi FLASH MAX beigās iet vienmēr. Karogs pieliek vienu Gemini Flash izsaukumu pār visiem laukiem.
- Tikai ieteikumi «pieņem / noraida»; tekstu nemaina. Koda ieliktos teikumus aiztikt nevar.
- Iet vienlaikus ar Opus pārbaudi. Par vienu teikumu uzvar koda sargs, tad Opus, tad kritiķis.
- Noilde 60 s, izeja līdz 6 000 tokenu, ievade līdz 160 000 zīmju, mēneša griesti `AI_CRITIC_MONTHLY_USD_CAP` (5 USD). Griestus skaita pēc augšējās aplēses pirms izsaukuma (`ai-training/critic-costs/<mēnesis>.json`); ja skaitītājs neatbild, AI neizsauc.
- Kļūda, noilde vai griesti: FLASH MAX beidzas kā līdz šim, žurnālā `ai_critic_failed`.

Aplēse vienam FLASH MAX (`estimateAiCriticCost`): mazs pasūtījums ap 0,013 €, tipisks ap 0,026 €, lielākais iespējamais ap 0,06 €. 100 tipiski mēnesī - ap 2,60 €.

## Ieslēgšana

Vercel, Production. Pēc maiņas vajag redeploy no `main` HEAD.

| Mainīgais | Vērtība | Kad |
|---|---|---|
| `TRAINING_V2` | `1` | 1. solis |
| `AI_CRITIC_ENABLED` | `1` | 2. solis, kad 1. ir pārbaudīts |
| `AI_CRITIC_MONTHLY_USD_CAP` | `5` | kopā ar 2. soli |

`NEXT_PUBLIC_TRAINING_V2` nevajag.

**1. izmēģinājums (apmācība, viens pasūtījums):** FLASH MAX -> izlabo 1-2 teikumus riskos -> nosūti -> `/admin/agregatu-zinasanas`.
Mēra: vai labojums ir pie «Gaida»; cik ieteikumu ir noderīgi (mērķis vismaz puse); vai nav klienta datu; pēc apstiprināšanas nākamajā pasūtījumā ar to pašu dzinēju - bloks «Ko AI izmantoja šajā atskaitē».

**2. izmēģinājums (kritiķis, viens pasūtījums):** viens FLASH MAX ar kritiķi.
Mēra: cik kritiķa ieteikumu pieņemti (mērķis vismaz puse) un cik tādu, ko Opus nebija atradis; Vercel žurnālā `ai_critic` (`findings`, `ms`); izmaksas admina izmaksu lapā (Gemini). Ja pēc 10 pasūtījumiem pieņemta mazāk nekā trešdaļa - izslēgt.

## Izslēgšana

- Uzreiz, bez izvietošanas: panelī «AI lieto iemācīto» -> «Apturēt».
- Viena zināšana: atver un «Atsaukt».
- Pilnībā: izdzēs `TRAINING_V2` vai `AI_CRITIC_ENABLED` un redeploy. Dati paliek. Bez `TRAINING_V2` atgriežas vecā automātiskā atmiņa.
- Jau nosūtītās atskaites netiek mainītas nekad.
