# Atskaites 1. lapa - maketi

Atver `index.html` (viens fails, der telefonā). Pārslēgi: situācija (tīrs auto, odometra kritums, negadījums ar maz datiem) un Tagad / A / B. Lietotnes kods nav mainīts, visi dati ir izdomāti.

## Kāpēc

Tagad 1. lapā ir kartītes, avotu logotipi un hronoloģijas sākums. Secinājums un ieteikumi klātienei ir atskaites beigās.

- **A - galvenais vienā lapā (iesaku).** Secinājuma teikums, 2-4 punkti ar lappusi, trīs darbi klātienē. Kartītes un avoti nemainīti pāriet uz 2. lapu.
- **B - kopsavilkums pārnests uz sākumu.** Tas pats operatora teksts 1. lapā, kartītes zem tā, avoti 2. lapā, beigās sadaļas vairs nav.

## Dublēšanās

Kopsavilkuma pirmais teikums jau tagad ir secinājums, ko nosaka kods (`lib/report-closing-sentence.ts`). Variantā A to rāda 1. lapā un izņem no beigām. Variantā B kopsavilkums ir tikai vienā vietā. Abos variantos trīs darbi klātienē paliek arī pilnajā ieteikumu sarakstā.

## Kas pārbaudīts

- Lapas izveidotas ar esošo PDF kodu un drukas paleti; abi varianti ietilpst 1. lapā arī tad, ja augšā ir foto (pārbaudīts ar BMW piemēru).
- Lappušu numuri ir īsti: PDF ģenerē divreiz, otrajā reizē ieraksta atrastās lappuses. Tas nozīmē ilgāku ģenerēšanu. Saites uz sadaļām PDF failā izveidojas.
- Paraugi ir īsi (4-9 lapas). Variants A divos no trim piemēriem ir par vienu lapu garāks, B - vienā.

## Kas nav izlemts vai pārbaudīts

- 2-4 punktu teksti maketā rakstīti ar roku. Ieviešot tie jāveido no esošajiem faktiem, un operatoram jāvar tos labot.
- Ļoti garš kopsavilkums variantā B, tulkojumi EN / RU / DE un 20-30 lapu atskaite nav pārbaudīti.
- MINI, Business un dīlera datu PDF maketā nav skarti.

## Jautājumi Nilam

1. **Variants?** A - galvenais vienā lapā. B - kopsavilkums uz sākumu. Iesaku A.
2. **Secinājums, ja datu ir maz vai ir viens lielāks bojājums?** A - kā tagad («būtiski šķēršļi netika konstatēti, bet ir punkti, ko vērts pārbaudīt»). B - esošais piesardzīgākais teikums («Datos ir punkti, kas jāpārbauda klātienē vai servisā.»). Iesaku B.
3. **Avotu logotipi?** A - uz 2. lapu. B - paliek 1. lapas apakšā. Iesaku A.
