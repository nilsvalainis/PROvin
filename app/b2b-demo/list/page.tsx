import { B2bDemoShell } from "@/components/b2b-demo/B2bDemoShell";
import { B2B_DEMO_APP_PREFIX } from "@/lib/b2b-demo-host";
import { requireB2bDemoPageActor } from "@/lib/b2b-demo-page";

export const dynamic = "force-dynamic";

export default async function B2bDemoClientFiltersPage() {
  const actor = await requireB2bDemoPageActor(`${B2B_DEMO_APP_PREFIX}/list`);
  return (
    <B2bDemoShell tenantName={actor.tenant.name} userName={actor.user.name} role={actor.session.role}>
      <h1 className="mb-3 text-xl font-semibold">Klientu filtri</h1>
      <p className="max-w-2xl text-sm leading-relaxed text-slate-600">
        Šeit būs šī dīlera sludinājumu filtri, izolēti ar tenant_id. Modulis vēl nav ieslēgts. Citu dīleru dati šeit
        nav redzami.
      </p>
    </B2bDemoShell>
  );
}
