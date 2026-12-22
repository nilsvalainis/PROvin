"use client";

import { useEffect, useState } from "react";
import { IrissButton } from "@/components/admin/iriss-ui/IrissUi";
import { lvDay, waybillAlerts, type WaybillPapersDoc } from "@/lib/iriss-waybill-alerts";
import { formatRigaDateTimeComma, IRISS_DEALER_PLATES, type IrissDealerPlate } from "@/lib/iriss-waybill-plates";

const URL = "/api/admin/iriss/waybill-papers";
const REFRESH_MS = 5 * 60_000;

/** «Jārīkojas» un zem tā apliecību, numurzīmju un OCTA stāvoklis ar OCTA ievadi. Ielādes kļūdā nerāda neko (nav «viss kārtībā»). */
export function IrissWaybillPapers() {
  const [papers, setPapers] = useState<WaybillPapersDoc | null>(null);
  const [accounts, setAccounts] = useState<AccountAlert[]>([]);
  const [nowMs, setNowMs] = useState(0);

  useEffect(() => {
    const load = () =>
      void fetch(URL, { credentials: "include", cache: "no-store" })
        .then(async (res) => {
          const json = (await res.json().catch(() => null)) as { papers?: WaybillPapersDoc; accounts?: AccountAlert[] } | null;
          if (res.ok && json?.papers) {
            setPapers(json.papers);
            setAccounts(json.accounts ?? []);
          }
          setNowMs(Date.now());
        })
        .catch(() => undefined);
    load();
    const t = window.setInterval(() => document.visibilityState === "visible" && load(), REFRESH_MS);
    return () => window.clearInterval(t);
  }, []);

  if (!papers || !nowMs) return null;
  return <WaybillPapersView papers={papers} accounts={accounts} nowMs={nowMs} onSaved={setPapers} />;
}

/** Apturēts CSDD konts (piem. beigusies parole). */
type AccountAlert = { key: string; title: string; text: string };

export function WaybillPapersView({ papers, accounts = [], nowMs, onSaved }: { papers: WaybillPapersDoc; accounts?: AccountAlert[]; nowMs: number; onSaved: (p: WaybillPapersDoc) => void }) {
  const alerts = [...accounts.map((a) => ({ ...a, severe: true })), ...waybillAlerts(papers, nowMs)];
  const c = papers.certificates;
  return (
    <div className="mb-3 grid gap-2 text-[13px] text-[var(--iriss-ink)]">
      {alerts.length ? (
        <section aria-label="Jārīkojas" className="rounded-2xl border border-[var(--iriss-line)] bg-[var(--iriss-surface)] p-3.5">
          <h2 className="m-0 text-[15px] font-semibold">Jārīkojas</h2>
          <ul className="m-0 mt-2 grid list-none gap-2 p-0">
            {alerts.map((a) => (
              <li key={a.key} className="flex gap-2.5">
                <span aria-hidden className={`mt-[5px] h-2 w-2 shrink-0 rounded-full ${a.severe ? "bg-[var(--iriss-bad)]" : "bg-[var(--iriss-warn)]"}`} />
                <span className="min-w-0">
                  <b className="font-semibold">{a.title}</b>
                  <span className="block text-[var(--iriss-ink-2)]">{a.text}</span>
                </span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      <details className="rounded-2xl border border-[var(--iriss-line)] bg-[var(--iriss-surface)] px-3.5">
        <summary className="flex min-h-11 cursor-pointer items-center font-medium">Numurzīmju OCTA un apliecības</summary>
        <p className="m-0 pb-2">
          Brīvas īpašumtiesību apliecības: {c ? `${c.free} (nolasīts ${formatRigaDateTimeComma(c.readAt)})` : "nav zināms"}
        </p>
        {IRISS_DEALER_PLATES.map((plate) => (
          <OctaRow key={`${plate}:${papers.plates[plate]?.octaUntil}:${papers.plates[plate]?.octaPolicy}:${papers.plates[plate]?.csddUntil}`} plate={plate} papers={papers} onSaved={onSaved} />
        ))}
      </details>
    </div>
  );
}

function OctaRow({ plate, papers, onSaved }: { plate: IrissDealerPlate; papers: WaybillPapersDoc; onSaved: (p: WaybillPapersDoc) => void }) {
  const p = papers.plates[plate];
  const [editing, setEditing] = useState(false);
  const [until, setUntil] = useState(p?.octaUntil ?? "");
  const [policy, setPolicy] = useState(p?.octaPolicy ?? "");
  const [csdd, setCsdd] = useState(p?.csddUntil ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function save() {
    setBusy(true);
    setError("");
    try {
      const res = await fetch(URL, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ plate, octaUntil: until, octaPolicy: policy, csddUntil: csdd }),
      });
      const json = (await res.json().catch(() => null)) as { papers?: WaybillPapersDoc; error?: string } | null;
      if (!res.ok || !json?.papers) throw new Error(json?.error || "Neizdevās saglabāt.");
      setEditing(false);
      onSaved(json.papers);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Neizdevās saglabāt.");
    } finally {
      setBusy(false);
    }
  }

  const input = "min-h-11 w-full min-w-0 rounded-[10px] border border-[var(--iriss-line)] bg-[var(--iriss-surface)] px-3 text-[16px]";
  return (
    <div className="border-t border-[var(--iriss-line)] py-2.5">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <b className="font-semibold">{plate}</b>
          <span className="block">
            OCTA: {p?.octaUntil ? `līdz ${lvDay(p.octaUntil)}` : "nav ievadīts"}
            {p?.octaPolicy ? ` · ${p.octaPolicy}` : ""}
          </span>
          <span className="block text-[var(--iriss-ink-2)]">
            CSDD: {p?.csddUntil ? `līdz ${lvDay(p.csddUntil)} (${p.csddManual ? "ievadīts" : "nolasīts"} ${formatRigaDateTimeComma(p.csddReadAt)})` : "nav zināms"}
          </span>
        </div>
        {editing ? null : (
          <IrissButton className="min-h-11" onClick={() => setEditing(true)} aria-label={`Labot ${plate}`}>
            Labot
          </IrissButton>
        )}
      </div>
      {editing ? (
        <form
          className="mt-2 grid gap-2 sm:grid-cols-[repeat(3,minmax(0,1fr))_auto_auto] sm:items-end"
          onSubmit={(e) => {
            e.preventDefault();
            void save();
          }}
        >
          <label className="grid gap-1">
            OCTA derīga līdz
            <input type="date" className={input} value={until} onChange={(e) => setUntil(e.target.value)} />
          </label>
          <label className="grid gap-1">
            Polises numurs
            <input className={input} value={policy} maxLength={40} onChange={(e) => setPolicy(e.target.value)} />
          </label>
          <label className="grid gap-1">
            Numurzīme CSDD derīga līdz
            <input type="date" className={input} value={csdd} onChange={(e) => setCsdd(e.target.value)} />
          </label>
          <IrissButton type="submit" variant="dark" className="min-h-11" disabled={busy}>
            {busy ? "Saglabā..." : "Saglabāt"}
          </IrissButton>
          <IrissButton className="min-h-11" disabled={busy} onClick={() => setEditing(false)}>
            Atcelt
          </IrissButton>
          {error ? (
            <p role="alert" className="m-0 font-semibold sm:col-span-5">
              {error}
            </p>
          ) : null}
        </form>
      ) : null}
    </div>
  );
}
