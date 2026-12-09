# GDPR personas datu inventārs (PROVIN)

Statisks audits (2026-12-04). Produkcijas koda izmaiņas šajā uzdevumā nav veiktas. Mašīnlasāms katalogs: `lib/gdpr-data-inventory.fixture.json`. Vitest: `lib/gdpr-data-inventory.test.ts`.

## Kopsavilkums

- Galvenā glabātava ir **Vercel Blob** (privāts `access: "private"`) un lokālie `.data/` faili izstrādē; **nav Prisma/Postgres** pasūtījumu datiem.
- **Stripe**, **Vercel žurnāli** un **Dropbox** glabā personas datus ārpus JSON krātuvēm - tiem ir savas platformas politikas.
- **Rate limit** Upstash/Vercel KV: atslēga ir `provin:rl:` + SHA-256 hash (IP vai e-pasts ievades materiāls netiek glabāts plaintext).
- **Publiski URL** (tokens): klienta atskaite (`/atskaite/`), maksājuma saites (`/s/`), izsoles izvēle (`/izvele/`), šofera maršruts (`/s/marsruts/`) - bez tokena saturs nav pieejams; tokens nekur netiek žurnālots kā teksts.

## Inventāra tabula

| Datu veids | Vieta | Termiņš / TTL | Dzēšanas ceļš | Trūkums |
| --- | --- | --- | --- | --- |
| E-pasts, tālrunis, vārds, VIN, avotu faili | PRO pasūtījums: Blob `admin-order-drafts/<sessionId>.json` vai `.data/admin-order-drafts/` | Nav automātiska | Daļēji foto/PDF API; nav pilnas kaskādes | **debt-pro-order-no-gdpr-delete (P1)** |
| Atzīmes, saites, Dropbox sync | Blob: `client_marks/`, `client_report_links/`, `order_dropbox/`, nosūtījumu PDF arhīvs | Kopā ar pasūtījumu | Daļēji | Nav kaskādes ar pasūtījumu |
| VIN, PDF, foto | Dropbox `/_PROv/...` (mapes bez kontaktu nosaukumā) | Operatīvi | Manuāli Dropbox | Nav automatizēts |
| VIN, PDF | Publiska saite `/atskaite/<token>`, PDF privāts Blob | 30 d. (env) | Saites atsaukšana | **debt-client-report-public (P1)** |
| E-pasts, tālrunis, VIN | Maksājuma saite `/s/<token>` + `client_links/` | 1-168 h | `expiresAt` | Nav cron tīrīšanas |
| E-pasts, tālrunis, VIN, foto | `listing-peeks/index.json` | Max 500 ieraksti; 7 d. cooldown | Tikai foto noņemšana | **debt-listing-peek-retention (P2)** |
| VIN, darba zona | `quick-evals/` | 30 d. cron (tikai darba zona) | `GET /api/cron/quick-eval-cleanup` | Kontakti paliek listing-peek |
| E-pasts, VIN | `unpaid_reminders/v1.json` | 30 d. ieraksts; 72 h apmaksas saite | TTL filtrs saglabāšanā | — |
| E-pasts, uzņēmuma dati | `b2b-partners/index.json`, makas, kredīti | Kamēr aktīvs konts | `deleteB2bPartner` | Makas fails var palikt |
| Kontaktpersona, uzņēmums | `b2b-partner-leads/leads.json` | Pēdējie 1000 | Tikai kapacitātes nobīde | **debt-b2b-lead-prune-only (P2)** |
| Klients, VIN, pielikumi | `iriss-pasutijumi/<id>.json` + Blob foto | Nav; soft delete | DELETE API = `deletedAt` | **debt-iriss-soft-delete (P1)** |
| Kontakti punktos, VIN | `iriss-logistics/` | Šofera saite 14 d. | `revokeDriverLinks` | Nav pilnas dzēšanas |
| E-pasts, IP, UA (staff) | `iriss-staff/access.json` | Sesiju TTL; audits max 3000 | `deleteStaffUser` | **debt-staff-audit-ip (P2)** |
| E-pasts, VIN | `/izvele/<token>`, `auction_archive_offers/` | Atkarīgs no piedāvājuma | `deleteAuctionArchiveOffer` | Jāverificē Blob foto |
| Vārds (publisks) | `blog-comments/<slug>.json` | Nav | Moderācija / manuāli | **debt-blog-comments-forever (P2)** |
| Rēķina adresāti | `admin-pkd-commission-invoices/` | Grāmatvedība | Nav automatizēts | — |
| IP / e-pasts (hash) | Upstash `provin:rl:<hash>` | Rate limit logs ms | Redis TTL | — |
| CSP statistika | Redis + Blob `security/csp-reports/` | 14 d. | EXPIRE | — |
| Maksātāja kontakti, VIN | Stripe (trešā puse) | Stripe politika | Stripe UI | Ārpus PROVIN koda |
| Pieprasījuma IP | Vercel runtime logi | Platforma | — | Izvairīties žurnālēt PII |

## Datu subjekta tiesības

| Tiesība | Ceļš kodā / operatīvi |
| --- | --- |
| Piekļuve (eksports) | Privātuma politika: `info@provin.lv`. Admin: PRO/IRISS JSON eksports. Nav vienota API. **debt-no-data-subject-export (P1)** |
| Dzēšana | Dažādi daļēji ceļi (sk. tabulu); nav vienota PRO pasūtījuma dzēšanas. **debt-pro-order-no-gdpr-delete (P1)** |
| Labošana | Klients raksta uz e-pastu; admin labo pasūtījuma laukus |
| Iebilst / ierobežot | Analītika ar piekrišanu (sīkdatnes); e-pasta atteikšanās šabloni |

## Known debt (vitest `it.todo`)

### P1

- **debt-pro-order-no-gdpr-delete** - PRO pasūtījums: nav pilnas GDPR dzēšanas (JSON + Blob + Redis + Dropbox).
- **debt-no-data-subject-export** - Nav datu subjekta eksporta API.
- **debt-client-report-public** - Klienta atskaite publiskā URL ar derīgu tokenu.
- **debt-iriss-soft-delete** - IRISS pasūtījums: soft delete, PII paliek.

### P2

- **debt-listing-peek-retention** - Listing peek bez vecuma TTL.
- **debt-staff-audit-ip** - Staff audits: IP un User-Agent bez laika tīrīšanas.
- **debt-b2b-lead-prune-only** - B2B pieteikumi bez individuālas dzēšanas.
- **debt-blog-comments-forever** - Bloga komentāri bez termiņa.

## Pārbaude

```bash
NODE_OPTIONS='--max-old-space-size=8192' npx tsc --noEmit
npx eslint lib/gdpr-data-inventory.test.ts lib/gdpr-data-inventory.fixture.json
npx vitest run lib/gdpr-data-inventory.test.ts
```

Ziņai: Andris