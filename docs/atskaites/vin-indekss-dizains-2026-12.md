# VIN indekss (orderId kartēšana) - dizains 2026-12

Datums: 2026-12-04. Mērķis: `findVinHistory`, B2B partnera VIN dedupe un ātro vērtējumu konversijas ielāde nelasītu katru reizi visu pasūtījumu vēsturi pilnā skenēšanā. Saistīts ar `docs/atskaites/servera-veiktspēja-2026-12.md` (PR #1603).

## Kur glabāt

Tā pati krātuve kā pasūtījumu melnraksti un citi admin JSON indeksi:

- Lokāli: `{ORDER_DRAFT_STORAGE_DIR}/order-vin-index/` (šķembas, skat. zemāk).
- Vercel: privāts Blob ar prefiksu no `BLOB_READ_WRITE_TOKEN` + `ORDER_DRAFT_BLOB_PREFIX` (tā pati kā citi admin indeksi).

Nav jaunu env, nav KV. **Rakstīšana:** viena JSON šķemba uz transporta atslēgu (`order-vin-index/vehicle/<atslēga>.json`), atsevišķi `paid-contact/<orderId>.json` un `placement/` (lai VIN maiņā noņemtu vecos ierakstus bez visa indeksa pārrakstīšanas). **Lasīšana ar flag:** tikai vaicājamās atslēgas šķembas. Mantotais monolīts `order-vin-index.json` tiek nolasīts tikai ja šķembu vēl nav (pēc backfill vairs neizmanto).

Kompromiss: paralēla rakstīšana **tajā pašā** transporta šķembā joprojām ir read-modify-write (retāk nekā uz visa Blob); starp Vercel instancēm 100% serializācijas nav.

## Atslēgu formāts

- **Transporta atslēga** (`vehicleKey`): `normalizeVin(ievade)` bez atstarpēm un defisēm, garums >= 4. Viens VIN un numurzīme var dot vairākas atslēgas vienam pasūtījumam.
- **Indeksa kartes lauks** `byVehicleKey`: ieraksts `Record<vehicleKey, OrderRef[]>`.
- **Ātrie vērtējumi** `peekByVehicleKey`: `Record<vehicleKey, { peekId, createdAt }[]>`.
- **Manuālie partnera darbi** `manualByVinKey`: `Record<vinKey, ManualPartnerRef[]>` kur `vinKey` ir normalizēts VIN (17 simbolu VIN formāts testos: `WBA00000000000001` bez reālu datu).
- **Kontakti konversijai** `paidContact`: `Record<orderId, { customerEmail, customerPhone, draftVin }>` lai `listing-peek-conversion-load` varētu izlaist pilnu `readOrderDraftSummaries` visiem paid ID (tikai ar lasīšanu no indeksa, ja flag ieslēgts un ieraksts eksistē).

Nav reālu VIN, numurzīmju vai personas datu repozitorijā - tikai normalizētas atslēgas un pasūtījuma ID.

## OrderRef saturs

Minimālais, lai filtrētu kā šodien:

- `orderId`, `source` (`stripe` | `manual`), `created` (Unix s),
- Stripe: `isDemo`, `checkoutLine`, `fulfillment`, `stripeVin`,
- Manual B2B: `recordPartnerId`, `notes`, `reportReady`.

## Rakstīšana

Rakstīšana **vienmēr** (ja ir krātuve), neatkarīgi no lasīšanas flag:

| Notikums | Darbība |
| --- | --- |
| Stripe paid indeksa upsert / VIN patch | Atjauno `byVehicleKey` + `paidContact` |
| Dashboard draft indeksa upsert | Atjauno transporta atslēgas no melnraksta VIN + `paidContact` |
| Manuālais pasūtījums izveide/atjaunināšana/dzēšana | Manual `manualByVinKey` + `byVehicleKey` |
| Ātrais vērtējums (izveide / VIN maiņa) | `peekByVehicleKey` |

Darbība: noņem vecos `orderId` / `peekId` ierakstus no visām atslēgām, tad ieliek jaunos (tīra funkcija `lib/order-vin-index-core.ts`).

## Lasīšana (feature flag)

- Env: `ORDER_VIN_INDEX_READ=1` (vai `true` / `yes` / `on`). **Noklusējums: izslēgts.**
- Ja flag izslēgts **vai** konkrētajai atslēgai indeksā nav datu: esošā pilnā skenēšana (fallback, uzvedība nemainās).
- Ja flag ieslēgts un indeksā ir ieraksti: kandidātu ID no indeksa, tad tikai nepieciešamie paid / peek / manual ieraksti.

## Konsekvence

- Nav strikta transakcija starp melnrakstu un indeksu: indekss ir **denormalizēts kešs** (kā `admin-dashboard-draft-index.json`).
- Pilna pārbūve iespējama ar backfill skriptu.
- Konfliktu gadījumā (trūkst ieraksta indeksā) lasītājs krīt atpakaļ uz pilno skenēšanu.

## Backfill

- Skripts: `scripts/order-vin-index-backfill.ts`
- Noklusējums: **dry-run** (tikai statistika, bez rakstīšanas).
- Rakstīšanai: `--write` (tikai staging / lokāli; **nepalaist pret produkciju** bez Nila).
- Avoti: `readStripePaidIndex`, `readDashboardDraftIndexDoc`, `readManualOrdersIndex`, `readListingPeekDocForAdminRead` (tikai lasīšana no tās pašas krātuves).

## Testi

Vitest ar mock krātuvi: indeksa lookup + filtrs atgriež tos pašus kandidātus kā pilnā skenēšanas simulācija (`lib/order-vin-index-core.test.ts`, integrācija `lib/order-vin-index-read.test.ts`).