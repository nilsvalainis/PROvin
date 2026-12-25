"use client";

import { adminErrorLv } from "@/lib/admin-error-lv";
import { Timer, X } from "lucide-react";
import { useCallback, useState } from "react";
import { AdminBodyPortal } from "@/components/admin/AdminBodyPortal";
import { useModalBackdropClose } from "@/hooks/useModalBackdropClose";
import { useAdminScrollLock } from "@/lib/admin-scroll-lock";
import { URGENT_DEFAULT_SETTINGS, type UrgentSettings } from "@/lib/urgent-order";

const btn =
  "inline-flex h-8 items-center gap-1 whitespace-nowrap rounded-lg bg-[#e9e9ee] px-2.5 text-[12.5px] font-semibold text-[#1d1d1f] transition hover:bg-[#dedee3]";
const fieldLabel = "mb-1 block text-[11px] font-semibold uppercase tracking-[0.06em] text-[#8e8e93]";
const inputClass =
  "h-10 w-full rounded-lg border border-[#e5e5ea] bg-[#f5f5f7] px-3 text-[14px] text-[#1d1d1f] outline-none focus:border-[#1d1d1f] focus:bg-white";

function Switch({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className="flex min-h-[48px] w-full items-center justify-between gap-3 rounded-xl bg-[#f5f5f7] px-3 text-left text-[14px] font-medium text-[#1d1d1f]"
    >
      <span>{label}</span>
      <span className={`relative h-[26px] w-[44px] shrink-0 rounded-full transition ${checked ? "bg-[#1d1d1f]" : "bg-[#d1d1d6]"}`} aria-hidden>
        <span className={`absolute top-[3px] h-5 w-5 rounded-full bg-white shadow transition ${checked ? "left-[21px]" : "left-[3px]"}`} />
      </span>
    </button>
  );
}

/** «Steidzami» iestatījumi (Nils 05.12): slēdzis, robežlaiks, auditu dienas limits, automātiskā atmaksa. */
export function AdminUrgentSettingsButton({ variant = "toolbar" }: { variant?: "toolbar" | "sheet" } = {}) {
  const [open, setOpen] = useState(false);
  useAdminScrollLock(open);
  const [settings, setSettings] = useState<UrgentSettings>(URGENT_DEFAULT_SETTINGS);
  const [limitText, setLimitText] = useState(String(URGENT_DEFAULT_SETTINGS.auditDailyLimit));
  const [auditsToday, setAuditsToday] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  const openDialog = useCallback(async () => {
    setOpen(true);
    setError(null);
    setSaved(false);
    setLoading(true);
    try {
      const res = await fetch("/api/admin/urgent-settings", { credentials: "include", cache: "no-store" });
      const data = (await res.json().catch(() => ({}))) as { settings?: UrgentSettings; auditsToday?: number | null; error?: string };
      if (!res.ok || !data.settings) throw new Error(data.error || "Neizdevās ielādēt.");
      setSettings(data.settings);
      setLimitText(String(data.settings.auditDailyLimit));
      setAuditsToday(typeof data.auditsToday === "number" ? data.auditsToday : null);
    } catch (e) {
      setError(adminErrorLv(e, "Neizdevās ielādēt."));
    } finally {
      setLoading(false);
    }
  }, []);

  const close = useCallback(() => setOpen(false), []);
  const backdropClose = useModalBackdropClose(close);

  const save = useCallback(async () => {
    setSaving(true);
    setError(null);
    setSaved(false);
    try {
      const res = await fetch("/api/admin/urgent-settings", {
        method: "PUT",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...settings, auditDailyLimit: Number(limitText) }),
      });
      const data = (await res.json().catch(() => ({}))) as { settings?: UrgentSettings; error?: string };
      if (!res.ok || !data.settings) throw new Error(data.error || "Neizdevās saglabāt.");
      setSettings(data.settings);
      setSaved(true);
    } catch (e) {
      setError(adminErrorLv(e, "Neizdevās saglabāt."));
    } finally {
      setSaving(false);
    }
  }, [limitText, settings]);

  return (
    <>
      <button type="button" className={btn} onClick={() => void openDialog()} title="Steidzami" aria-label="Steidzami">
        <Timer className="h-3.5 w-3.5" strokeWidth={2.5} aria-hidden />
        <span className={variant === "sheet" ? "" : "hidden sm:inline"}>{variant === "sheet" ? "Steidzamo pasūtījumu iestatījumi" : "Steidzami"}</span>
      </button>
      {open ? (
        <AdminBodyPortal>
          <div
            className="fixed inset-0 z-[50] flex items-end justify-center bg-black/45 p-3 pb-[max(1rem,env(safe-area-inset-bottom))] sm:items-center sm:p-6"
            role="presentation"
            {...backdropClose}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="urgent-settings-title"
              className="max-h-[92dvh] w-full max-w-[400px] overflow-y-auto rounded-2xl bg-white p-5 shadow-2xl"
              onClick={(e) => e.stopPropagation()}
              data-urgent-settings
            >
              <div className="flex items-start justify-between gap-3">
                <h2 id="urgent-settings-title" className="text-[18px] font-semibold tracking-tight text-[#1d1d1f]">
                  Steidzami
                </h2>
                <button
                  type="button"
                  aria-label="Aizvērt"
                  className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-[#f2f2f7] text-[#1d1d1f]"
                  onClick={close}
                >
                  <X className="h-4 w-4" strokeWidth={2} aria-hidden />
                </button>
              </div>
              <div className={`mt-4 space-y-3${loading ? " pointer-events-none opacity-50" : ""}`}>
                <Switch
                  label={settings.enabled ? "Steidzami ieslēgts" : "Steidzami izslēgts"}
                  checked={settings.enabled}
                  onChange={(enabled) => setSettings((s) => ({ ...s, enabled }))}
                />
                <div className="grid grid-cols-2 gap-3">
                  <label>
                    <span className={fieldLabel}>Robežlaiks</span>
                    <input
                      type="time"
                      className={inputClass}
                      value={settings.cutoff}
                      onChange={(e) => setSettings((s) => ({ ...s, cutoff: e.target.value }))}
                    />
                  </label>
                  <label>
                    <span className={fieldLabel}>Auditi dienā</span>
                    <input
                      type="number"
                      inputMode="numeric"
                      min={0}
                      max={50}
                      className={inputClass}
                      value={limitText}
                      onChange={(e) => setLimitText(e.target.value)}
                    />
                  </label>
                </div>
                {auditsToday != null ? (
                  <p className="text-[13px] text-[#6e6e73]" data-urgent-today>
                    Šodien steidzamie auditi: {auditsToday} no {settings.auditDailyLimit}
                  </p>
                ) : null}
                <Switch
                  label="Automātiskā atmaksa"
                  checked={settings.autoRefund}
                  onChange={(autoRefund) => setSettings((s) => ({ ...s, autoRefund }))}
                />
              </div>
              {error ? (
                <p className="mt-3 text-[13px] font-medium text-[#d70015]" role="alert">
                  {error}
                </p>
              ) : null}
              <button
                type="button"
                disabled={saving || loading}
                onClick={() => void save()}
                className="mt-4 inline-flex h-11 w-full items-center justify-center rounded-xl bg-[#1d1d1f] text-[14px] font-semibold text-white disabled:opacity-60"
              >
                {saving ? "Saglabā..." : saved ? "Saglabāts ✓" : "Saglabāt"}
              </button>
            </div>
          </div>
        </AdminBodyPortal>
      ) : null}
    </>
  );
}
