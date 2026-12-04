"use client";

import { useCallback, useEffect, useState } from "react";

import type { AuctionTextTranslationItem } from "@/lib/auction-text-translations";

/**
 * Izsoļu aprakstu saglabātie tulkojumi (02.12, Nils): oriģināls + tulkojums, labojams. Tukšs - nekas netiek rādīts.
 * Tulkojumi rodas PDF būves brīdī (AUDITS / «Izsoļu arhīvs») un tiek saglabāti; labotos automātika nepārraksta.
 */
export function AdminAuctionTextTranslations({ sessionId, editable }: { sessionId: string; editable: boolean }) {
  const [items, setItems] = useState<AuctionTextTranslationItem[]>([]);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/admin/auction-text-translate?sessionId=${encodeURIComponent(sessionId)}`, { credentials: "include" });
      const data = (await res.json().catch(() => null)) as { items?: AuctionTextTranslationItem[] } | null;
      if (res.ok && Array.isArray(data?.items)) setItems(data.items);
    } catch {
      /* nav kritiski */
    }
  }, [sessionId]);

  useEffect(() => {
    void load();
  }, [load]);

  if (items.length === 0) return null;

  const keyOf = (it: AuctionTextTranslationItem) => `${it.lang}|${it.source}`;

  const save = async (it: AuctionTextTranslationItem, text: string) => {
    const k = keyOf(it);
    setBusy(k);
    setError("");
    try {
      const res = await fetch("/api/admin/auction-text-translate", {
        method: "PATCH",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sessionId, lang: it.lang, source: it.source, text }),
      });
      const data = (await res.json().catch(() => null)) as { items?: AuctionTextTranslationItem[] } | null;
      if (!res.ok || !Array.isArray(data?.items)) {
        setError("Neizdevās saglabāt");
        return;
      }
      setItems(data.items);
      setDrafts((d) => {
        const next = { ...d };
        delete next[k];
        return next;
      });
    } finally {
      setBusy("");
    }
  };

  return (
    <details className="mt-3 min-w-0 rounded-md border border-slate-200 px-3 py-2" data-testid="auction-text-translations">
      <summary className="cursor-pointer text-[11px] font-semibold uppercase tracking-wide text-[var(--color-provin-muted)]">
        Izsoļu aprakstu tulkojumi ({items.length})
      </summary>
      {error ? <p className="mt-2 text-[12px] font-medium text-red-700">{error}</p> : null}
      <ul className="mt-2 space-y-3">
        {items.map((it) => {
          const k = keyOf(it);
          const draft = drafts[k];
          const value = draft ?? it.text;
          return (
            <li key={k} className="min-w-0 border-b border-slate-100 pb-3 last:border-b-0">
              <p className="text-[11px] text-[var(--color-provin-muted)]">
                {it.lang.toUpperCase()} · {it.edited ? "labots" : it.model || "AI"}
              </p>
              <p className="mt-1 whitespace-pre-wrap text-[12px] leading-snug text-slate-600">{it.source}</p>
              {editable ? (
                <>
                  <textarea
                    className="mt-1 w-full rounded border border-slate-300 px-2 py-1 text-[12px] leading-snug"
                    rows={Math.min(6, Math.max(2, Math.ceil(value.length / 90)))}
                    value={value}
                    onChange={(e) => setDrafts((d) => ({ ...d, [k]: e.target.value }))} aria-label="Tulkojuma teksts"/>
                  <div className="mt-1 flex gap-2">
                    <button
                      type="button"
                      className="rounded border border-slate-300 px-2 py-0.5 text-[12px] font-medium disabled:opacity-50"
                      disabled={busy === k || draft == null || !draft.trim() || draft === it.text}
                      onClick={() => void save(it, draft ?? "")}
                    >
                      Saglabāt
                    </button>
                    <button
                      type="button"
                      className="rounded border border-slate-300 px-2 py-0.5 text-[12px] font-medium text-red-700 disabled:opacity-50"
                      disabled={busy === k}
                      onClick={() => void save(it, "")}
                    >
                      Dzēst
                    </button>
                  </div>
                </>
              ) : (
                <p className="mt-1 whitespace-pre-wrap text-[12px] leading-snug">{it.text}</p>
              )}
            </li>
          );
        })}
      </ul>
    </details>
  );
}
