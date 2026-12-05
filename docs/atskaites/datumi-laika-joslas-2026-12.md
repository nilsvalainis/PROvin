# Datumu un laika joslu audits (2026-12)

Konteksts: PROVIN/IRISS biznesa laiks ir **Europe/Riga** (EET/EEST). Vercel funkcijas un CI darbojas **UTC**. Risks: `toISOString().slice(0, 10)`, `getDate()`/`getMonth()` bez `timeZone`, `new Date("YYYY-MM-DD")` (UTC pusnakts), «šodien»/mēneša robežas ap 22:00-23:00 UTC.

Kanons jauniem labojumiem: `lib/riga-datetime.ts` (`rigaYmd`, `rigaYearFromUnixSec`, `formatRigaInvoiceDateDot`), agrāk arī `lib/vin-check-stats.ts` (`rigaDate`), `lib/iriss-advance.ts` (`rigaTodayYmd`), `lib/carvertical-auto-logic.ts` (`rigaDay`), u.c.

Testi: `lib/datetime-timezone-audit.test.ts` (pusnakts Rīgā, DST, Vitest ar fiksētu laiku). Atsevišķi moduļu testi atjaunināti.

| Fails:rinda | risks | kļūda (tests) | labots |
| --- | --- | --- | --- |
| `lib/csp-report-store.ts:82` | CSP dienas atslēga Redis/Blob | jā (UTC diena pēc 22:00 UTC) | jā (`rigaYmd`) |
| `lib/admin-orders-backup.ts:32` | PRO eksporta faila datums | jā | jā |
| `lib/admin-iriss-pasutijumi-backup-payload.ts:31` | IRISS JSON/ZIP nosaukums | jā | jā |
| `lib/admin-drafts-daily-backup.ts:77` | Dienas mapes `YYYY-MM-DD` | jā | jā (`draftBackupDateSlug`) |
| `lib/iriss-pasutijumi-list-overview.ts:36` | Saraksta PDF nosaukums | jā | jā |
| `lib/photo-group-default-title.ts:3-6` | Foto grupas virsraksts serverī | jā (`getDate` UTC) | jā |
| `lib/pkd-commission-invoice-store.ts:61-65` | PKD rēķina datums `dd.mm.gggg.` | jā | jā (`formatRigaInvoiceDateDot`) |
| `lib/b2b-topup-invoice-number.ts:24` | IRS gads numerācijai | jā (gada robeža) | jā (`rigaYearFromUnixSec`) |
| `lib/b2b-topup-invoice.ts:29` | IRS fallback gads | jā | jā |
| `lib/iriss-autoparks-store.ts:256,290` | `arrivedAt` kalendāra datums | jā | jā |
| `lib/iriss-logistics-archive.ts:77` | Loģistikas «šodien»/«termiņš» | jā | jā (noklusējums `rigaYmd`) |
| `lib/csdd-ui-flags.ts:23-41` | Nākamā TA / OCTA dienu skaits | jā (`Date(y,m,d)` servera TZ) | jā (kalendārs + `rigaYmd`) |
| `lib/dealer-data-risk.ts:96` | Auto vecums mēnešos adminā | jā (`getMonth` UTC) | jā |
| `components/admin/iriss-logistika/IrissLogistikaClient.tsx:245` | Skaitītāji «šodien» | jā (klientā `toISOString`) | jā |
| `components/admin/AdminOrdersExportButton.tsx:44-45` | Lejupielādes fallback nosaukums | jā | jā |
| `components/admin/AdminIrissOrdersExportButton.tsx:15` | Lejupielādes fallback nosaukums | jā | jā |
| `lib/riga-datetime.ts` | Kopīgs kanons | - | jauns/paplašināts |
| `lib/vin-check-stats.ts:140` | VIN/CSDD dienas uzskaite | nē (jau `rigaDate`) | nē |
| `lib/iriss-advance.ts:39` | Avansa «šodien» | nē (jau Rīga) | nē |
| `lib/admin-pro-home.ts:31` | PRO «šodien» ieņēmumi | nē (jau Rīga) | nē |
| `lib/oneauto-daily-spend.ts:34` | OneAuto dienas limits | nē (jau Rīga) | nē |
| `lib/csdd-paid-auto-logic.ts:185` | CSDD auto queue diena | nē | nē |
| `lib/iriss-waybill-create.ts:152-158` | `parseIsoDateOnly` | nē (apzināti UTC pusnakts validācijai) | nē |
| `lib/iriss-waybill-create.ts:177-183` | 48 h logs `toISOString` | nē (absolūts laiks stundās) | nē |
| `lib/business-poga-stats.ts:266` | Diagrammas datumu saraksts | zems (soļa `T12:00:00Z`) | nē |
| `components/admin/AdminBusinessPogaCard.tsx:124` | Diagrammas aizpilde | zems (kā iepriekš) | nē |
| `lib/blog/post-store.ts:118,330` | Bloga publicēšanas datums | vidējs (servera UTC diena) | nē (ārpus IRISS kritikas) |
| `lib/admin-ai-ta-coverage.ts:61` | ✨ prompta datuma normalizācija | vidējs | nē (nav «šodien» biznesa) |
| `lib/admin-ad-attribution-stats.ts:120` | Reklāmu dienas | vidējs | nē |
| `lib/admin-ad-spend.ts:261` | Reklāmu izdevumi pa dienām | vidējs | nē |
| `lib/unified-mileage.ts:565` | Divu datumu vienā dienā | vidējs (salīdzina epoch dienas UTC) | nē |
| `lib/checkthisreg-pdf-parse.ts:797` | PDF parsing derīgums | zems | nē (tikai PDF, nav mainīts) |
| `lib/dealer-coverage-kb-store.ts:84` | Teksts bāzes metadatos | zems (displejs) | nē |
| `relay/provin-listings/lib/state.mjs:107` | Relay dienas atslēga | jā uz servera | nē (relay deploy atsevišķi) |
| `relay/provin-mnt/*.js` | Nobraukuma datumi | vidējs | nē (ataskaite) |
| `components/b2b-demo/B2bDemoOrdersClient.tsx:171` | Demo dati | zems | nē |
| `components/admin/IrissStaffUsersClient.tsx:80-88` | «Šodien» adminā | zems (klienta lokālā TZ) | nē |
| `components/admin/vin-scan-v4/AdminVinScanV4.tsx:382` | Laika formatējums | vidējs (`getHours` bez TZ) | nē |
| `lib/b2b-topup-invoice.ts:210` | Rēķina HTML datums | nē (jau `Europe/Riga` Intl) | nē |
| `lib/client-report-html.ts` / PDF ceļi | Klienta atskaite | nē (`pdf-dates-europe-riga.test.ts`) | nē (PDF kods netika mainīts) |

## DST (2026)

- **Pavasaris:** 2026-03-29 (pēdējā svētdiena). Tests: `2026-03-28T22:30:00Z` -> `2026-03-29` Rīgā.
- **Rudens:** 2026-10-25. Tests: `2026-10-24T21:30:00Z` -> `2026-10-25` Rīgā.

## Pārbaude

```bash
NODE_OPTIONS='--max-old-space-size=8192' npx tsc --noEmit
npx eslint <mainītie faili>
npx vitest run lib/datetime-timezone-audit.test.ts lib/riga-datetime.test.ts lib/csp-report-store.test.ts lib/csdd-ui-flags.test.ts lib/b2b-topup-invoice.test.ts lib/photo-group-default-title.test.ts lib/admin-iriss-pasutijumi-backup-payload.test.ts lib/iriss-pasutijumi-list-overview.test.ts
```

Ziņai: Andris.