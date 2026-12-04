import { redirect } from "next/navigation";
import { resolveB2bDemoActor, type B2bDemoActor } from "@/lib/b2b-demo-auth";
import { ensureB2bDemoSeed } from "@/lib/b2b-demo-seed";
import { buildB2bDemoLoginRedirect } from "@/lib/session-expiry-client";

export async function requireB2bDemoPageActor(intendedPath?: string): Promise<B2bDemoActor> {
  await ensureB2bDemoSeed();
  const actor = await resolveB2bDemoActor();
  if (!actor) redirect(buildB2bDemoLoginRedirect(intendedPath));
  return actor;
}
