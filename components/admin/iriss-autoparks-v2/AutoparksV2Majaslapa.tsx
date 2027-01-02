"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { fmtEurRound, parseEurInput } from "@/lib/iriss-autoparks-v2-format";
import { SITE_BODY_TYPES, siteBodyTypeLv, sitePhotoOrder, type SiteCandidate, type SiteDiffRow, type SiteView } from "@/lib/iriss-site";
import { ap2PatchJson } from "./ap2-save";
import type { CabinetPaneProps } from "./AutoparksV2Cabinet";

type Web = SiteView["web"];
type Photo = { id: string; name: string };
type Result =
  | { state: "not_configured" | "hidden" | "sent" }
  | { state: "candidates"; candidates: SiteCandidate[] }
  | { state: "diff"; siteId: number; diff: SiteDiffRow[]; photos: number }
  | { state: "photos"; done: number; total: number; skip: string[] }
  | { state: "error"; error: string; text?: string };
type Choice = "new" | { siteId: number; confirm: boolean };

const fmtAt = (iso: string) => {
  const d = new Date(iso);
  if (!iso || Number.isNaN(d.getTime())) return "";
  const o = { timeZone: "Europe/Riga" } as const;
  const day = d.toLocaleDateString("sv-SE", o).split("-").reverse().join(".");
  return `${day} ${d.toLocaleTimeString("lv-LV", { ...o, hour: "2-digit", minute: "2-digit" })}`;
};

/** Cilne «Mājaslapa» (makets, Nils 01.01.2027): kas un kā redzams dzintarzemeauto.lv. «Saglabāt» saglabā un nosūta. */
export function AutoparksV2Majaslapa({ carId }: CabinetPaneProps) {
  const base = `/api/admin/iriss-autoparks-v2/pamatdati/${encodeURIComponent(carId)}`;
  const api = `${base}/majaslapa`;
  const [view, setView] = useState<SiteView | null>(null);
  const [draft, setDraft] = useState<Partial<Web>>({});
  const [photos, setPhotos] = useState<Photo[] | null>(null);
  const [edit, setEdit] = useState<"bodyType" | "colorLabel" | "actionPriceEur" | null>(null);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [retry, setRetry] = useState<(() => void) | null>(null);
  const [done, setDone] = useState("");
  const [sheet, setSheet] = useState<ReactNode>(null);
  const [drag, setDrag] = useState("");

  useEffect(() => {
    let live = true;
    fetch(api)
      .then((r) => r.json())
      .then((d: { view?: SiteView }) => live && (d.view ? setView(d.view) : setError("Neizdevās ielādēt")))
      .catch(() => live && setError("Neizdevās ielādēt"));
    fetch(`${base}/foto/kandidati`)
      .then((r) => r.json())
      .then((d: { candidates?: Photo[] }) => live && setPhotos(d.candidates ?? []))
      .catch(() => live && setPhotos([]));
    return () => {
      live = false;
    };
  }, [api, base]);

  // Nesaglabātais nepazūd, pārejot uz citu cilni vai aizverot lapu: saglabā Autoparkā (uz mājaslapu nesūta).
  const pending = useRef<Partial<Web>>({});
  useEffect(() => {
    pending.current = draft;
  }, [draft]);
  useEffect(() => {
    const flush = () => {
      if (!Object.keys(pending.current).length) return;
      void fetch(api, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(pending.current), keepalive: true }).catch(() => null);
      pending.current = {};
    };
    window.addEventListener("pagehide", flush);
    return () => {
      window.removeEventListener("pagehide", flush);
      flush();
    };
  }, [api]);

  if (!view) return error ? <p className="ap2-err">{error}</p> : null;

  const web: Web = { ...view.web, ...draft };
  const set = (patch: Partial<Web>) => {
    setDraft((d) => ({ ...d, ...patch }));
    setDone("");
  };
  const fail = (text: string, again: () => void) => {
    setBusy("");
    setError(text);
    setRetry(() => again);
  };

  async function send(choice?: Choice) {
    setSheet(null);
    setError("");
    setRetry(null);
    setBusy("Sūta...");
    let skip: string[] = [];
    for (let i = 0; i < 60; i += 1) {
      const res = await fetch(api, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...(choice ? { choice } : {}), skip }),
      }).catch(() => null);
      const d = (await res?.json().catch(() => null)) as { result?: Result; view?: SiteView } | null;
      if (d?.view) setView(d.view);
      const r = d?.result;
      if (!r) return fail("Neizdevās nosūtīt uz mājaslapu", () => void send(choice));
      if (r.state === "photos") {
        skip = r.skip;
        setBusy(`Bildes ${r.done} no ${r.total}`);
        continue;
      }
      if (r.state === "error") return fail(r.text ?? "Neizdevās nosūtīt uz mājaslapu", () => void send(choice));
      setBusy("");
      if (r.state === "candidates") setSheet(<Candidates list={r.candidates} onPick={(c) => void send(c)} onClose={() => setSheet(null)} />);
      else if (r.state === "diff")
        setSheet(<Diff rows={r.diff} onOk={() => void send({ siteId: r.siteId, confirm: true })} onClose={() => setSheet(null)} />);
      else if (r.state === "not_configured") setError("Savienojums nav iestatīts");
      else setDone(r.state === "sent" ? "Nosūtīts" : "Saglabāts, lapā nerāda");
      return;
    }
    fail("Neizdevās nosūtīt uz mājaslapu", () => void send(choice));
  }

  async function save() {
    if (busy) return;
    setError("");
    setRetry(null);
    setDone("");
    setBusy("Saglabā...");
    const sent = draft;
    const r = await ap2PatchJson<{ view?: SiteView }>(api, sent);
    if (!r.ok || !r.data?.view) return fail("Neizdevās saglabāt", () => void save());
    setView(r.data.view);
    // Pa saglabāšanas laiku labotais paliek melnrakstā.
    setDraft((d) => Object.fromEntries(Object.entries(d).filter(([k, v]) => v !== sent[k as keyof Web])));
    await send();
  }

  async function unlink() {
    if (!window.confirm("Atsaistīt šo auto no sludinājuma lapā? Sludinājums paliks, kāds ir.")) return;
    const res = await fetch(api, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ unlink: true }) }).catch(() => null);
    const d = (await res?.json().catch(() => null)) as { result?: Result; view?: SiteView } | null;
    if (d?.view) setView(d.view);
    setError(d?.result?.state === "hidden" ? "" : d?.result?.state === "error" && d.result.text ? d.result.text : "Neizdevās atsaistīt");
  }

  const toggle = (label: string, on: boolean, flip: () => void) => (
    <div className="ap2-f">
      <i className="ap2-cd" />
      <span className="k">{label}</span>
      <button type="button" role="switch" aria-checked={on} aria-label={label} className={`v ap2-switch ${on ? "on" : ""}`} onClick={flip}>
        {on ? "Jā" : "Nē"}
      </button>
    </div>
  );
  const textRow = (k: "colorLabel" | "actionPriceEur", label: string, shown: string, raw: string) => (
    <div className="ap2-f">
      <i className="ap2-cd" />
      <span className="k">{label}</span>
      {edit === k ? (
        <input
          className="v"
          autoFocus
          aria-label={label}
          inputMode={k === "actionPriceEur" ? "decimal" : undefined}
          maxLength={k === "colorLabel" ? 80 : 12}
          defaultValue={raw}
          onBlur={(e) => {
            setEdit(null);
            const v = e.target.value.trim();
            if (k === "colorLabel") return set({ colorLabel: v });
            const n = v ? parseEurInput(v) : null;
            // Nesaprotamu summu neieraksta kā tukšu.
            if (!v || n != null) set({ actionPriceEur: n });
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") (e.target as HTMLInputElement).blur();
            if (e.key === "Escape") {
              (e.target as HTMLInputElement).value = raw;
              setEdit(null);
            }
          }}
        />
      ) : (
        <button type="button" className={`v ${shown ? "" : "add"}`} onClick={() => setEdit(k)}>
          {shown || "+ Pievienot"}
        </button>
      )}
    </div>
  );

  // Bildes: izvēlētās secībā, aiz tām - nerādāmās.
  const keeps = view.keepsPhotos && web.photoIds === null;
  const ids = (photos ?? []).map((p) => p.id);
  const chosen = sitePhotoOrder(web.photoIds, ids, view.mainPhotoId);
  const order = [...chosen, ...ids.filter((id) => !chosen.includes(id))];
  const put = (list: string[]) => set({ photoIds: list });
  const move = (id: string, to: number) => {
    const rest = chosen.filter((x) => x !== id);
    put([...rest.slice(0, to), id, ...rest.slice(to)]);
  };
  const photoMenu = (id: string) => {
    const at = chosen.indexOf(id);
    const act = (label: string, run: () => void) => (
      <button
        key={label}
        type="button"
        className="ap2-opt"
        onClick={() => {
          setSheet(null);
          run();
        }}
      >
        {label}
      </button>
    );
    setSheet(
      <Sheet title="Bilde" onClose={() => setSheet(null)}>
        {at > 0 ? act("Titulbilde", () => move(id, 0)) : null}
        {at > 0 ? act("Pārvietot uz priekšu", () => move(id, at - 1)) : null}
        {at < chosen.length - 1 ? act("Pārvietot atpakaļ", () => move(id, at + 1)) : null}
        {act("Nerādīt lapā", () => put(chosen.filter((x) => x !== id)))}
      </Sheet>,
    );
  };

  // «Trūkst» pēc tā, kas redzams ekrānā (arī vēl nesaglabātais).
  const missing = view.missing.filter((m) => !(m === "Virsbūves tips" && web.bodyType) && !(m === "Apraksts" && web.descriptionLv.trim()));
  if (!web.bodyType && !missing.includes("Virsbūves tips")) missing.push("Virsbūves tips");
  // Ja lapā apraksts jau ir, tas nav «Trūkst», arī ja Autoparkā lauks vēl tukšs.
  if (!web.descriptionLv.trim() && !view.onPage.includes("description_lv") && !missing.includes("Apraksts")) missing.push("Apraksts");
  if (photos && !keeps && !chosen.length) missing.push("Bildes");
  const badAction = web.actionPriceEur != null && view.price != null && web.actionPriceEur >= view.price;

  return (
    <div className="ap2-pane wide ap2-twocol">
      <div>
        <div className="ap2-card">
          <h3>Mājaslapa</h3>
          {toggle("Rādīt dzintarzemeauto.lv", web.show, () => set({ show: !web.show }))}
          {view.sold && web.show ? (
            <div className="ap2-f">
              <i className="ap2-cd" />
              <span className="k">Pārdots</span>
              <span className="v mut">lapā nerāda</span>
            </div>
          ) : null}
          {web.show && missing.length ? (
            <div className="ap2-f">
              <i className="ap2-cd" />
              <span className="k">Trūkst</span>
              <span className="v mj-miss">{missing.join(", ")}</span>
            </div>
          ) : null}
          {view.linked ? (
            <div className="ap2-f">
              <i className="ap2-cd" />
              <span className="k">{view.sentAt ? `Nosūtīts ${fmtAt(view.sentAt)}` : "Sasaistīts"}</span>
              <span className="v">
                {view.url ? (
                  <a className="mj-link" href={view.url} target="_blank" rel="noreferrer">
                    Atvērt
                  </a>
                ) : null}{" "}
                <button type="button" className="iriss-btn iriss-btn--secondary iriss-btn--sm" onClick={() => void unlink()}>
                  Atsaistīt
                </button>
              </span>
            </div>
          ) : null}
        </div>
        <div className="ap2-card">
          <h3>Lapā</h3>
          <div className="ap2-f">
            <i className="ap2-cd" />
            <span className="k">Virsbūves tips</span>
            {edit === "bodyType" ? (
              <select
                className="v"
                autoFocus
                aria-label="Virsbūves tips"
                value={web.bodyType}
                onChange={(e) => {
                  set({ bodyType: e.target.value });
                  setEdit(null);
                }}
                onBlur={() => setEdit(null)}
              >
                <option value="">-</option>
                {SITE_BODY_TYPES.map(([k, l]) => (
                  <option key={k} value={k}>
                    {l}
                  </option>
                ))}
              </select>
            ) : (
              <button type="button" className={`v ${web.bodyType ? "" : "add"}`} onClick={() => setEdit("bodyType")}>
                {siteBodyTypeLv(web.bodyType) || "+ Pievienot"}
              </button>
            )}
          </div>
          {textRow("colorLabel", "Krāsas apzīmējums", web.colorLabel, web.colorLabel)}
          {textRow("actionPriceEur", "Akcijas cena", web.actionPriceEur == null ? "" : fmtEurRound(web.actionPriceEur), web.actionPriceEur == null ? "" : String(web.actionPriceEur))}
          {badAction ? <p className="ap2-err">Akcijas cena nav zemāka par cenu {fmtEurRound(view.price)}</p> : null}
          {toggle("PVN iekļauts", web.vatIncluded ?? view.vatAuto, () => set({ vatIncluded: !(web.vatIncluded ?? view.vatAuto) }))}
          {toggle("Garantija", web.warranty === true, () => set({ warranty: web.warranty !== true }))}
          {toggle("Trade-In", web.tradeIn === true, () => set({ tradeIn: web.tradeIn !== true }))}
        </div>
        <div className="ap2-card">
          <h3>Apraksts</h3>
          <textarea className="mj-ta" aria-label="Apraksts" maxLength={8000} value={web.descriptionLv} onChange={(e) => set({ descriptionLv: e.target.value })} />
        </div>
      </div>
      <div>
        <div className="ap2-card">
          <h3>{keeps ? `Bildes lapā · ${view.sitePhotos}` : photos ? `Bildes lapā · ${chosen.length} no ${photos.length}` : "Bildes lapā"}</h3>
          {keeps ? (
            photos?.length ? (
              <button type="button" className="ap2-btn sec ap2-a4btn" onClick={() => put(sitePhotoOrder(null, ids, view.mainPhotoId))}>
                Aizstāt ar Autoparka bildēm
              </button>
            ) : null
          ) : (
            <div className="mj-g">
              {order.map((id) => {
                const at = chosen.indexOf(id);
                return (
                  <button
                    key={id}
                    type="button"
                    className={`t ${at < 0 ? "off" : ""}`}
                    aria-label={`${photos?.find((p) => p.id === id)?.name ?? "Bilde"}${at === 0 ? ", titulbilde" : ""}`}
                    aria-pressed={at >= 0}
                    draggable={at >= 0}
                    onDragStart={() => setDrag(id)}
                    onDragEnd={() => setDrag("")}
                    onDragOver={(e) => drag && at >= 0 && e.preventDefault()}
                    onDrop={(e) => {
                      e.preventDefault();
                      if (drag && drag !== id) move(drag, at);
                      setDrag("");
                    }}
                    onClick={() => (at < 0 ? put([...chosen, id]) : photoMenu(id))}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={`${base}/foto/kandidati/${encodeURIComponent(id)}`} alt="" loading="lazy" draggable={false} />
                    {at === 0 ? <small>Titulbilde</small> : null}
                  </button>
                );
              })}
            </div>
          )}
        </div>
        <button type="button" className="ap2-btn dark ap2-a4btn" onClick={() => void save()}>
          {busy || "Saglabāt"}
        </button>
        {error || (view.error && !busy && !done) ? (
          <p className="ap2-err" role="alert">
            {error || "Pēdējā sūtīšana uz lapu neizdevās"}
            {retry || !error ? (
              <>
                {" "}
                <button type="button" className="ap2-retry" onClick={() => (retry ? retry() : void save())}>
                  Mēģināt vēlreiz
                </button>
              </>
            ) : null}
          </p>
        ) : done ? (
          <p className="ap2-empty" role="status">
            {done}
          </p>
        ) : null}
      </div>
      {sheet}
    </div>
  );
}

function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <>
      <div className="ap2-dim" onClick={onClose} />
      <div className="ap2-sheet mj-sheet" role="dialog" aria-label={title}>
        <div className="ap2-grab" />
        <h4>{title}</h4>
        {children}
      </div>
    </>
  );
}

function Candidates({ list, onPick, onClose }: { list: SiteCandidate[]; onPick: (c: Choice) => void; onClose: () => void }) {
  return (
    <Sheet title="Vai šis auto lapā jau ir?" onClose={onClose}>
      {list.map((c) => (
        <button key={c.id} type="button" className="ap2-opt" onClick={() => onPick({ siteId: c.id, confirm: false })}>
          {[`${c.title} ${c.year}`, c.mileage ? `${String(c.mileage).replace(/\B(?=(\d{3})+(?!\d))/g, " ")} km` : "", c.price ? fmtEurRound(c.price) : "", c.vin_match ? "VIN sakrīt" : ""].filter(Boolean).join(" · ")}
        </button>
      ))}
      <button type="button" className="ap2-btn sec" onClick={() => onPick("new")}>
        Nav - izveidot jaunu
      </button>
    </Sheet>
  );
}

function Diff({ rows, onOk, onClose }: { rows: SiteDiffRow[]; onOk: () => void; onClose: () => void }) {
  return (
    <Sheet title={rows.length ? "Kas lapā mainīsies" : "Lapā nekas nemainīsies"} onClose={onClose}>
      {rows.map((r) => (
        <div key={r.label} className="ap2-f">
          <i className="ap2-cd" />
          <span className="k">{r.label}</span>
          <span className="v">
            <span className="mj-was">{r.from}</span> → {r.to}
          </span>
        </div>
      ))}
      <button type="button" className="ap2-btn dark" onClick={onOk}>
        Apstiprināt
      </button>
      <button type="button" className="ap2-btn sec" onClick={onClose}>
        Atcelt
      </button>
    </Sheet>
  );
}
