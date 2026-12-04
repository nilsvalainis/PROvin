# CI/CD un piegādes ķēdes drošības audits (PROVIN)

Statuss: lasīšanas audits + Vitest aizsardzība (`lib/ci-supply-chain-audit.test.ts`). Workflow faili šajā solī netika mainīti.

Atjaunināts: 2026-12-04.

## Kopsavilkums

| Joma | Novērtējums | Piezīme |
|------|-------------|---------|
| GitHub Actions triggeri | Labi | Tikai `pull_request` uz `main`; nav `pull_request_target` / `workflow_run`. |
| Secrets CI | Labi | Workflow neizmanto `secrets.*`; fork PR nesaņem repo secrets. |
| Script injection | Labi | Nav `${{ github.event.* }}` `run` blokos. |
| GITHUB_TOKEN permissions | Uzlabojams (P2) | Nav eksplicīta `permissions: contents: read`. |
| Action pin | Uzlabojams (P2) | `actions/checkout@v4`, `actions/setup-node@v4` (tag, ne SHA). |
| Lockfile CI | Uzlabojams (P2) | `npm install`, ne `npm ci`. |
| Dependabot/Renovate | Trūkst (P2) | Nav konfigurācijas faila. |
| npm lifecycle | Labi | Nav `postinstall` / `preinstall` / `prepare` skriptu. |
| Repo higiēna | Labi | `.gitignore` sedz `.env*`, `*.pem`, `.data/`; nav komitētu atslēgu (skenējums testā). |
| Vercel Preview | Operatīvs risks (P1) | Atkarīgs no Dashboard env un aizsardzības; daļēji kompensē kods. |

Zināmais parāds: **`CI_SUPPLY_CHAIN_KNOWN_DEBT_COUNT = 7`** (sk. `lib/ci-supply-chain-audit.ts`, `KNOWN_SUPPLY_CHAIN_DEBT`).

## 1. GitHub Actions (`.github/workflows/ci.yml`)

### Triggeri un checkout

- **Tikai** `on.pull_request` uz `main`.
- Nav `pull_request_target` (kas fork PR varētu dot write token + secrets kontekstu).
- Nav `workflow_run` ar neticamu koda checkout.
- `actions/checkout@v4` checkoutē PR merge commit kā parasti `pull_request` jobā.

### Permissions

- Nav `permissions:` bloka. GitHub noklusējums publiskam repo PR jobiem parasti ierobežo `GITHUB_TOKEN` (fork PR: read-only, bez secrets).
- **Ieteikums (P2):** pievienot job līmenī `permissions: contents: read`.

### Secrets un fork PR

- Workflow nelasa `secrets.*` un nekonfigurē `env` no secrets.
- Fork PR CI darbojas bez repozitorija secrets (tikai publisks kods + limits).

### Trešo pušu actions

- `actions/checkout@v4`, `actions/setup-node@v4` - piesprausti pie **versijas tag**, ne pilna commit SHA.
- **Risks (P2):** tag pārorientācija (reti, bet supply-chain vadlīnijās ieteicams SHA + Dependabot).

### Script injection

- Nav `run:` ar `${{ github.event.pull_request.title }}` u.tml.

### CI install

- `npm install` (komentārs par lock drift). **P2:** ilgtermiņā `npm ci` + lock uzturēšana.

## 2. Vercel preview un production

### Kur būvē

- `scripts/vercel-ignore-build.sh`: būvē tikai `main` (production) un `pakete/*` (preview bundle).
- Pārējie zari nebūvē Vercel (CI ir GitHub Actions).

### Vides mainīgie

- Vercel atbalsta **Production / Preview / Development** atsevišķi.
- **P1:** ja Production `STRIPE_SECRET_KEY`, `CRON_SECRET`, Dropbox, CSDD u.c. ir arī Preview, preview instance var:
  - apstrādāt Stripe webhook (ja endpoint norādīts uz preview URL),
  - izpildīt `/api/cron/*` ar `Authorization: Bearer CRON_SECRET` (manuāli, pat ja Vercel Cron scheduler sit tikai production).

### Koda aizsardzības (daļējas)

- `VERCEL_ENV === "preview"`: daži rakstītāji neiet (piem. `lib/business-poga-stats-store.ts`, `lib/vin-check-stats-store.ts`).
- `canDispatchOrderAutoIntake()` un līdzīgi: fona darbi tikai `VERCEL_ENV === production`.
- B2B demo seed: preview bez `B2B_DEMO_PREVIEW_SEED=1` neauto-seedo (`lib/b2b-demo-seed-config.ts`).
- Admin parole: produkcijas like vidē bez env - nav dev fallback (`lib/admin-auth.ts`).

### Cron un webhook

- `vercel.json` `crons` - platforma parasti aktivizē tikai **production** deployment.
- Maršruti paši bieži pārbauda tikai `CRON_SECRET`, ne `VERCEL_ENV` (sk. `app/api/cron/csdd-paid-auto/route.ts` u.c.).
- Dropbox webhook: HMAC ar `DROPBOX_APP_SECRET` (`app/api/webhooks/dropbox-pavadzimes/route.ts`).
- Stripe webhook: signing secret (`STRIPE_WEBHOOK_SECRET`).

### Preview aizsardzība

- Nav repo kodā. **P1:** Vercel Deployment Protection / atsevišķi preview parole vai IP; atsevišķi Preview env bez live atslēgām.

## 3. Repo higiēna

| Pārbaude | Rezultāts |
|----------|-----------|
| `.env*` komitēts | Nav (tikai `.env.example`) |
| `*.pem` | Nav repozitorijā |
| Stripe `sk_live_…` pattern failos | Nav (testa skenējums) |
| `-----BEGIN PRIVATE KEY-----` | Nav |
| `.gitignore` | Ir `.env`, `.env*`, `*.pem`, `tmp/`, `.data/` |

Testos un fixtures parasti `example.com`, `010101-12345`, sintētiski VIN; personas datu eksports auditā netiek citēts.

## 4. Dependabot / Renovate / npm

- Nav `.github/dependabot.yml` un nav Renovate faila - **P2**.
- `package.json`: nav `postinstall` / `preinstall` / `prepare` - labi.

## 5. Automatizācija repozitorijā

- Tīrā loģika: `lib/ci-supply-chain-audit.ts`.
- Testi: `lib/ci-supply-chain-audit.test.ts` (parsē workflow bez jaunas YAML bibliotēkas).
- Zināmais parāds dokumentēts ar `it.todo` (P1/P2) un `CI_SUPPLY_CHAIN_KNOWN_DEBT_COUNT`.

## Nākamie soļi (ārpus šī PR darba scope)

1. P2: SHA-pin actions + `permissions: contents: read` + `npm ci`.
2. P2: Dependabot npm + GitHub Actions.
3. P1: Vercel - Preview env tukšs vai test atslēgas; Deployment Protection; cron route `VERCEL_ENV === production"` vai atsevišķs preview `CRON_SECRET`.
4. Periodiski palaist `npm test -- lib/ci-supply-chain-audit.test.ts` pēc workflow izmaiņām.