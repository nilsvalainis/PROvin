"use client";

import { adminErrorLv } from "@/lib/admin-error-lv";
import { useState } from "react";
import {
  orderVinPlateFailLabel,
  orderVinPlateResolutionIsFailed,
  type OrderVinPlateResolution,
} from "@/lib/order-vin-plate-resolution";

type Props = {
  sessionId: string;
  resolution: OrderVinPlateResolution | null | undefined;
  licensePlate?: string | null;
  onResolved?: () => void;
};

export function AdminOrderVinPlateResolutionBanner({
  sessionId,
  resolution,
  licensePlate,
  onResolved,
}: Props) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const plate = resolution?.plate || licensePlate?.trim() || "";
  const showFailed = orderVinPlateResolutionIsFailed(resolution) && plate;

  if (!showFailed) return null;

  const retry = async () => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/order-plate-vin-resolve", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sessionId }),
      });
      const body = (await res.json().catch(() => ({}))) as {
        effectiveVin?: string | null;
        error?: string;
        reason?: string;
      };
      if (!res.ok) {
        setError(adminErrorLv(body.error, "Neizdevās atkārtot CSDD pieprasījumu."));
        return;
      }
      if (body.reason === "in_progress") {
        setError("CSDD vaicājums jau notiek - pārbaudi pēc minūtes.");
        return;
      }
      // Atrasts VIN vai jauns kļūdas iemesls - lapa no servera (VIN lauks, avoti, dīlera ielase).
      if (body.effectiveVin && onResolved) onResolved();
      else window.location.reload();
    } catch {
      setError("Neizdevās atkārtot CSDD pieprasījumu.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2"
      role="status"
    >
      <div className="min-w-0 text-[11px] leading-snug text-red-800">
        <span className="font-semibold text-red-700">{orderVinPlateFailLabel(plate, resolution?.failKind)}</span>
        {resolution?.message ? <span className="mt-0.5 block">{resolution.message}</span> : null}
        {error ? <span className="mt-1 block text-red-700">{error}</span> : null}
      </div>
      <button
        type="button"
        className="shrink-0 rounded-md border border-red-300 bg-white px-2.5 py-1 text-[11px] font-medium text-red-800 hover:bg-red-100 disabled:opacity-50"
        disabled={busy}
        onClick={() => void retry()}
      >
        {busy ? "Meklē…" : "Mēģināt vēlreiz"}
      </button>
    </div>
  );
}
