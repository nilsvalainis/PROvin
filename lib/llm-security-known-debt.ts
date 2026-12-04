/**
 * Zināmais LLM drošības parāds (audits 2025-12-04).
 * Atlikušie punkti — lēmums Claude/Nils pirms implementācijas.
 */

export type LlmSecurityDebtPriority = "P1" | "P2";

export type LlmSecurityKnownDebt = {
  readonly id: string;
  readonly priority: LlmSecurityDebtPriority;
  /** Īss virsraksts testa `it.todo` un dokumentācijai. */
  readonly title: string;
};

export const LLM_SECURITY_KNOWN_DEBTS = [
  {
    id: "copilot-auto-table-writes",
    priority: "P1",
    title:
      "Copilot applyMode=auto un vendor PDF aģents var rakstīt tabulās bez operatora priekšskatījuma (lēmums Claude/Nils)",
  },
  {
    id: "no-per-user-ai-rate-limit",
    priority: "P2",
    title:
      "Nav per-lietotāra / stundas AI izsaukumu limita (izņemot Copilot mēneša USD griestus) — lēmums Claude/Nils",
  },
] as const satisfies readonly LlmSecurityKnownDebt[];

export const LLM_SECURITY_KNOWN_DEBT_COUNT = LLM_SECURITY_KNOWN_DEBTS.length;

export const LLM_SECURITY_KNOWN_DEBT_IDS = LLM_SECURITY_KNOWN_DEBTS.map((d) => d.id);