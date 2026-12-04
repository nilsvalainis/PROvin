# Tiesību eskalācijas un login audits (PROVIN)

Datums: 2025-12-04. Šis dokuments apkopo **auditu**, ne labojumus. Automatizētie pierādījumi: `lib/tiesibu-eskalacija-audits.test.ts`. Zināmo parādu skaits: `PRIVESC_KNOWN_DEBT_COUNT` (`lib/privesc-audit-known-debt.ts`).

## 1. Tiesību eskalācija

### Kas ir aizsargāts (testos apstiprināts)

- **IRISS darbinieks** nevar sasniegt `/api/admin/staff/users`, ziņu veidnes, manuālos pasūtījumus, VIN vēsturi u.c. admin-only prefiksus, pat ar visām `IRISS_SECTIONS` (`decideAdminApiAccess`, middleware `decideAdminApiGate`).
- **Staff lietotāju API** (`POST /api/admin/staff/users`) izsauc tikai `getAdminSession()` - staff sesija saņem 401.
- **Uzaicinājumi** izveido tikai `logistics` lomu ar konkrētām sadaļām; klients nevar iestatīt `role: admin` bez derīga `sections` masīva.
- **B2B demo**: tikai `owner` var pievienot darbiniekus (`canManageB2bDemoUsers`); `employee` saņem kļūdu.
- **Publiskais checkout** (`/api/checkout`) tipā nav `role` / `isAdmin` lauku.
- Papildu matrica: `lib/staff-api-role-matrix.test.ts`, `lib/admin-access-matrix.test.ts`, `lib/iriss-staff-api-live-sections.test.ts`.

### Zināmie parādi (P1/P2)

| ID | Prioritāte | Apraksts |
|----|------------|----------|
| `b2b-demo-session-role` | P1 | B2B demo maršruti autorizācijai lieto `session.role` no sīkdatnes, nevis `user.role` no krātuves. |
| `b2b-demo-no-password-version` | P1 | Demo sesijā nav partnera tipa `pv`; paroles maiņa nenovāks vecās sesijas. |

## 2. Brutālā minēšana un uzskaitīšana

### Admin un IRISS staff login

- `/api/admin/login`: IP un konta rate limit (`checkRateLimit`), Blob/kopīgs `admin-login-guard` (aizture no 3. neveiksmes, 15 min bloķēšana no 10.), vienots teksts `Nepareizs lietotājvārds vai parole` (izņemot 2FA un lockout 429).
- Staff konta bloķēšana pēc `STAFF_LOGIN_MAX_ATTEMPTS` (`lib/staff-store`).

### Partneri

- Login: Turnstile pirms limita, IP un konta rate limit, `invalid_credentials` pret nepareizu paroli.
- Forgot / verify resend: vienmēr `ok: true` (mazāk enumeration).
- Verify un reset tokeni: TTL (`B2B_EMAIL_VERIFY_TTL_MS` u.c.), `consumeB2bPartnerVerifyToken` vienreizējai lietošanai.

### B2B demo

- `/api/b2b-demo/login`: IP rate limit; kļūda `Nepareizs e-pasts vai parole.` (neatklāj, vai eksistē).

### Zināmie parādi

| ID | Prioritāte | Apraksts |
|----|------------|----------|
| `partner-login-email-unverified` | P2 | `email_unverified` atšķiras no `invalid_credentials`. |
| `rate-limit-memory-fallback` | P2 | Bez Redis/KV limits ir lokāls katrai Vercel instancei. |

## 3. Sesijas pēc lomas noņemšanas vai paroles maiņas

### Kas strādā

- **Staff sadaļu sašaurināšana** (`setStaffSections`): aktīvās servera sesijas tiek atsauktas; `resolveLiveStaffSession` atgriež `null`.
- **Staff paroles atiestatīšana** (`resetStaffPassword`): sesijas atsauktas, vecais invites invalidēts (sk. `lib/staff-store.test.ts`).
- **Partneris**: sesijā glabājas `pv`; jaunā parole invalidē citas ierīces (`isB2bPartnerSessionPasswordCurrent`).
- **Staff uzaicinājuma tokens**: vienreizēji, 24 h TTL.

### Zināmie parādi

| ID | Prioritāte | Apraksts |
|----|------------|----------|
| `partner-session-pv-optional` | P2 | Sesijas bez `pv` paliek derīgas pēc paroles maiņas. |
| `env-admin-hmac-no-revoke` | P2 | Env admin HMAC sesija nav centrāli atsaucama līdz `exp`. |

## Nākamie soļi (ārpus šī audita)

- Labot P1 parādus pirms B2B demo lomu/paroles maiņas funkcijām produkcijā.
- P2: vienot partnera login kļūdas, obligāts `pv` jaunām partnera sesijām, dokumentēt Redis prasību rate limitam.