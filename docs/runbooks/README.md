# Incidentu runbooki (PROVIN / IRISS)

Īsi rokraksti cilvēkiem un AI aģentiem, kad produkcijā kaut kas noiet greizi. Balstīti uz kodu repozitorijā; ja fakts nav verificēts - atzīmēts kā atvērts jautājums.

## Indekss

| Runbook | Kad lietot |
| --- | --- |
| [stripe-webhook-fail.md](./stripe-webhook-fail.md) | Apmaksāts Stripe, bet pasūtījums adminā nepilns, webhook kļūdas logā |
| [csdd-down.md](./csdd-down.md) | e.csdd / CSDD pavadzīmes, numurzīmes, reģistra dati nepieejami |
| [paid-source-cost-spike.md](./paid-source-cost-spike.md) | Apify, OneAuto, Speckr, AI vai cits maksas avots tērē par daudz |
| [blob-storage-issues.md](./blob-storage-issues.md) | Vercel Blob lasīšana/rakstīšana, trūkst melnrakstu vai foto |
| [email-delivery-fail.md](./email-delivery-fail.md) | SMTP / klienta vai admina e-pasts nesasniedz adresātu |
| [deploy-rollback.md](./deploy-rollback.md) | Slikts production deploy pēc merge uz `main` |

## Vispārīgi noteikumi

- Runbookos **nav** API atslēgu, paroļu, `whsec_…`, `sk_live_…`, personu e-pastu vai IP. Drīkst minēt **env vārdu** (piem. `STRIPE_WEBHOOK_SECRET`), ne vērtību.
- Produkcijas labojumi ar naudu, CSDD, e-pastiem klientiem vai env mainīšanu - tikai pēc **Nila** skaidra "jā" (AI to nedara patstāvīgi).
- Tekstā tikai īsā ASCII defise `-`, ne garā Unicode svītra.
- Detalizēts pasūtījumu backup: `docs/backup-restore.md`. Admin pogu saraksts: `docs/admin-button-inventory.md`.

## AI aģentiem

1. Lasīt runbooku līdz galam pirms darbības.
2. Nestartēt Stripe, Apify, CSDD, SMTP vai masveida cron no šī repozitorija bez operatora uzdevuma.
3. Ja kods un runbooks nesakrīt, labot runbooku atsevišķā PR (šis indekss paliek avots patiesībai tikai kopā ar testu `lib/runbooks-docs.test.ts`).