"use client";

import { adminErrorLv } from "@/lib/admin-error-lv";
import { useRouter } from "next/navigation";
import { useCallback, useState } from "react";
import { Loader2, Plus } from "lucide-react";

/**
 * Izveido tukšu manuālo pasūtījumu (pasūtījumiem, kas neienāk caur tiešsaistes formu)
 * un uzreiz to atver.
 */
export function AdminCreateManualOrderButton({ compact = false }: { compact?: boolean }) {
  const router = useRouter();
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const onCreate = useCallback(async () => {
    setCreating(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/manual-orders", { method: "POST" });
      const data = (await res.json().catch(() => ({}))) as { error?: unknown; record?: { id?: unknown } };
      if (!res.ok) {
        setError(typeof data.error === "string" ? data.error : "Neizdevās izveidot pasūtījumu");
        return;
      }
      // Jauno pasūtījumu atver uzreiz (agrāk tas palika neredzams - saraksts datorā neatjaunojās).
      const id = typeof data.record?.id === "string" ? data.record.id : "";
      if (id) {
        router.push(`/admin/orders/${encodeURIComponent(id)}`);
        return;
      }
      router.refresh();
    } catch (e) {
      setError(adminErrorLv(e, "Tīkla kļūda"));
    } finally {
      setCreating(false);
    }
  }, [router]);

  return (
    <div className={compact ? "relative" : "flex flex-col items-end gap-1"}>
      <button
        type="button"
        onClick={() => void onCreate()}
        disabled={creating}
        className={compact
          ? "inline-flex h-8 items-center gap-1 whitespace-nowrap rounded-lg bg-[#1d1d1f] px-2.5 text-[12.5px] font-semibold text-white shadow-sm transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60 max-md:h-9 max-md:w-9 max-md:rounded-full max-md:bg-[var(--fill-secondary)] max-md:px-0 max-md:text-[0px] max-md:text-[var(--label)] max-md:shadow-none"
          : "inline-flex items-center gap-1.5 rounded-full border border-slate-200/90 bg-white px-3.5 py-1.5 text-xs font-semibold text-[var(--color-provin-accent)] shadow-sm transition hover:border-[var(--color-provin-accent)]/35 hover:bg-[var(--color-provin-accent-soft)]/40 disabled:cursor-not-allowed disabled:opacity-60"}
        title="Izveidot tukšu pasūtījumu manuāli (piem., individuālam piedāvājumam)"
      >
        {creating ? (
          <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />
        ) : (
          <Plus className="h-3.5 w-3.5" strokeWidth={2.5} aria-hidden />
        )}
        {compact ? <span className="hidden sm:inline">Jauns</span> : "Jauns manuālais pasūtījums"}
      </button>
      {error ? <p className={compact ? "absolute right-0 top-8 z-10 w-[240px] rounded-lg bg-white p-2 text-right text-[11px] leading-snug text-red-600 shadow-lg" : "max-w-[260px] text-right text-[10px] leading-snug text-red-600"}>{error}</p> : null}
    </div>
  );
}
