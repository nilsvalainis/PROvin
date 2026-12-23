"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { AdminCollapsibleShell } from "@/components/admin/AdminCollapsibleShell";
import type { KnowledgeUsageSnapshot } from "@/lib/admin-audit-knowledge-items-types";

/** Iemācītais, ko AI saņēma šim pasūtījumam (TRAINING_V2). Izslēgts, nekas nav dots vai neielādējas - bloka nav. */
export function AdminOrderAiKnowledgeUsed({ sessionId }: { sessionId: string }) {
  const [used, setUsed] = useState<KnowledgeUsageSnapshot | null>(null);

  useEffect(() => {
    let cancelled = false;
    setUsed(null);
    void (async () => {
      try {
        const res = await fetch("/api/admin/audit-knowledge", {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "used", sessionId }),
        });
        if (!res.ok) return;
        const data = (await res.json()) as { used?: KnowledgeUsageSnapshot | null };
        if (!cancelled) setUsed(data.used ?? null);
      } catch {
        /* papildu informācija - pasūtījuma darbu netraucē */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [sessionId]);

  if (!used || used.approved.length + used.rejected.length === 0) return null;

  const list = (title: string, rows: KnowledgeUsageSnapshot["approved"]) =>
    rows.length ? (
      <div>
        <p className="font-semibold">{title}</p>
        <ul className="mt-1 list-disc space-y-1 pl-5">
          {rows.map((i) => (
            <li key={i.id}>
              {i.aggregate}: {i.claim}
            </li>
          ))}
        </ul>
      </div>
    ) : null;

  return (
    <AdminCollapsibleShell
      sessionId={sessionId}
      blockId="ai-knowledge-used"
      defaultCollapsed
      disableCollapse={false}
      header={<span className="text-[13px] font-semibold">Ko AI izmantoja šajā atskaitē</span>}
    >
      <div className="space-y-3 px-1 py-3 text-[13px]">
        {list("Apstiprinātās zināšanas", used.approved)}
        {list("Nepareizi apgalvojumi", used.rejected)}
        <Link className="inline-flex min-h-[44px] items-center font-semibold underline" href="/admin/agregatu-zinasanas">
          Labot vai atsaukt
        </Link>
      </div>
    </AdminCollapsibleShell>
  );
}
