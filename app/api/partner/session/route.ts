import { clearB2bPartnerServerSession } from "@/lib/b2b-partner-server-session";
import { noStoreJson } from "@/lib/http-private-cache";

export const runtime = "nodejs";

export async function POST() {
  return noStoreJson({ error: "use_login" }, { status: 405, headers: { Allow: "DELETE" } });
}

export async function DELETE() {
  await clearB2bPartnerServerSession();
  return noStoreJson({ ok: true });
}