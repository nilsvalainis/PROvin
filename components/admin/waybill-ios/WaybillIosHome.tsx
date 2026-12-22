"use client";

import { MessageSquare } from "lucide-react";
import type { ReactNode } from "react";
import { waitText, type PlateRing, type TodoItem } from "@/lib/iriss-waybill-ios";
import type { WaybillMobileRequestRow } from "@/lib/iriss-waybill-mobile-form";
import { formatRigaDateTimeComma } from "@/lib/iriss-waybill-plates";
import type { DutyProblem } from "./useWaybillDesk";
import { Btn, cx, Gh, Grp, Ring, Row, styles as s } from "./ui";

export type HomeProps = {
  state: "loading" | "ready" | "error";
  loadError: string | null;
  offline: boolean;
  rings: PlateRing[];
  todo: TodoItem[];
  suspended: boolean;
  isAdmin: boolean;
  checking: boolean;
  cooldownLeft: number;
  lastCheckedIso: string;
  checkNote: string;
  requestRows: WaybillMobileRequestRow[];
  archiveCount: number;
  syncing: boolean;
  sarunaUnread: number;
  onSaruna: () => void;
  onRing: (plate: string) => void;
  onNew: () => void;
  onCheck: () => void;
  onManual: () => void;
  onTodo: (item: TodoItem) => void;
  onRequest: (id: string) => void;
  onCalendar: () => void;
  onArchive: () => void;
  onPapers: () => void;
  onRetryLoad: () => void;
  duty?: DutyProblem[];
  canTryOnce?: boolean;
  onAck?: (key: string) => void;
  onDutyCancel?: (requestId: string) => void;
  cancellable?: (requestId: string) => boolean;
  onTryOnce?: () => void;
  extra?: ReactNode;
};

const PLATES = ["B193-7", "B762-7", "B192-7"];
const TODO_ACTION: Partial<Record<TodoItem["kind"], string>> = {
  unknown: "Pārbaudīt CSDD",
  choose: "Izvēlēties modeli",
  failed: "Skatīt iemeslu",
  stopped: "Izrakstīt jaunu",
  expiring: "Izrakstīt jaunu",
  paper: "Atvērt",
};

export function WaybillIosHome(p: HomeProps) {
  const loading = p.state === "loading";
  const checkSub = p.checking ? "" : p.cooldownLeft > 0 ? `Atkal varēs pārbaudīt pēc ${waitText(p.cooldownLeft)}` : "";
  const checkLine = p.checking
    ? "Pārbauda CSDD..."
    : p.checkNote || (p.lastCheckedIso ? `Pēdējā CSDD pārbaude ${formatRigaDateTimeComma(p.lastCheckedIso).replace(",", " plkst.")}` : "CSDD vēl nav pārbaudīts");
  const unreadText = p.sarunaUnread > 9 ? "9+" : String(p.sarunaUnread);
  return (
    <div className={s.root} data-wbios="home">
      <div className={s.titleRow}>
        <h2 className={s.lt}>Pavadzīmes</h2>
        <button type="button" className={s.iconBtn} aria-label={p.sarunaUnread ? `Saruna, nelasītas: ${p.sarunaUnread}` : "Saruna"} onClick={p.onSaruna}>
          <MessageSquare width={22} height={22} strokeWidth={1.8} aria-hidden />
          {p.sarunaUnread > 0 ? <span className={s.badge}>{unreadText}</span> : null}
        </button>
      </div>

      {p.offline ? (
        <p className={s.offline} role="status">
          Nav interneta. Redzamais var būt novecojis.
        </p>
      ) : null}
      {p.state === "error" ? (
        <div className={s.grp} role="alert">
          <Row tt="Neizdevās ielādēt pavadzīmes" sb={p.loadError ?? undefined} />
          <Row tt="Mēģināt vēlreiz" act chv onClick={p.onRetryLoad} />
        </div>
      ) : null}
      {p.state === "ready" && p.loadError ? <p className={s.offline}>Statusu nevar atjaunot. Redzamais var būt novecojis.</p> : null}

      {p.state === "error" ? null : (
      <div className={s.rings} aria-busy={loading}>
        {(loading ? [0, 1, 2] : p.rings).map((r, i) =>
          typeof r === "number" ? (
            <div key={i} className={s.rg} aria-hidden>
              <Ring text="..." share={0} />
              <b>{PLATES[i]}</b>
              <i>&nbsp;</i>
            </div>
          ) : (
            <button key={r.plate} type="button" id={`ring-${r.plate}`} className={s.rg} aria-label={r.aria} onClick={() => p.onRing(r.plate)}>
              <Ring ring={r} />
              <b>{r.plate}</b>
              <i>{r.car}</i>
            </button>
          ),
        )}
      </div>
      )}

      {p.todo.length || p.duty?.length ? (
        <>
          <h3 className={s.gh}>Jārīkojas</h3>
          <Grp id="todo">
            {p.duty?.map((d) => <DutyRows key={d.key} d={d} p={p} />)}
            {p.todo.map((t) => (
              <TodoRows key={t.key} t={t} p={p} />
            ))}
          </Grp>
        </>
      ) : null}

      <div style={{ marginBottom: 28 }}>
        <Btn id="new" onClick={p.onNew} disabled={p.suspended || loading || p.state === "error"}>
          Jauna pavadzīme
        </Btn>
      </div>

      <p className={s.gh} id="chk" aria-live="polite">
        {checkLine}
      </p>
      <Grp>
        {p.todo.some((x) => x.kind === "unknown") ? null : <Row id="cb" tt="Pārbaudīt CSDD" sb={checkSub || undefined} disabled={p.checking || p.cooldownLeft > 0 || p.suspended || loading} onClick={p.onCheck} />}
        <Row tt="Pievienot ar roku izrakstītu" chv onClick={p.onManual} />
      </Grp>

      {p.requestRows.length ? (
        <>
          <Gh>Pieprasījumi</Gh>
          <Grp id="requests">
            {p.requestRows.map((r) => (
              <Row key={r.id} tt={r.title} sb={r.sub} end={r.label} chv onClick={() => p.onRequest(r.id)} />
            ))}
          </Grp>
        </>
      ) : null}

      <Gh>Vēl</Gh>
      <Grp>
        <Row tt="Kalendārs" chv onClick={p.onCalendar} />
        <Row tt="Arhīvs" sb={p.syncing ? "Sinhronizē..." : undefined} val={String(p.archiveCount)} chv onClick={p.onArchive} />
        <Row tt="OCTA un apliecības" chv onClick={p.onPapers} />
      </Grp>
      {p.extra}
    </div>
  );
}

function TodoRows({ t, p }: { t: TodoItem; p: HomeProps }) {
  const action = t.kind === "suspended" ? (t.admin ? "Mēģināt vienu reizi" : "") : (TODO_ACTION[t.kind] ?? "");
  const disabled = t.kind === "unknown" && (p.checking || p.cooldownLeft > 0);
  return (
    <>
      <div className={s.row}>
        <span className={s.main}>
          <span className={cx(s.tt, s.strong)}>{t.title}</span>
          <span className={s.sb}>{t.sub}</span>
        </span>
      </div>
      {action ? <Row tt={action} act chv disabled={disabled} onClick={() => p.onTodo(t)} sb={disabled && t.kind === "unknown" && p.cooldownLeft > 0 ? `Atkal varēs pēc ${waitText(p.cooldownLeft)}` : undefined} /> : null}
    </>
  );
}

/** Dežūras problēma: kas notika, vai pavadzīme ir, soļi, ko nedarīt, «Es risinu». «Atcelt» un roku ieraksts ir soļos. */
function DutyRows({ d, p }: { d: DutyProblem; p: HomeProps }) {
  const x = d.text;
  const konts = d.code.startsWith("konts_");
  return (
    <>
      <div className={s.row} data-duty={d.key}>
        <span className={s.main}>
          <span className={cx(s.tt, s.strong)}>{x.title}</span>
          {x.what ? <span className={s.sb}>{x.what}</span> : null}
          {x.waybill ? <span className={cx(s.sb, s.strong)} style={{ color: "var(--tx)" }}>{x.waybill}</span> : null}
          {x.steps.length ? (
            <ol style={{ margin: "6px 0 0", paddingLeft: 20 }}>
              {x.steps.map((st) => (
                <li key={st} className={s.sb}>{st}</li>
              ))}
            </ol>
          ) : null}
          {x.dont.length ? (
            <>
              <span className={cx(s.sb, s.strong)} style={{ marginTop: 6, color: "var(--tx)" }}>Nedarīt</span>
              <ul style={{ margin: 0, paddingLeft: 20 }}>
                {x.dont.map((st) => (
                  <li key={st} className={s.sb}>{st}</li>
                ))}
              </ul>
            </>
          ) : null}
        </span>
      </div>
      {d.requestId && p.cancellable?.(d.requestId) ? <Row tt="Atcelt pieprasījumu" act chv onClick={() => p.onDutyCancel?.(d.requestId)} /> : null}
      <Row tt="Pievienot ar roku izrakstītu" act chv onClick={p.onManual} />
      {konts && p.canTryOnce ? <Row tt="Mēģināt vienu reizi" act chv onClick={p.onTryOnce} /> : null}
      {d.ackBy ? <Row tt={`Risina ${d.ackBy}`} /> : <Row tt="Es risinu" act chv onClick={() => p.onAck?.(d.key)} />}
    </>
  );
}
