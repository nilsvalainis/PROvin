/**
 * Zināmie tiesību eskalācijas un auth parādi (audits, ne labojumi).
 * Skaitītāju sinhronizē `lib/tiesibu-eskalacija-audits.test.ts`.
 */

export type PrivescAuditDebtSeverity = "P1" | "P2";

export type PrivescAuditDebt = {
  id: string;
  severity: PrivescAuditDebtSeverity;
  /** Īss virsraksts testa `it.todo` rindai */
  title: string;
};

export const PRIVESC_KNOWN_DEBT_ITEMS: readonly PrivescAuditDebt[] = [
  {
    id: "b2b-demo-session-role",
    severity: "P1",
    title:
      "B2B demo API (`/api/b2b-demo/users` u.c.) autorizācijai lieto `session.role` no sīkdatnes, ne `user.role` no tenanta. Ja lomu maiņa tiks pievienota bez sesijas atsaukšanas, risks palielinās.",
  },
  {
    id: "b2b-demo-no-password-version",
    severity: "P1",
    title:
      "B2B demo sesijā nav paroles versijas (`pv`). Pēc paroles maiņas (ja tiks pievienota) vecās parakstītās sesijas varētu palikt derīgas.",
  },
  {
    id: "partner-login-email-unverified",
    severity: "P2",
    title:
      "Partnera login atgriež `email_unverified` (403), bet nepareizam e-pastam/parolei `invalid_credentials` (401). Atšķirība ļauj uzskaitīt neverificētus kontus.",
  },
  {
    id: "partner-session-pv-optional",
    severity: "P2",
    title:
      "Partnera sesijas bez `pv` joprojām tiek pieņemtas pēc paroles maiņas (`isB2bPartnerSessionPasswordCurrent` atgriež true, ja `pv` nav).",
  },
  {
    id: "rate-limit-memory-fallback",
    severity: "P2",
    title:
      "Bez Upstash/Vercel KV rate limit ir lokāls katrai instances (`rate-limit-memory`). Brutālā minēšana ir vājāka, ja pieprasījumi sadalās starp instancēm.",
  },
  {
    id: "env-admin-hmac-no-revoke",
    severity: "P2",
    title:
      "Env administratora HMAC sesija (bez Google `sid`) nav centrāli atsaucama, mainot `ADMIN_PASSWORD`. Vecās sīkdatnes derīgas līdz `exp`.",
  },
] as const;

export const PRIVESC_KNOWN_DEBT_COUNT = PRIVESC_KNOWN_DEBT_ITEMS.length;