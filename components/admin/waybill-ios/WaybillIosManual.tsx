"use client";

import { useRef, useState } from "react";
import type { PlateRing } from "@/lib/iriss-waybill-ios";
import { Btn, cx, Gh, Grp, Nav, styles as s } from "./ui";

/** Pieņēmums par servera līgumu bez PDF: POST { plate, number, brandModel, validUntil (ISO) }. Ja ceļa nav, UI to pasaka. */
export const WAYBILL_MANUAL_URL = "/api/admin/iriss/waybill-manual";
const UPLOAD_URL = "/api/admin/iriss-pavadzimes/upload";

function localInput(ms: number): string {
  const d = new Date(ms);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}

/** «Pievienot ar roku izrakstītu»: pavadzīme, kas izrakstīta tieši CSDD. Ar PDF - esošā augšupielāde; bez PDF - numurs, auto un derīgums. */
export function WaybillIosManual({ rings, onClose, onDone }: { rings: PlateRing[]; onClose: () => void; onDone: (msg: string) => void }) {
  const free = rings.find((r) => r.state === "free")?.plate ?? rings[0]?.plate ?? "B193-7";
  const [plate, setPlate] = useState(free);
  const [no, setNo] = useState("");
  const [car, setCar] = useState("");
  const [until, setUntil] = useState(() => localInput(Date.now() + 48 * 3_600_000));
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const lock = useRef(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const takenBy = rings.find((r) => r.plate === plate && r.state === "busy");
  const ok = file ? true : Boolean(no.trim() && car.trim());

  async function add() {
    if (lock.current || !ok) return;
    const untilMs = Date.parse(until);
    if (!file && (!Number.isFinite(untilMs) || untilMs <= Date.now())) return setError("Pārbaudi laiku: šī pavadzīme jau ir beigusies.");
    lock.current = true;
    setBusy(true);
    setError("");
    try {
      let res: Response;
      if (file) {
        const fd = new FormData();
        fd.set("file", file);
        fd.set("plate", plate);
        fd.set("brandModel", car.trim());
        res = await fetch(UPLOAD_URL, { method: "POST", credentials: "include", body: fd });
      } else {
        res = await fetch(WAYBILL_MANUAL_URL, {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ plate, number: no.trim().toUpperCase(), brandModel: car.trim(), validUntil: new Date(untilMs).toISOString() }),
        });
        if (res.status === 404 || res.status === 405) return setError("Pievienošana bez PDF serverī vēl nav pieejama. Pievieno PDF failu.");
      }
      const j = (await res.json().catch(() => null)) as { error?: string } | null;
      if (!res.ok) return setError(j?.error || "Neizdevās pievienot.");
      onDone(file ? "Pavadzīme ir pievienota" : `Pavadzīme ${no.trim().toUpperCase()} ir pievienota`);
    } catch {
      setError("Neizdevās pievienot. Pārbaudi savienojumu.");
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  return (
    <>
      <Nav title="Ar roku izrakstīta" left="Atcelt" onLeft={onClose} />
      <div className={s.scroll}>
        <Gh>Numurzīme</Gh>
        <div className={cx(s.seg, s.segLo)} role="group" aria-label="Numurzīme">
          {rings.map((r) => (
            <button key={r.plate} type="button" className={plate === r.plate ? s.on : ""} aria-pressed={plate === r.plate} onClick={() => setPlate(r.plate)}>
              {r.plate}
              <small>{r.state === "busy" ? `vēl ${r.center}` : "brīva"}</small>
            </button>
          ))}
        </div>
        <Grp>
          <label className={`${s.row} ${s.fr}`}>
            <span>Numurs</span>
            <input className={s.fld} value={no} onChange={(e) => setNo(e.target.value.slice(0, 12))} placeholder="P02976" autoComplete="off" autoCapitalize="characters" />
          </label>
          <label className={`${s.row} ${s.fr}`}>
            <span>Auto</span>
            <input className={s.fld} value={car} onChange={(e) => setCar(e.target.value.slice(0, 120))} placeholder="Marka un modelis" autoComplete="off" />
          </label>
          <label className={`${s.row} ${s.fr}`}>
            <span>Derīga līdz</span>
            <input className={s.fld} type="datetime-local" value={until} onChange={(e) => setUntil(e.target.value)} disabled={Boolean(file)} />
          </label>
          <div className={s.row}>
            <span className={s.main}>
              <span className={s.tt}>PDF (nav obligāts)</span>
              <span className={s.sb}>{file ? file.name : "Ar PDF dati tiek nolasīti no faila"}</span>
            </span>
            <input ref={inputRef} type="file" accept="application/pdf,.pdf" hidden onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
            <button type="button" className={s.end} onClick={() => (file ? (setFile(null), inputRef.current && (inputRef.current.value = "")) : inputRef.current?.click())}>
              {file ? "Noņemt" : "Izvēlēties"}
            </button>
          </div>
        </Grp>
        {takenBy ? <p className={s.fn}>Līdz šim {plate} rādīja pavadzīmi {takenBy.gauge.number}. Tās vietā rādīs šo.</p> : null}
        {error ? (
          <p className={s.fn} role="alert" style={{ marginTop: 0 }}>
            {error}
          </p>
        ) : null}
      </div>
      <div className={s.footer}>
        <Btn id="madd" onClick={() => void add()} disabled={!ok || busy}>
          {busy ? "Pievieno..." : "Pievienot"}
        </Btn>
      </div>
    </>
  );
}
