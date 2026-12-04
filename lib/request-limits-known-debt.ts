/**
 * Zināmais parāds: API pieprasījumu izmērs / resursu patēriņš bez pietiekamas aizsardzības.
 * Katrs ieraksts atbilst vienam `it.todo("P1|P2: …")` testā `request-limits-audit.test.ts`.
 * Mainot skaitu, atjaunini arī `REQUEST_LIMITS_KNOWN_DEBT_COUNT` un `docs/pieprasijumu-limiti-audits.md`.
 */
export type RequestLimitDebtPriority = "P1" | "P2";

export type RequestLimitKnownDebt = {
  id: string;
  routes: string;
  priority: RequestLimitDebtPriority;
  risk: string;
};

export const REQUEST_LIMITS_KNOWN_DEBTS: readonly RequestLimitKnownDebt[] = [
  {
    id: "global-body-50mb",
    routes: "next.config.ts (middlewareClientMaxBodySize, serverActions.bodySizeLimit)",
    priority: "P1",
    risk: "Līdz ~50 MB JSON/multipart visos App Router API maršrutos pirms lietotnes loģikas: atmiņa un Vercel funkcijas laiks. Nepārnesēts uz 50mb liek admin PDF/foto augšupielādes (skat. audits.md).",
  },
  {
    id: "ai-analyze-json-body",
    routes: "POST /api/ai/analyze",
    priority: "P2",
    risk: "Pilns `req.json()` un milzīgs `text` lauks atmiņā; Groq saņem tikai `MAX_INPUT_CHARS` sagriezumu, bet parsēšana jau notikusi.",
  },
  {
    id: "admin-order-draft-patch",
    routes: "PATCH /api/admin/order-draft",
    priority: "P2",
    risk: "Liels workspace / orderEdits JSON bez dokumentēta ķermeņa griesta; masīvi un ligzdoti lauki tiek saglabāti.",
  },
  {
    id: "admin-manual-orders-text",
    routes: "POST /api/admin/manual-orders",
    priority: "P2",
    risk: "`req.text()` + `JSON.parse` bez izmēra robežas.",
  },
  {
    id: "ctr-ingest-json",
    routes: "POST /api/ctr/ingest",
    priority: "P2",
    risk: "Pilns JSON (ieskaitot `chunkBase64`) parsēts pirms `parseCtrDocumentChunk` validācijas.",
  },
] as const;

export const REQUEST_LIMITS_KNOWN_DEBT_COUNT = REQUEST_LIMITS_KNOWN_DEBTS.length;