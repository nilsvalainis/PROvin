"use client";

/**
 * Admina iOS komponentes. Izskats nāk tikai no tokens.css + ios.module.css; lapas savas krāsas nedefinē.
 * Pirmais lietotājs - pavadzīmju lapa; tagad arī pasūtījumu saraksts, pasūtījums un Ātrā pārbaude telefonā.
 */

import Link from "next/link";
import { useCallback, useEffect, useId, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useAdminScrollLock } from "@/lib/admin-scroll-lock";
import { useKeyboardViewport, useVisualViewportHeight } from "@/lib/use-visual-viewport-height";
import { useIosBack } from "./useIosBack";
import { cx, iosStyles as s } from "./cx";
import "./tokens.css";
import "./legacy.css";

export { cx, iosStyles } from "./cx";

export type IosTone = "ok" | "warn" | "err" | "muted";

const DOT: Record<IosTone, string> = { ok: s.dotOk, warn: s.dotWarn, err: s.dotErr, muted: s.dotMuted };

/** Statuss = punkts; vārdu vienmēr raksta blakus (krāsa nav vienīgā zīme). */
export function Dot({ tone }: { tone: IosTone }) {
  return <span className={cx(s.dot, DOT[tone])} data-ios-dot={tone} aria-hidden />;
}

/** Lapas čaula telefonā: pilns platums, 16 px atkāpe vienā līmenī, vieta apakšējai joslai. */
export function Page({ children, bar = true, className, label }: { children: ReactNode; bar?: boolean; className?: string; label?: string }) {
  return (
    <div className={cx("ios-t", s.page, bar && s.pageBar, className)} data-ios-page="" aria-label={label}>
      {children}
    </div>
  );
}

/** Augšējā rinda: «‹ Atpakaļ», stāvoklis, «···». Ritinās līdzi (nekas nav sticky). */
export function TopRow({ back, backHref, onBack, status, end }: { back?: string; backHref?: string; onBack?: () => void; status?: ReactNode; end?: ReactNode }) {
  const inner = (
    <>
      <span className={s.backChv} aria-hidden />
      <span className={s.backTx}>{back}</span>
    </>
  );
  return (
    <div className={s.top}>
      {back && onBack ? (
        <button type="button" className={s.back} onClick={onBack} aria-label={`Atpakaļ: ${back}`}>
          {inner}
        </button>
      ) : back && backHref ? (
        <Link href={backHref} className={cx("admin-nav-link", s.back)} aria-label={`Atpakaļ: ${back}`}>
          {inner}
        </Link>
      ) : (
        <span className={s.back} />
      )}
      {status ? <span className={s.topStatus}>{status}</span> : null}
      {end ? <span className={s.topEnd}>{end}</span> : null}
    </div>
  );
}

export function LargeTitle({ children, sub, end }: { children: ReactNode; sub?: ReactNode; end?: ReactNode }) {
  return (
    <div className={s.head}>
      <div className={s.headMain}>
        <h1 className={s.lt}>{children}</h1>
        {sub ? <p className={s.ltSub}>{sub}</p> : null}
      </div>
      {end ? <div className={s.headEnd}>{end}</div> : null}
    </div>
  );
}

const ICONS = {
  more: <path d="M5 12h.01M12 12h.01M19 12h.01" strokeWidth="3" />,
  plus: <path d="M12 5v14M5 12h14" />,
  sort: <path d="M8 4v15M4.5 15.5L8 19l3.5-3.5M16 20V5M12.5 8.5L16 5l3.5 3.5" />,
  camera: (
    <>
      <path d="M4 8h3.5L9 5.5h6L16.5 8H20a1 1 0 011 1v9a1 1 0 01-1 1H4a1 1 0 01-1-1V9a1 1 0 011-1z" />
      <circle cx="12" cy="13" r="3.5" />
    </>
  ),
  close: <path d="M6 6l12 12M18 6L6 18" />,
  copy: (
    <>
      <rect x="8.5" y="8.5" width="11" height="11" rx="2.5" />
      <path d="M15.5 8.5V6a1.5 1.5 0 00-1.5-1.5H6A1.5 1.5 0 004.5 6v8A1.5 1.5 0 006 15.5h2.5" />
    </>
  ),
  scan: <path d="M4 8V5.5A1.5 1.5 0 015.5 4H8M16 4h2.5A1.5 1.5 0 0120 5.5V8M20 16v2.5a1.5 1.5 0 01-1.5 1.5H16M8 20H5.5A1.5 1.5 0 014 18.5V16M7 12h10" />,
  doc: <path d="M6.5 3.5h7l4 4v13h-11zM13.5 3.5v4h4M9 12.5h6M9 16h6" />,
  filter: <path d="M4 7h9M17 7h3M4 17h3M11 17h9M15 4.5v5M9 14.5v5" />,
  check: <path d="M4.5 12.5l5 5L19.5 7" />,
  refresh: <path d="M19.5 12a7.5 7.5 0 11-2.2-5.3L19.5 9M19.5 4.5V9H15" />,
  edit: <path d="M4.5 19.5l1-4L16 5a1.8 1.8 0 012.6 0l.4.4a1.8 1.8 0 010 2.6L8.5 18.5z" />,
  send: <path d="M20.5 3.5L3.5 10.5l6.5 3 3 6.5zM10 13.5l4-4" />,
} as const;

export type IosIconName = keyof typeof ICONS;

export function Icon({ name, size = 22 }: { name: IosIconName; size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {ICONS[name]}
    </svg>
  );
}

export function IconBtn({ icon, label, onClick, primary, disabled }: { icon: IosIconName; label: string; onClick?: () => void; primary?: boolean; disabled?: boolean }) {
  return (
    <button type="button" className={cx(s.iconBtn, primary && s.iconPri)} aria-label={label} onClick={onClick} disabled={disabled}>
      <Icon name={icon} />
    </button>
  );
}

export function Grp({ children, id, className }: { children: ReactNode; id?: string; className?: string }) {
  return (
    <div className={cx(s.grp, className)} id={id} data-ios-list="">
      {children}
    </div>
  );
}

export function Gh({ children, end }: { children: ReactNode; end?: ReactNode }) {
  if (end == null) return <h3 className={s.gh} data-ios-keep="">{children}</h3>;
  return (
    <div className={cx(s.gh, s.ghEnd)} data-ios-keep="">
      <h3>{children}</h3>
      <span>{end}</span>
    </div>
  );
}

export function Row({
  tt,
  sb,
  val,
  end,
  chv,
  ck,
  act,
  strong,
  onClick,
  disabled,
  id,
  href,
  label,
  newTab,
  dot,
  data,
  on,
  clamp,
}: {
  tt: ReactNode;
  sb?: ReactNode;
  val?: ReactNode;
  end?: ReactNode;
  chv?: boolean;
  ck?: boolean;
  act?: boolean;
  strong?: boolean;
  onClick?: () => void;
  disabled?: boolean;
  id?: string;
  href?: string;
  label?: string;
  newTab?: boolean;
  /** Statusa punkts rindas sākumā. */
  dot?: IosTone;
  /** `data-ios-row` vērtība (testiem un ritināšanas atgriešanai). */
  data?: string;
  /** Datorā: šīs rindas sadaļa ir atvērta blakus. */
  on?: boolean;
  /** Teksts ne garāks par 1 vai 2 rindiņām. */
  clamp?: 1 | 2;
}) {
  const cl = clamp === 1 ? s.clamp1 : clamp === 2 ? s.clamp2 : undefined;
  const inner = (
    <>
      {dot ? <Dot tone={dot} /> : null}
      <span className={s.main}>
        <span className={cx(s.tt, strong && s.strong, cl)}>{tt}</span>
        {sb ? <span className={cx(s.sb, cl)}>{sb}</span> : null}
      </span>
      {val ? <span className={s.val}>{val}</span> : null}
      {end ? <span className={s.end}>{end}</span> : null}
      {ck ? <span className={s.ck} aria-label="izvēlēts" /> : null}
      {chv ? <span className={s.chv} aria-hidden /> : null}
    </>
  );
  if (!onClick && !href)
    return (
      <div className={s.row} data-ios-row={data}>
        {inner}
      </div>
    );
  if (href && !disabled) {
    return (
      <a className={cx("admin-nav-link", s.row, act && s.act)} href={href} onClick={onClick} aria-label={label} data-ios-row={data} {...(newTab ? { target: "_blank", rel: "noopener noreferrer" } : {})}>
        {inner}
      </a>
    );
  }
  return (
    <button type="button" id={id} className={cx(s.row, act && s.act, on && s.rowOn)} onClick={onClick} disabled={disabled} aria-label={label} aria-current={on || undefined} data-ios-row={data}>
      {inner}
    </button>
  );
}

export function Btn({
  children,
  onClick,
  disabled,
  sec,
  id,
  type = "button",
}: {
  children: ReactNode;
  onClick?: () => void;
  disabled?: boolean;
  sec?: boolean;
  id?: string;
  type?: "button" | "submit";
}) {
  return (
    <button type={type} id={id} className={cx(s.btn, sec && s.sec)} onClick={onClick} disabled={disabled}>
      {children}
    </button>
  );
}

export function Segments<T extends string>({ items, value, onChange, label }: { items: readonly { id: T; label: string; sub?: string; count?: number | null }[]; value: T; onChange: (id: T) => void; label: string }) {
  return (
    <div className={s.seg} role="tablist" aria-label={label}>
      {items.map((it) => (
        <button key={it.id} type="button" role="tab" aria-selected={it.id === value} className={it.id === value ? s.on : undefined} onClick={() => onChange(it.id)}>
          {it.label}
          {it.count ? <span className={s.segN}>{it.count}</span> : null}
          {it.sub ? <small>{it.sub}</small> : null}
        </button>
      ))}
    </div>
  );
}

/** Čipu josla: viena rinda, ritinās sāniski no malas līdz malai. */
export function Chips<T extends string>({ items, value, onChange, label }: { items: readonly { id: T; label: string; count?: number }[]; value: T; onChange: (id: T) => void; label: string }) {
  return (
    <div className={s.chips} role="group" aria-label={label}>
      {items.map((it) => (
        <button key={it.id} type="button" aria-pressed={it.id === value} className={cx(s.chip, it.id === value && s.chipOn)} onClick={() => onChange(it.id)}>
          {it.label}
          {it.count != null ? <span className={s.chipN}>{it.count}</span> : null}
        </button>
      ))}
    </div>
  );
}

/** Čipu rinda, kurā var būt ieslēgti vairāki neatkarīgi filtri. */
export function FilterChips({ items, label }: { items: readonly { id: string; label: string; count?: number; on: boolean; onClick: () => void }[]; label: string }) {
  return (
    <div className={s.chips} role="group" aria-label={label}>
      {items.map((it) => (
        <button key={it.id} type="button" aria-pressed={it.on} className={cx(s.chip, it.on && s.chipOn)} onClick={it.onClick}>
          {it.label}
          {it.count != null ? <span className={s.chipN}>{it.count}</span> : null}
        </button>
      ))}
    </div>
  );
}

export function SearchBox({ value, onChange, placeholder, autoFocus }: { value: string; onChange: (v: string) => void; placeholder: string; autoFocus?: boolean }) {
  return (
    <div className={s.srch}>
      <svg width="17" height="17" viewBox="0 0 17 17" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
        <circle cx="7" cy="7" r="5.2" />
        <path d="M11 11l4.4 4.4" />
      </svg>
      <input
        type="search"
        autoComplete="off"
        autoCorrect="off"
        spellCheck={false}
        placeholder={placeholder}
        aria-label={placeholder}
        value={value}
        autoFocus={autoFocus}
        onChange={(e) => onChange(e.target.value)}
      />
    </div>
  );
}

/** Formas rinda: nosaukums augšā, lauks visā platumā. 17 px burti - iPhone, ieejot laukā, netuvina. */
export function Field({
  label,
  value,
  onChange,
  end,
  mono,
  error,
  ...input
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  end?: ReactNode;
  mono?: boolean;
  /** Īss kļūdas teksts zem lauka. */
  error?: string;
} & Omit<React.InputHTMLAttributes<HTMLInputElement>, "value" | "onChange">) {
  const id = useId();
  return (
    <div className={s.field}>
      <div className={s.main}>
        <label className={s.sb} htmlFor={id}>
          {label}
        </label>
        <input id={id} className={cx(s.fieldIn, mono && s.fieldMono)} value={value} onChange={(e) => onChange(e.target.value)} aria-invalid={error ? true : undefined} {...input} />
        {error ? <p className={s.fieldErr} role="alert">{error}</p> : null}
      </div>
      {end}
    </div>
  );
}

/** Rinda ar slēdzi. */
export function SwitchRow({ label, sub, checked, onChange }: { label: string; sub?: string; checked: boolean; onChange: (next: boolean) => void }) {
  return (
    <button type="button" role="switch" aria-checked={checked} data-ios-row="sledzis" className={s.row} onClick={() => onChange(!checked)}>
      <span className={s.main}>
        <span className={s.tt}>{label}</span>
        {sub ? <span className={s.sb}>{sub}</span> : null}
      </span>
      <span className={cx(s.switch, checked && s.switchOn)} aria-hidden />
    </button>
  );
}

/** Tukšs / kļūda / ielāde - viens izskats visām lapām. */
export function StateBox({ kind, title, text, action }: { kind: "empty" | "error" | "loading"; title: string; text?: string; action?: { label: string; onClick: () => void } }) {
  return (
    <div className={s.msg} role={kind === "error" ? "alert" : "status"} data-ios-state={kind}>
      {kind === "loading" ? <span className={s.spinner} aria-hidden /> : null}
      <h2>{title}</h2>
      {text ? <p>{text}</p> : null}
      {action ? (
        <div className={s.msgAct}>
          <Btn sec onClick={action.onClick}>
            {action.label}
          </Btn>
        </div>
      ) : null}
    </div>
  );
}

export function Nav({ title, left, onLeft, right, onRight, rightNode, titleRef }: { title: ReactNode; left: string; onLeft: () => void; right?: string; onRight?: () => void; rightNode?: ReactNode; titleRef?: React.Ref<HTMLHeadingElement> }) {
  return (
    <div className={s.nav}>
      <button type="button" onClick={onLeft}>
        {left}
      </button>
      <h2 tabIndex={-1} ref={titleRef} data-sheet-title="">
        {title}
      </h2>
      {rightNode ? (
        <span style={{ textAlign: "right" }}>{rightNode}</span>
      ) : right && onRight ? (
        <button type="button" className="r" onClick={onRight} style={{ textAlign: "right", fontWeight: 600 }}>
          {right}
        </button>
      ) : (
        <span />
      )}
    </div>
  );
}

/** Apstiprinājuma logs virs lapas: «Atcelt» vienmēr, fons neko nedara. */
export function AlertBox({ title, text, yes, onYes, onNo, busy, extra }: { title: string; text: string; yes: string; onYes: () => void; onNo: () => void; busy?: boolean; extra?: ReactNode }) {
  const h = useRef<HTMLHeadingElement>(null);
  const id = useId();
  useEffect(() => {
    h.current?.focus({ preventScroll: true });
  }, []);
  return (
    <div className={s.alert}>
      <div className={s.alertBox} role="alertdialog" aria-modal="true" aria-labelledby={id}>
        <h2 id={id} tabIndex={-1} ref={h}>
          {title}
        </h2>
        <p>{text}</p>
        {extra}
        <Btn onClick={onYes} disabled={busy}>
          {yes}
        </Btn>
        <Btn sec onClick={onNo}>
          Atcelt
        </Btn>
      </div>
    </div>
  );
}

/** Lapa no apakšas (datorā - logs centrā). Portālā uz body; Escape un fons aizver tikai, ja nav jautājuma. */
export function SheetLayer({ children, full, onClose, locked, label = "Pavadzīme", under }: { children: ReactNode; full?: boolean; onClose: () => void; locked?: boolean; label?: string; /** Zem esošajiem logiem (z 50), ko var atvērt no šīs lapas. */ under?: boolean }) {
  useAdminScrollLock(true);
  // iPhone tastatūra: lapa no apakšas stāv virs tās, nevis aiz tās.
  const kb = useKeyboardViewport(Boolean(under));
  const layer = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !locked) onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      try {
        prev?.focus?.({ preventScroll: true });
      } catch {
        /* fokuss nav svarīgs */
      }
    };
  }, [onClose, locked]);
  if (typeof document === "undefined") return null;
  return createPortal(
    <div
      ref={layer}
      className={cx("ios-t", s.layer, under && s.layerUnder)}
      data-wbios-layer=""
      style={kb ? { top: kb.top, bottom: "auto", height: kb.height } : undefined}
      onMouseDown={(e) => {
        if (e.target === layer.current && !locked) onClose();
      }}
    >
      <div className={cx(s.sheet, s.up, full && s.sheetFull)} role="dialog" aria-modal="true" aria-label={label}>
        {children}
      </div>
    </div>,
    document.body,
  );
}

function SheetBody({ title, onClose, children, footer, left }: { title: string; onClose: () => void; children: ReactNode; footer?: ReactNode; left: string }) {
  const close = useCallback(() => onClose(), [onClose]);
  // Telefona «atpakaļ» (žests, poga) aizver lapu, nevis pamet pasūtījumu.
  const back = useIosBack(true, close);
  // Tastatūra: lapa nekad nav augstāka par redzamo logu, tāpēc lauks un poga paliek virs tās.
  const vvh = useVisualViewportHeight(true);
  return (
    <SheetLayer onClose={back} label={title} under>
      <div className={s.sheetIn} style={vvh ? { maxHeight: `${Math.round(vvh - 12)}px` } : undefined} data-ios-sheet={title}>
        <Nav title={title} left={left} onLeft={back} />
        <div className={cx(s.scroll, !footer && s.scrollPad)}>{children}</div>
        {footer ? <div className={s.footer}>{footer}</div> : null}
      </div>
    </SheetLayer>
  );
}

/** Gatava lapa no apakšas: virsraksts, «Aizvērt», ritināms saturs, galvenā poga apakšā. */
export function Sheet({ open, left = "Aizvērt", ...p }: { open: boolean; title: string; onClose: () => void; children: ReactNode; footer?: ReactNode; left?: string }) {
  return open ? <SheetBody left={left} {...p} /> : null;
}

export type IosBarAction = { id: string; label: string; icon: IosIconName; onClick: () => void; disabled?: boolean; primary?: boolean };

/** Apakšējā josla: līdz 5 darbībām, viena galvenā (melna). */
export function BottomBar({ actions, label, status }: { actions: readonly IosBarAction[]; label: string; status?: ReactNode }) {
  return (
    <div className={cx("ios-t", s.barWrap)} data-ios-bar="">
      {status}
      {actions.length ? (
        <nav className={s.bar} aria-label={label}>
          {actions.map((a) => (
            <button key={a.id} type="button" className={cx(s.barBtn, a.primary && s.barPri)} onClick={a.onClick} disabled={a.disabled} aria-label={a.label}>
              <Icon name={a.icon} />
              <span>{a.label}</span>
            </button>
          ))}
        </nav>
      ) : null}
    </div>
  );
}

/** Darba statuss virs joslas (FLASH MAX, VIN SCAN, «nokopēts»): teksts, ne krāsains fons; kļūdai sarkans punkts. */
export function BarStatus({ status, onDismiss }: { status: { text: string; tone?: "info" | "ok" | "error"; busy?: boolean; action?: { label: string; onClick: () => void } }; onDismiss?: () => void }) {
  return (
    <div className={s.barStatus} role="status" aria-live="polite" data-admin-dock-status={status.tone ?? "info"}>
      {status.busy ? <span className={s.spinnerSm} aria-hidden /> : status.tone && status.tone !== "info" ? <Dot tone={status.tone === "error" ? "err" : "ok"} /> : null}
      <span className={s.barStatusTx}>{status.text}</span>
      {status.action && !status.busy ? (
        <button type="button" onClick={status.action.onClick}>
          {status.action.label}
        </button>
      ) : null}
      {onDismiss && !status.busy ? (
        <button type="button" aria-label="Aizvērt paziņojumu" onClick={onDismiss}>
          <Icon name="close" size={18} />
        </button>
      ) : null}
    </div>
  );
}

/** Esošs bloks (pogas, formas) jaunajā lapā vai apakšlapā: izskatu dod legacy.css, funkcijas nemainās. */
export function LegacyBody({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div data-ios-page="" className={className}>
      <div className="ios-legacy" data-ios-on="">
        {children}
      </div>
    </div>
  );
}

export function Toast({ text }: { text: string }) {
  if (typeof document === "undefined") return null;
  return createPortal(
    <div className={cx("ios-t", s.toast)} role="status">
      {text}
    </div>,
    document.body,
  );
}
