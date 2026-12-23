"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useAdminScrollLock } from "@/lib/admin-scroll-lock";
import type { PlateRing } from "@/lib/iriss-waybill-ios";
import s from "./waybill-ios.module.css";

export const cx = (...a: Array<string | false | null | undefined>) => a.filter(Boolean).join(" ");
export { s as styles };

export function Grp({ children, id, className }: { children: ReactNode; id?: string; className?: string }) {
  return (
    <div className={cx(s.grp, className)} id={id}>
      {children}
    </div>
  );
}

export function Gh({ children }: { children: ReactNode }) {
  return <h3 className={s.gh}>{children}</h3>;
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
}) {
  const inner = (
    <>
      <span className={s.main}>
        <span className={cx(s.tt, strong && s.strong)}>{tt}</span>
        {sb ? <span className={s.sb}>{sb}</span> : null}
      </span>
      {val ? <span className={s.val}>{val}</span> : null}
      {end ? <span className={s.end}>{end}</span> : null}
      {ck ? <span className={s.ck} aria-label="izvēlēts" /> : null}
      {chv ? <span className={s.chv} aria-hidden /> : null}
    </>
  );
  if (!onClick && !href) return <div className={s.row}>{inner}</div>;
  if (href && !onClick) {
    return (
      <a className={cx(s.row, act && s.act)} href={href} {...(newTab ? { target: "_blank", rel: "noopener noreferrer" } : {})}>
        {inner}
      </a>
    );
  }
  return (
    <button type="button" id={id} className={cx(s.row, act && s.act)} onClick={onClick} disabled={disabled} aria-label={label}>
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

const R = 19;
const C = 2 * Math.PI * R;

export function RingSvg({ share, tone, spin }: { share: number; tone?: "ok" | "soon" | "idle"; spin?: boolean }) {
  const col = tone === "soon" ? "var(--orange)" : tone === "ok" ? "var(--green)" : "var(--grey)";
  return (
    <svg viewBox="0 0 44 44" aria-hidden="true" className={spin ? s.spin : undefined}>
      <circle cx="22" cy="22" r={R} fill="none" stroke="var(--track)" strokeWidth="4" />
      {share > 0 ? (
        <circle
          className={s.arc}
          cx="22"
          cy="22"
          r={R}
          fill="none"
          stroke={col}
          strokeWidth="4"
          strokeLinecap="round"
          strokeDasharray={`${(share * C).toFixed(2)} ${(C + 1).toFixed(2)}`}
          transform="rotate(-90 22 22)"
        />
      ) : null}
    </svg>
  );
}

export function Ring({ ring, big, text, share, tone, spin, plate }: { ring?: PlateRing; big?: boolean; plate?: boolean; text?: string; share?: number; tone?: "ok" | "soon" | "idle"; spin?: boolean }) {
  const t = text ?? ring?.center ?? "";
  const small = ring ? ring.state !== "busy" : false;
  const minutes = ring ? ring.state === "busy" && ring.minutes < 60 : false;
  return (
    <span className={cx(s.ring, big && s.big)}>
      <RingSvg share={share ?? ring?.share ?? 0} tone={tone ?? ring?.tone} spin={spin ?? ring?.state === "issuing"} />
      <span className={cx(s.ringC, small && (ring?.state === "issuing" ? s.t2 : s.t), minutes && s.m, plate && s.plateT)}>{t}</span>
    </span>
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

/** Apstiprinājuma logs virs lapas: «Atcelt» vienmēr, fons neko nedara. */
export function AlertBox({ title, text, yes, onYes, onNo, busy, extra }: { title: string; text: string; yes: string; onYes: () => void; onNo: () => void; busy?: boolean; extra?: ReactNode }) {
  const h = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    h.current?.focus({ preventScroll: true });
  }, []);
  return (
    <div className={s.alert}>
      <div className={s.alertBox} role="alertdialog" aria-modal="true" aria-labelledby="wbios-alert-h">
        <h2 id="wbios-alert-h" tabIndex={-1} ref={h}>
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
export function SheetLayer({ children, full, onClose, locked, label = "Pavadzīme" }: { children: ReactNode; full?: boolean; onClose: () => void; locked?: boolean; label?: string }) {
  useAdminScrollLock(true);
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
      className={s.layer}
      data-wbios-layer=""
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

export function Toast({ text }: { text: string }) {
  if (typeof document === "undefined") return null;
  return createPortal(
    <div className={s.toast} role="status">
      {text}
    </div>,
    document.body,
  );
}
