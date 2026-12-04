/**
 * Zināmais LLM drošības parāds (audits 2025-12-04).
 * Labojumi nākamajos PR — šeit tikai uzskaite un tests `LLM_SECURITY_KNOWN_DEBT_COUNT`.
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
    id: "copilot-untrusted-audit-context",
    priority: "P1",
    title:
      "Order Copilot: sistēmas prompts bez UNTRUSTED_DATA_RULE; audita konteksts un avotu tabulas promptā nav <data> blokos",
  },
  {
    id: "order-context-listing-paste",
    priority: "P1",
    title:
      "buildAiOrderContextText: listingPasteRaw un līdzīgs ārējs sludinājuma teksts nav wrapUntrustedData (prompt injection)",
  },
  {
    id: "copilot-auto-table-writes",
    priority: "P1",
    title:
      "Copilot applyMode=auto un vendor PDF aģents var rakstīt tabulās bez operatora priekšskatījuma (augsta confidence / onlyAuto:false)",
  },
  {
    id: "iriss-apraksti-translate-untrusted",
    priority: "P1",
    title:
      "iriss-offer-apraksti-translate: ārējais izsoles apraksts user promptā bez neutralizācijas un UNTRUSTED_DATA_RULE",
  },
  {
    id: "listing-peek-no-demo-guard",
    priority: "P1",
    title: "POST /api/admin/ai/listing-peek-comment nav assertAiAllowedForSession (izmaksu ļaunprātība ar admin sesiju)",
  },
  {
    id: "admin-ai-error-detail-leak",
    priority: "P2",
    title:
      "Vairāki admin AI maršruti atgriež error.detail ar Error.message (iekšējais teksts operatora UI / tīklā)",
  },
  {
    id: "analyze-groq-key-console",
    priority: "P2",
    title: "POST /api/ai/analyze žurnālē console.log par GROQ_API_KEY esamību",
  },
  {
    id: "no-per-user-ai-rate-limit",
    priority: "P2",
    title: "Nav per-lietotāra / stundas AI izsaukumu limita (izņemot Copilot mēneša USD griestus)",
  },
  {
    id: "ai-polish-lv-no-order-guard",
    priority: "P2",
    title: "POST /api/admin/ai-polish-lv nav assertAiAllowedForSession (jebkurš admin var masveidā saukt AI)",
  },
] as const satisfies readonly LlmSecurityKnownDebt[];

export const LLM_SECURITY_KNOWN_DEBT_COUNT = LLM_SECURITY_KNOWN_DEBTS.length;

export const LLM_SECURITY_KNOWN_DEBT_IDS = LLM_SECURITY_KNOWN_DEBTS.map((d) => d.id);