# Tiesību eskalācijas un login audits (PROVIN)

Datums: 2025-12-04. Automatizētie pierādījumi: `lib/tiesibu-eskalacija-audits.test.ts`, `lib/b2b-demo-auth.test.ts`, `lib/staff-session-pv.test.ts`, `lib/partner-login-response.test.ts`. Atlikušo parādu skaits: `PRIVESC_KNOWN_DEBT_COUNT` (`lib/privesc-audit-known-debt.ts`).

## Labojumi (PR #1689, otrais solis)

### P1-1 B2B demo

- Autorizācija API un lapās: `gate.actor.user.role` / `actor.user.role` un `b2bDemoEffectiveRole()` (`lib/b2b-demo-users.ts`).
- `resolveB2bDemoActor()` sinhronizē `session.role` ar servera ierakstu (sīkdatnes `owner` vairs neatver tiesības).

### P1-2 Staff `pv`

- `lib/staff-session-pv.ts`: `passwordPv` lietotājam pēc invite/paroles uzstādīšanas; `pv` staff sīkdatnē.
- `getStaffSession()` noraida nesakrītošu `pv` (401 caur `null` aktoru).
- **Pāreja:** ja lietotājam nav `passwordPv` (legacy JSON), sesija bez `pv` joprojām der, lai pēc deploy neizlogotu visus.

### P2 Partner login

- `lib/partner-login-response.ts`: neverificētam un nepareizam - `401` + `invalid_credentials`.
- `emailVerificationRequired: true` tikai pareizai parolei, neverificētam (servera logs: `partner_login_unverified`).
- UI: vispārīgs kļūdas teksts; poga „apstiprini e-pastu” tikai ar `emailVerificationRequired`.

## 1. Tiesību eskalācija (pārbaudes)

- IRISS staff nevar admin-only API (`decideAdminApiAccess`, middleware).
- Staff users API tikai `getAdminSession()`.
- B2B demo: `canManageB2bDemoUsers` tikai ar servera lomu.
- Checkout bez `role` / `isAdmin`.

### Atlikušie parādi

| ID | Prioritāte | Apraksts |
|----|------------|----------|
| `b2b-demo-no-password-version` | P1 | Demo sesijā vēl nav `pv`. |

## 2. Brutālā minēšana

- Admin/staff: rate limit + admin-login-guard; staff konta lockout.
- Partner: vienots login JSON (sk. augstāk); forgot/resend `ok: true`.
- Verify/reset: TTL un vienreizēja lietošana.

### Atlikušie parādi

| ID | Prioritāte | Apraksts |
|----|------------|----------|
| `rate-limit-memory-fallback` | P2 | Lokāls rate limit bez Redis/KV. (lēmums Claude) |

## 3. Sesijas

- Staff: sadaļu sašaurināšana, paroles reset, `pv` pēc jauna uzaicinājuma.
- Partner: `pv` pēc paroles maiņas.

### Atlikušie parādi

| ID | Prioritāte | Apraksts |
|----|------------|----------|
| `partner-session-pv-optional` | P2 | Partnera sesijas bez `pv` pēc paroles maiņas. |
| `env-admin-hmac-no-revoke` | P2 | Env admin HMAC līdz `exp`. (lēmums Claude) |