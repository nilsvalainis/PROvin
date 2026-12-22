import { NextResponse } from "next/server";
import { catalogProblem, parseCsddCatalog } from "@/lib/iriss-csdd-catalog";
import { saveCsddCatalog } from "@/lib/iriss-csdd-catalog-store";
import { irissAivarsApiTokenConfigured, verifyIrissAivarsApiToken } from "@/lib/iriss-aivars-api-token";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const NO_STORE = { headers: { "Cache-Control": "private, no-store" } };
/** Vercel pieprasījuma robeža ir 4,5 MB. */
const MAX_BODY_BYTES = 4_000_000;

/** Hetzner (scripts/iriss-ttr/csdd-catalog-read.mjs --push): nolasītās CSDD markas, modeļi, nodaļas un adreses. */
export async function POST(req: Request) {
  if (!irissAivarsApiTokenConfigured()) return NextResponse.json({ error: "not_configured" }, { status: 503, ...NO_STORE });
  if (!verifyIrissAivarsApiToken(req.headers.get("authorization"))) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401, ...NO_STORE });
  }
  const text = await req.text();
  if (text.length > MAX_BODY_BYTES) return NextResponse.json({ error: "too_large" }, { status: 413, ...NO_STORE });
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return NextResponse.json({ error: "invalid_json" }, { status: 400, ...NO_STORE });
  }
  const next = parseCsddCatalog(raw);
  // Nepilnu vai pārāk lielu sarakstu nepieņem: vecais katalogs paliek, kāds bija.
  const problem = catalogProblem(raw, next);
  if (problem) return NextResponse.json({ error: problem }, { status: 400, ...NO_STORE });
  const saved = await saveCsddCatalog(next);
  return NextResponse.json(
    { ok: true, makes: saved.makes.length, makesWithModels: Object.keys(saved.models).length, offices: saved.offices.length, addresses: saved.addresses.length },
    NO_STORE,
  );
}
