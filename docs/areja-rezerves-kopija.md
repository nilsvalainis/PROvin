# Ārējā rezerves kopija (Dropbox, šifrēta)

Nakts kopija `admin-daily-backups/<datums>.json` glabājas tajā pašā Vercel Blob, kur dati. Ja pazūd Blob, pazūd abi. Tāpēc reizi nedēļā jaunākā nakts kopija šifrētā veidā aiziet uz Dropbox.

## Kā tas strādā

| Kas | Kā |
| --- | --- |
| Kad | Cron `/api/cron/offsite-backup-weekly` 02:35 UTC katru nakti; jaunu kopiju taisa, ja pēdējā derīgā ir vecāka par 6,5 dienām. Neizdevusies tiek mēģināta nākamajā naktī |
| Avots | Jaunākā `admin-daily-backups/<YYYY-MM-DD>.json`; ja tā vecāka par 3 dienām vai tajā nav pasūtījumu, kopiju netaisa un brīdina |
| Kur | Dropbox `/_PROVIN_REZERVES_KOPIJAS/provin-backup-<YYYY-MM-DD>.json.gz.enc` un blakus `....manifest.json` |
| Šifrēšana | gzip, tad AES-256-GCM ar atslēgu `OFFSITE_BACKUP_KEY`. Bez atslēgas kopija nenotiek |
| Kontrole | SHA-256 šifrētajam failam un saturam, Dropbox `content_hash` pēc augšupielādes, failu skaits pa avotiem |
| Glabāšana | Pēdējās 8. Vecākās dzēš tikai šajā mapē un tikai ar šo nosaukuma formātu (Dropbox "Deleted files" tās vēl kādu laiku ir atgūstamas) |
| Brīdinājums | Rīta kopsavilkuma e-pastā, tikai ja kopija neizdevās vai pēdējā derīgā ir vecāka par 9 dienām |
| Atmiņa | Viss iet straumē; atmiņā ir ap 8 MB gabals, diskā nekas |

**Kopijā nav:** foto, rēķinu PDF un avotu PDF (tāpat kā nakts kopijā). Tos ietver tikai `npm run admin:backup-full`. Precīzu saturu sk. `docs/backup-restore.md`.

## Ieslēgšana (Vercel, Production)

1. Uztaisi atslēgu uz sava datora: `openssl rand -base64 32`
2. **Vispirms saglabā to 1Password.** Ja atslēga pazūd, kopijas nav atšifrējamas nekādā veidā. Ja tā ir tikai Vercel, tā pazudīs kopā ar Vercel.
3. Vercel env:

```
OFFSITE_BACKUP_KEY=<atslēga>            # Sensitive
OFFSITE_BACKUP_ENABLED=1
ADMIN_DRAFT_DAILY_BACKUP_TO_BLOB=1      # nakts kopijai jau jābūt ieslēgtai
```

Dropbox piekļuve ir esošā (`DROPBOX_REFRESH_TOKEN`, `DROPBOX_APP_KEY`, `DROPBOX_APP_SECRET`); atļaujas `files.content.write`, `files.content.read`, `files.metadata.read`. Citu mapi var norādīt ar `OFFSITE_BACKUP_DROPBOX_PATH` (sakne `/` nav atļauta).

4. Pirmo kopiju var palaist uzreiz: `GET /api/cron/offsite-backup-weekly?force=1` ar `Authorization: Bearer <CRON_SECRET>`.
5. Uzreiz pārbaudi to ar skriptu zemāk. Kopija, kas nekad nav atšifrēta, nav pārbaudīta.

## Pārbaude (neko neraksta)

Vajag Node 24, šo repo (`npm install` nav nepieciešams) un atslēgu.

```
# no Dropbox mapes datorā (blakus jābūt .manifest.json)
OFFSITE_BACKUP_KEY="$(op read 'op://<seifs>/<ieraksts>/password')" \
  node scripts/offsite-backup-restore.mjs --file ~/Dropbox/_PROVIN_REZERVES_KOPIJAS/provin-backup-2026-12-20.json.gz.enc

# vai tieši no Dropbox API (DROPBOX_* un OFFSITE_BACKUP_KEY no .env.local)
node scripts/offsite-backup-restore.mjs --from-dropbox latest --load-env-local
```

Atslēgu nekad neraksti kā argumentu; ja nav 1Password CLI, ieliec to failā un lieto `--key-file <ceļš>`, pēc tam failu izdzēs.

Skripts atšifrē atmiņā, salīdzina kontrolsummas un failu skaitu (manifests, kontrolsummu fails un faktiskais saturs), pārbauda katra JSON derīgumu. Iziešanas kods: `0` sakrīt, `2` nesakrīt vai bojāts, `1` lietošanas vai piekļuves kļūda. Ieteikums: reizi ceturksnī.

## Atjaunošana

1. Izolētā mapē (tikai pēc veiksmīgas pārbaudes skripts kaut ko raksta):

```
node scripts/offsite-backup-restore.mjs --file <...>.enc --out .data/restore-tests/avarija
```

2. Apskati lokāli, bez Blob:

```
ADMIN_ORDER_DRAFT_DIR=.data/restore-tests/avarija/admin-order-drafts ADMIN_ORDER_DRAFT_BLOB_PREFIX= BLOB_READ_WRITE_TOKEN= npm run dev
```

3. Salīdzini ar Stripe. Pasūtījumi, kas apmaksāti pēc kopijas datuma, kopijā nav - tie jāņem no Stripe.
4. Produkcijas Blob skripts neraksta apzināti. Augšupielāde tikai ar Nila apstiprinājumu, tie paši ceļi (`admin-order-drafts/...`, `b2b-partner-credits/...`, `iriss-...`), tikai trūkstošie faili. Rēķinu skaitītāju nekad neatjauno uz mazāku `seq`, nekā jau izsniegts.
5. Izolētajā mapē ir **nešifrēti klientu dati** - pēc darba izdzēs.

## Atslēgas maiņa

Jaunas kopijas izmanto jauno atslēgu, vecās paliek ar veco. Veco atslēgu glabā 1Password vismaz 8 nedēļas. Skripts pasaka «atslēga neder», ja fails šifrēts ar citu.
