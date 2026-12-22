"use client";

import { useEffect, useState } from "react";
import { lvDay, type WaybillPapersDoc } from "@/lib/iriss-waybill-alerts";
import { formatRigaDateTimeComma, IRISS_DEALER_PLATES, type IrissDealerPlate } from "@/lib/iriss-waybill-plates";
import { Btn, Grp, Gh, Row, styles as s } from "./ui";

const URL = "/api/admin/iriss/waybill-papers";
const REFRESH_MS = 5 * 60_000;

/** Apliecības, numurzīmju derīgums un OCTA (dati «Jārīkojas» brīdinājumiem un OCTA ievadei). Ielādes kļūdā null - nav «viss kārtībā». */
export function useWaybillPapers(): { papers: WaybillPapersDoc | null; setPapers: (p: WaybillPapersDoc) => void } {
  const [papers, setPapers] = useState<WaybillPapersDoc | null>(null);
  useEffect(() => {
    const load = () =>
      void fetch(URL, { credentials: "include", cache: "no-store" })
        .then(async (res) => {
          const json = (await res.json().catch(() => null)) as { papers?: WaybillPapersDoc } | null;
          if (res.ok && json?.papers) setPapers(json.papers);
        })
        .catch(() => undefined);
    load();
    const t = window.setInterval(() => document.visibilityState === "visible" && load(), REFRESH_MS);
    return () => window.clearInterval(t);
  }, []);
  return { papers, setPapers };
}

export function PapersBody({ papers, onSaved }: { papers: WaybillPapersDoc | null; onSaved: (p: WaybillPapersDoc) => void }) {
  if (!papers) return <p className={s.pdfNote}>Dati nav ielādēti. Pārbaudi savienojumu.</p>;
  const c = papers.certificates;
  return (
    <>
      <Gh>Īpašumtiesību apliecības</Gh>
      <Grp>
        <Row tt="Brīvas apliecības" sb={c ? `Nolasīts ${formatRigaDateTimeComma(c.readAt)}` : "Nav zināms"} val={c ? String(c.free) : "-"} />
      </Grp>
      {IRISS_DEALER_PLATES.map((plate) => (
        <OctaBlock key={`${plate}:${papers.plates[plate]?.octaUntil}:${papers.plates[plate]?.octaPolicy}`} plate={plate} papers={papers} onSaved={onSaved} />
      ))}
    </>
  );
}

function OctaBlock({ plate, papers, onSaved }: { plate: IrissDealerPlate; papers: WaybillPapersDoc; onSaved: (p: WaybillPapersDoc) => void }) {
  const p = papers.plates[plate];
  const [editing, setEditing] = useState(false);
  const [until, setUntil] = useState(p?.octaUntil ?? "");
  const [policy, setPolicy] = useState(p?.octaPolicy ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function save() {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const res = await fetch(URL, { method: "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ plate, octaUntil: until, octaPolicy: policy }) });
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

  return (
    <>
      <Gh>{plate}</Gh>
      <Grp>
        <Row tt="OCTA" sb={p?.octaPolicy ? `Polise ${p.octaPolicy}` : undefined} val={p?.octaUntil ? `līdz ${lvDay(p.octaUntil)}` : "nav ievadīts"} />
        <Row
          tt="Numurzīme CSDD"
          sb={p?.csddReadAt ? `Nolasīts ${formatRigaDateTimeComma(p.csddReadAt)}` : undefined}
          val={p?.csddUntil ? `līdz ${lvDay(p.csddUntil)}` : "nav zināms"}
        />
        {editing ? (
          <>
            <label className={`${s.row} ${s.fr}`}>
              <span>Derīga līdz</span>
              <input className={s.fld} type="date" value={until} onChange={(e) => setUntil(e.target.value)} />
            </label>
            <label className={`${s.row} ${s.fr}`}>
              <span>Polises nr.</span>
              <input className={s.fld} type="text" maxLength={40} value={policy} onChange={(e) => setPolicy(e.target.value)} autoComplete="off" />
            </label>
          </>
        ) : (
          <Row tt={`Labot ${plate} OCTA`} act chv onClick={() => setEditing(true)} />
        )}
      </Grp>
      {error ? (
        <p className={s.fn} role="alert" style={{ marginTop: 0 }}>
          {error}
        </p>
      ) : null}
      {editing ? (
        <div style={{ marginBottom: 20 }}>
          <Btn onClick={() => void save()} disabled={busy}>
            {busy ? "Saglabā..." : "Saglabāt"}
          </Btn>
          <Btn sec onClick={() => setEditing(false)} disabled={busy}>
            Atcelt
          </Btn>
        </div>
      ) : null}
    </>
  );
}
