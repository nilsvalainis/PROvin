# Vercel Blob / pasūtījumu dati

## Pazīmes

- Admin pasūtījums: melnraksts neielādējas, saglabāšana met kļūdu, foto/PDF "pazuduši".
- Cron logs: `[cron/admin-drafts-daily-backup] not_persisted` (`docs/backup-restore.md:28`).
- Lokāli bez Blob: `ADMIN_ORDER_DRAFT_BLOB_PREFIX=` un `BLOB_READ_WRITE_TOKEN=` tukšs - tikai `.data/` (`docs/backup-restore.md:55`).
- Vitest setup brīdina par prod Blob (`lib/test-setup-no-prod-blob.ts`).

## Pirmās 5 min

1. Vercel → env: vai Production ir `BLOB_READ_WRITE_TOKEN` un `ADMIN_ORDER_DRAFT_BLOB_PREFIX` (`.env.example:261-264,328`).
2. Vai incidents sakrīt ar **deploy** vai **Vercel incident** - salīdzināt ar pēdējo veiksmīgo backup datumu.
3. **Nedarīt** masveida restore uz produkciju bez Nila.

## Diagnoze

| Dati | Ceļš / avots |
| --- | --- |
| Pasūtījumu melnraksti | Blob prefikss `ADMIN_ORDER_DRAFT_BLOB_PREFIX` (parasti `admin-order-drafts/`) |
| Nakts JSON snapshot | `admin-daily-backups/<YYYY-MM-DD>.json`, cron `app/api/cron/admin-drafts-daily-backup` |
| Backup env | `ADMIN_DRAFT_DAILY_BACKUP_TO_BLOB=1`, `ADMIN_DRAFT_DAILY_BACKUP_INCLUDE_ORDER_BLOB=1` (`docs/backup-restore.md:24-26`) |
| Dīlera darbi | `DEALER_DATA_JOB_BLOB_PREFIX` vai zem `admin-order-drafts/.../dealer-data-jobs/` (`lib/dealer-data-job-store.ts:35-56`) |
| Ātrie vērtējumi | `lib/quick-eval-store.ts:18` prefikss `quick-evals/` |
| IRISS JSON | `.env.example` - `ADMIN_IRISS_*` ar to pašu `BLOB_READ_WRITE_TOKEN` |
| Patiesības avots apmaksai | **Stripe** Checkout Sessions (`docs/backup-restore.md:9`) |
| Atjaunošanas skripts | `scripts/admin-daily-backup-restore.mjs` (`docs/backup-restore.md:46-56`) |
| Tests | `lib/admin-drafts-daily-backup-restore.test.ts` |

## Labošana

1. **Verify-only** (nekas netiek rakstīts): `node scripts/admin-daily-backup-restore.mjs --from-blob latest --load-env-local --verify-only` (`docs/backup-restore.md:48`).
2. **Izolēts restore** uz `.data/restore-tests/…` un lokāls `npm run dev` ar `ADMIN_ORDER_DRAFT_DIR=…` (`docs/backup-restore.md:51-55`).
3. **Produkcijas augšupielādē** trūkstošos JSON uz **to pašu** Blob ceļu - tikai pēc salīdzinājuma ar Stripe un Nila apstiprinājuma (`docs/backup-restore.md:67-69`).
4. **Rēķinu skaitītājs** `invoice-year-sequence.json` - nekad neatjaunot uz mazāku `seq` (`docs/backup-restore.md:69`).
5. Pilns arhīvs ar binārajiem failiem: `npm run admin:backup-full` uz operatora mašīnas / Dropbox (`docs/backup-restore.md:35-36`).

## Ko nedrīkst

- Publicēt `BLOB_READ_WRITE_TOKEN` vai ielīmēt to runbookā / PR.
- Dzēst Blob store bez backup plāna.
- Pārrakstīt visu `admin-order-drafts/` no nedēļas vecas kopijas, ja Stripe rāda jaunākus pasūtījumus.

## Atvērtie jautājumi

- **Ārpus Vercel automātiskā rezerves kopija** (citā mākonī): repozitorijā dokumentēts tikai Blob snapshot + `admin:backup-full` / Dropbox (`docs/backup-restore.md:32-36`). Pastāvīga ārējā rezerve - **atvērts lēmums (Nils)**.
- Vai Vercel Blob multi-region failover ir ieslēgts? **NEZINĀMS - jāpārbauda Nils/Vercel**.