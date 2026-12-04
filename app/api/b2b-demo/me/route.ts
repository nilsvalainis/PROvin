import { requireB2bDemoActor } from "@/lib/b2b-demo-api";
import { mergePrivateNoStoreHeaders, noStoreJson } from "@/lib/http-private-cache";

export const runtime = "nodejs";

export async function GET() {
  const gate = await requireB2bDemoActor();
  if (!gate.ok) {
    return new Response(gate.response.body, {
      status: gate.response.status,
      headers: mergePrivateNoStoreHeaders(gate.response.headers),
    });
  }
  return noStoreJson({
    tenant: gate.actor.tenant,
    user: gate.actor.user,
    role: gate.actor.session.role,
  });
}