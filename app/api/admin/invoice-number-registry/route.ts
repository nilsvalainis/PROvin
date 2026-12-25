import { NextResponse } from "next/server";
import { getAdminSession } from "@/lib/admin-auth";
import {
  applyInvoiceRegistrySeed,
  previewInvoiceRegistrySeed,
  SeedExpectationError,
  type SeedExpectation,
} from "@/lib/invoice-number-registry";
import type { SeedResult } from "@/lib/invoice-number-registry-core";

/**
 * Rēķinu numuru reģistra pirmā aizpilde no esošajiem melnrakstiem.
 * GET - izmēģinājums (neko neraksta). POST `{ expect: { duplicates, gaps, withoutNumber } }` - ieraksta reģistru,
 * ja skaitļi sakrīt ar izmēģinājumu. Pasūtījumus un rēķinus neskar; atkārtota palaišana ir droša.
 */
export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 300;

const NO_STORE = { headers: { "Cache-Control": "private, no-store" } };

const view = (r: SeedResult) => ({
  firstRun: r.firstRun,
  changed: r.changed,
  total: Object.keys(r.next.numbers).length,
  expect: { duplicates: r.duplicates.length, gaps: r.gaps.length, withoutNumber: r.withoutNumber },
  duplicates: r.duplicates,
  gaps: r.gaps,
  conflicts: r.conflicts,
});

function failed(err: unknown) {
  console.error("[invoice-number-registry] failed", err);
  return NextResponse.json({ error: "registry_failed", detail: err instanceof Error ? err.message : "unknown" }, { status: 503 });
}

export async function GET() {
  if (!(await getAdminSession())) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  try {
    return NextResponse.json({ ok: true, dryRun: true, ...view(await previewInvoiceRegistrySeed()) }, NO_STORE);
  } catch (err) {
    return failed(err);
  }
}

function parseExpect(body: unknown): SeedExpectation | null {
  const e = (body as { expect?: Partial<SeedExpectation> } | null)?.expect;
  const ok = (n: unknown): n is number => typeof n === "number" && Number.isInteger(n) && n >= 0;
  return e && ok(e.duplicates) && ok(e.gaps) && ok(e.withoutNumber)
    ? { duplicates: e.duplicates, gaps: e.gaps, withoutNumber: e.withoutNumber }
    : null;
}

export async function POST(req: Request) {
  if (!(await getAdminSession())) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const expect = parseExpect(await req.json().catch(() => null));
  if (!expect) return NextResponse.json({ error: "expect_required" }, { status: 400 });
  try {
    return NextResponse.json({ ok: true, ...view(await applyInvoiceRegistrySeed(expect)) }, NO_STORE);
  } catch (err) {
    if (err instanceof SeedExpectationError) {
      return NextResponse.json({ error: "expectation_mismatch", ...view(err.result) }, { status: 409 });
    }
    return failed(err);
  }
}
