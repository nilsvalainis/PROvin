# Autoparks titulbildes un izsoles lauku backfill

Nila noteikums (28.10): jaunam pirkumam jābūt aizpildītiem pamat/tehniskajiem laukiem no izsoles un titulbildei no STOCK (`bildes-izsole/1` vai cita STOCK foto). Esošajiem auto to var atkārtot ar backfill rīku.

## Kas notiek automātiski (jaunie pirkumi)

Kad Loģistikā saglabā **+ Nopirkts** ar `toAutoparks`:

1. Auto nonāk Autoparkā (`in_transit`).
2. Tiek mēģināta /STOCK mapes sasaiste (bez jaunas mapes veidošanas).
3. Tiek salikts lauku plāns no Loģistikas pasūtījuma, IRISS sludinājuma kartes, VIN atmiņas, izsoles detaļu lapas (caur esošo releju, ja ir saite) un Order Confirmation PDF teksta (ja fails jau ir Autoparka failos).
4. Tukšie lauki tiek aizpildīti (esošo vērtību **nepārraksta**).
5. Ja nav titulbildes, tiek izvēlēta STOCK foto (prioritāte `bildes-izsole`, zemākais numurs).

Kad vēlāk tiek sasaistīta STOCK mape (Dropbox sinhronizācija vai «Piesaistīt»), tas pats backfill ceļš darbojas **bez releja** (tikai lokālie dati + STOCK bildes).

**Nav** izsaukts: CSDD, maksas VIN pakalpojumi.

## Backfill (visi auto)

### 1. Skripts (serverī ar `ADMIN_IRISS_LOGISTICS_DIR`)

```bash
npx tsx --import ./scripts/stub-server-only.mjs scripts/iriss-autoparks-titulbildes-backfill.ts --dry-run
npx tsx --import ./scripts/stub-server-only.mjs scripts/iriss-autoparks-titulbildes-backfill.ts --apply
```

- **Noklusējums** ir dry-run: katram auto viena JSON rinda ar plānotajiem laukiem, avotu un titulbildi.
- **`--apply`**: raksta tikai tukšos laukus; titulbildi neliek, ja jau ir `mainPhoto`.
- **Dublējums** pirms jebkādas rakstīšanas:  
  `$ADMIN_IRISS_LOGISTICS_DIR/backfill/<ISO-laiks>/autoparks.json` un `autoparks-v2.json`.

### 2. Admin API (sessija + `pamatdati` tiesības)

```http
POST /api/admin/iriss-autoparks-v2/titulbildes-backfill
POST /api/admin/iriss-autoparks-v2/titulbildes-backfill?apply=1
```

Atbilde satur `rows[]` ar tādu pašu plānu kā skripta dry-run. Dublējums Blob/logistics krātuvē: `backfill/autoparks-<laiks>.json` un `backfill/autoparks-v2-<laiks>.json`.

Relejs izsoles lapām backfill režīmā **netiek** lietots (tikai jau saglabātie dati un STOCK).

## Atgriešanās (rollback)

1. Apstājies un pārliecinies, ka neviens cits process neraksta Autoparku.
2. Atjauno failus no backfill mapes:
   - lokāli: pārkopē `autoparks.json` un `autoparks-v2.json` atpakaļ uz `ADMIN_IRISS_LOGISTICS_DIR` (vai Vercel Blob ceļu, ko lieto loģistikas krātuve).
3. Ja mainīta tikai titulbilde, vari atsevišķi notīrīt `mainPhoto` konkrētā auto v2 ierakstā (vai izmantot esošo «Titulbilde» UI).

Pārlūko `autoparks-v2.json` `history` rindas ar `actorName` «Titulbildes backfill», lai redzētu, kas tika mainīts.

## Testi

```bash
npx vitest run lib/iriss-autoparks-auction-fill.test.ts lib/iriss-autoparks-order-confirmation-parse.test.ts lib/iriss-logistics-nopirkts-autoparks.test.ts
```