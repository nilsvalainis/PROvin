"use client";

import { useCallback, useEffect, useState } from "react";
import { IrissSaitesSection } from "@/components/admin/iriss-saites/IrissSaitesSection";
import "./iriss-saites.css";
import {
  buildIrissCarShareMessage,
  buildIrissCarShareWhatsAppUrl,
  type IrissSaitesView,
} from "@/lib/iriss-car-share";
import {
  OPERATOR_COPY_FAILED_LV,
  OPERATOR_LOAD_FAILED_LV,
  OPERATOR_SAVE_FAILED_LV,
} from "@/lib/operator-action-feedback";

type From = "autoparks" | "logistics";

function apiPath(from: From, id: string): string {
  if (from === "autoparks") {
    return `/api/admin/iriss-autoparks-v2/pamatdati/${encodeURIComponent(id)}/saite`;
  }
  return `/api/admin/iriss-logistics/orders/${encodeURIComponent(id)}/saite`;
}

export function IrissSaitesPanel({ from, id, vehicle = "" }: { from: From; id: string; vehicle?: string }) {
  const [view, setView] = useState<IrissSaitesView | null>(null);
  const [title, setTitle] = useState(vehicle);
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [actionError, setActionError] = useState("");

  const loadView = useCallback(() => {
    setLoading(true);
    setLoadError("");
    let off = false;
    void fetch(apiPath(from, id), { credentials: "include", cache: "no-store" })
      .then(async (r) => {
        if (!r.ok) return null;
        return (await r.json()) as { view?: IrissSaitesView; vehicle?: string };
      })
      .then((body) => {
        if (off) return;
        if (!body?.view) {
          setLoadError(OPERATOR_LOAD_FAILED_LV);
          setView(null);
          return;
        }
        setView(body.view);
        if (body.vehicle) setTitle(body.vehicle);
      })
      .catch(() => {
        if (!off) {
          setLoadError(OPERATOR_LOAD_FAILED_LV);
          setView(null);
        }
      })
      .finally(() => {
        if (!off) setLoading(false);
      });
    return () => {
      off = true;
    };
  }, [from, id]);

  useEffect(() => loadView(), [loadView]);

  const copyUrl = useCallback(() => {
    if (!view?.share) return;
    setActionError("");
    const url = `${window.location.origin}${view.share.path}`;
    void navigator.clipboard.writeText(url).then(
      () => {
        setCopied(true);
        window.setTimeout(() => setCopied(false), 1600);
      },
      () => {
        setCopied(false);
        setActionError(OPERATOR_COPY_FAILED_LV);
      },
    );
  }, [view]);

  const openWhatsApp = useCallback(() => {
    if (!view?.share) return;
    const url = `${window.location.origin}${view.share.path}`;
    const text = buildIrissCarShareMessage({ url, vehicle: title });
    const href = buildIrissCarShareWhatsAppUrl(view.phone, text);
    window.open(href, "_blank", "noopener,noreferrer");
    setBusy(true);
    setActionError("");
    void fetch(apiPath(from, id), {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "sent" }),
    })
      .then(async (r) => {
        if (!r.ok) {
          setActionError(OPERATOR_SAVE_FAILED_LV);
          return null;
        }
        return (await r.json()) as { view?: IrissSaitesView };
      })
      .then((body) => {
        if (body?.view) setView(body.view);
      })
      .catch(() => setActionError(OPERATOR_SAVE_FAILED_LV))
      .finally(() => setBusy(false));
  }, [from, id, title, view]);

  const createShare = useCallback(() => {
    setBusy(true);
    setActionError("");
    void fetch(apiPath(from, id), {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "create" }),
    })
      .then(async (r) => {
        if (!r.ok) {
          setActionError(OPERATOR_SAVE_FAILED_LV);
          return null;
        }
        return (await r.json()) as { view?: IrissSaitesView };
      })
      .then((body) => {
        if (body?.view) setView(body.view);
        else setActionError(OPERATOR_SAVE_FAILED_LV);
      })
      .catch(() => setActionError(OPERATOR_SAVE_FAILED_LV))
      .finally(() => setBusy(false));
  }, [from, id]);

  if (loading) {
    return (
      <section className="iriss-saite" aria-label="Saites">
        <p className="iriss-saite-note" role="status">
          Ielādē…
        </p>
      </section>
    );
  }

  if (loadError || !view) {
    return (
      <section className="iriss-saite" aria-label="Saites">
        <p className="iriss-saite-note" role="alert">
          {loadError || OPERATOR_LOAD_FAILED_LV}
        </p>
        <div className="iriss-saite-acts">
          <button type="button" className="iriss-saite-btn" onClick={() => void loadView()}>
            Mēģināt vēlreiz
          </button>
        </div>
      </section>
    );
  }

  return (
    <IrissSaitesSection
      view={view}
      copied={copied}
      busy={busy}
      actionError={actionError}
      onCopy={copyUrl}
      onWhatsApp={openWhatsApp}
      onCreate={view.share ? undefined : createShare}
    />
  );
}