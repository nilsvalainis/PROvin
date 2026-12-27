"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useContext, useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { AdminBodyPortal } from "@/components/admin/AdminBodyPortal";
import { useAdminShellLayout } from "@/components/admin/AdminShellLayoutContext";
import { useModalBackdropClose } from "@/hooks/useModalBackdropClose";
import { useAdminMobileColorScheme } from "@/components/admin/useAdminMobileViewport";
import { useAdminScrollLockBlurOnClose } from "@/lib/admin-scroll-lock";
import { useVisualViewportHeight } from "@/lib/use-visual-viewport-height";
import { adminChromeDataset } from "@/lib/admin-chrome-attrs";
import { AdminMobileIcon } from "@/components/admin/mobile/AdminMobileIcon";
import type { AdminMobileIconName } from "@/lib/admin-mobile-ds";
import { formatAdminMobileBadgeCount } from "@/lib/admin-mobile-collapse";
import { Sheet as IosSheet } from "@/components/admin/ios/ui";
import "@/components/admin/ios/legacy.css";
import { ADMIN_IOS_MQ } from "@/lib/admin-mobile-shell";
import { AdminPhoneQueryContext } from "@/lib/use-admin-is-phone";
import { IrissPavadzimesMobileBar } from "@/components/admin/IrissPavadzimesMobileBar";
import { AdminWorkspaceSwitch } from "@/components/admin/mobile/AdminWorkspaceSwitch";

function isIrissMenuHome(pathname: string): boolean {
  return pathname === "/admin/iriss" || pathname === "/admin/iriss/";
}

export function AdminMobileTopBar({
  title,
  subtitle,
  backHref,
  onBack,
  trailing,
  children,
  wrapTitle = false,
  monoSubtitle = false,
  hideWorkspaceSwitch = false,
  headerExtra,
}: {
  title: string;
  subtitle?: string;
  backHref?: string;
  onBack?: () => void;
  trailing?: ReactNode;
  children?: ReactNode;
  /** Garš nosaukums divās rindās, nevis „TESTS GL…”. */
  wrapTitle?: boolean;
  /** Apakšvirsraksts (VIN) pilnībā, monospace. */
  monoSubtitle?: boolean;
  /** Bez IRISS/PRO slēdža (pasūtījuma lapā - tas ir sarakstā). */
  hideWorkspaceSwitch?: boolean;
  /** Rinda zem nosaukuma (rezultāts, produkts, summa). */
  headerExtra?: ReactNode;
}) {
  const pathname = usePathname() ?? "";
  const iriss = useAdminShellLayout()?.workspace === "iriss";
  const defaultBackHref = iriss && !onBack && !isIrissMenuHome(pathname) ? "/admin/iriss" : undefined;
  const resolvedBackHref = backHref ?? defaultBackHref;
  const hasBack = Boolean(resolvedBackHref || onBack);
  if (iriss) {
    return (
      <header className="am-topbar flex flex-col gap-2 px-4 pb-4 pt-[calc(env(safe-area-inset-top,0px)+8px)] md:hidden">
        <div className="flex min-h-11 items-center gap-2">
          {hasBack ? (
            resolvedBackHref ? (
              <Link href={resolvedBackHref} aria-label="Atpakaļ" className="am-press grid h-11 w-11 place-items-center rounded-full bg-[var(--fill-secondary)] text-[var(--label)]">
                <AdminMobileIcon name="atpakal" className="h-[18px] w-[18px]" />
              </Link>
            ) : (
              <button type="button" aria-label="Atpakaļ" onClick={onBack} className="am-press grid h-11 w-11 place-items-center rounded-full bg-[var(--fill-secondary)] text-[var(--label)]">
                <AdminMobileIcon name="atpakal" className="h-[18px] w-[18px]" />
              </button>
            )
          ) : null}
          <div className="min-w-0 flex-1">
            <div className="flex min-w-0 items-center gap-2">
              <h1
                className={`min-w-0 truncate font-bold tracking-tight text-[var(--label)] ${
                  hasBack ? "text-[17px] leading-none" : "text-[34px] leading-none"
                }`}
              >
                {title}
              </h1>
              {hasBack ? null : <AdminWorkspaceSwitch />}
            </div>
            {subtitle ? <p className="mt-0.5 truncate text-[13px] text-[var(--label-secondary)]">{subtitle}</p> : null}
          </div>
          {trailing ? <div className="flex shrink-0 items-center gap-1.5">{trailing}</div> : null}
        </div>
        {/* QA 29.10: iekšējās lapās pārslēgs zem virsraksta - nosaukums netiek saīsināts līdz «To...». */}
        {hasBack ? (
          <div className="flex">
            <AdminWorkspaceSwitch />
          </div>
        ) : null}
        {children ? <div className="flex flex-col gap-2">{children}</div> : null}
        <IrissPavadzimesMobileBar embedded />
      </header>
    );
  }
  return (
    <>
      <header className="am-topbar px-4 pb-2 pt-[max(10px,env(safe-area-inset-top))] md:hidden">
        <div className="flex min-h-11 items-center gap-2">
          {hasBack ? (
            resolvedBackHref ? (
              <Link href={resolvedBackHref} aria-label="Atpakaļ" className="am-press grid h-11 w-11 place-items-center rounded-full bg-[var(--fill-secondary)] text-[var(--label)]">
                <AdminMobileIcon name="atpakal" className="h-[18px] w-[18px]" />
              </Link>
            ) : (
              <button type="button" aria-label="Atpakaļ" onClick={onBack} className="am-press grid h-11 w-11 place-items-center rounded-full bg-[var(--fill-secondary)] text-[var(--label)]">
                <AdminMobileIcon name="atpakal" className="h-[18px] w-[18px]" />
              </button>
            )
          ) : null}
          <div className="min-w-0 flex-1">
            <div className="flex min-w-0 items-center gap-2">
              <h1
                className={`min-w-0 font-bold tracking-tight text-[var(--label)] ${
                  wrapTitle ? "line-clamp-2 break-words" : "truncate"
                } ${
                  hasBack ? (wrapTitle ? "text-[17px] leading-tight" : "text-[17px] leading-none") : title.length > 10 ? "text-[28px] leading-none" : "text-[34px] leading-none"
                }`}
              >
                {title}
              </h1>
            </div>
            {subtitle ? (
              <p
                className={`mt-0.5 text-[13px] text-[var(--label-secondary)] ${
                  monoSubtitle ? "font-mono tracking-[0.02em] [overflow-wrap:anywhere]" : "truncate"
                }`}
              >
                {subtitle}
              </p>
            ) : null}
          </div>
          {trailing ? <div className="flex shrink-0 items-center gap-1.5">{trailing}</div> : null}
        </div>
        {headerExtra ? <div className="mt-1.5 flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">{headerExtra}</div> : null}
        {/* QA 29.10: iekšējās lapās pārslēgs otrajā rindā - virsraksts vairs netiek saīsināts līdz «Pa...».
            03.12: arī PRO sākumlapās (Pasūtījumi + 3 pogas nogrieza virsrakstu līdz «Pas…») - vienmēr zem virsraksta. */}
        {!hideWorkspaceSwitch ? (
          <div className="mt-1.5 flex" data-amx-ws-row>
            <AdminWorkspaceSwitch />
          </div>
        ) : null}
      </header>
      {children ? <div className="am-topbar-expand px-4 md:hidden">{children}</div> : null}
    </>
  );
}

/**
 * Telefonā "‹ Atpakaļ" lapām, kurām nav savas mobilās galvenes (PRO "Vairāk" lapas).
 * Atpakaļ pa vēsturi; ja lapa atvērta tieši (nav vēstures), uz Pasūtījumiem.
 */
export function AdminMobileBackRow({ fallbackHref = "/admin/dashboard" }: { fallbackHref?: string }) {
  const router = useRouter();
  return (
    <div data-pro-back-row className="px-4 pt-[max(10px,env(safe-area-inset-top))] md:hidden">
      <button
        type="button"
        aria-label="Atpakaļ"
        onClick={() => {
          if (window.history.length > 1) router.back();
          else router.push(fallbackHref);
        }}
        className="am-press inline-flex min-h-11 items-center gap-1 rounded-full pr-3 text-[17px] font-medium text-[var(--color-provin-accent,#0066d6)]"
      >
        <AdminMobileIcon name="atpakal" className="h-[18px] w-[18px]" />
        Atpakaļ
      </button>
    </div>
  );
}

export function AdminMobileRoundBtn({
  name,
  label,
  onClick,
  href,
  primary = false,
  badge,
}: {
  name: AdminMobileIconName;
  label: string;
  onClick?: () => void;
  href?: string;
  primary?: boolean;
  badge?: number;
}) {
  const count = formatAdminMobileBadgeCount(badge ?? 0);
  const cls = `am-press relative grid h-11 w-11 place-items-center rounded-full ${
    primary ? "bg-[var(--chip-active-bg)] text-[var(--chip-active-fg)]" : "bg-[var(--fill-secondary)] text-[var(--label)]"
  }`;
  const inner = (
    <>
      <AdminMobileIcon name={name} className="h-[18px] w-[18px]" />
      {count ? <span className="am-badge">{count}</span> : null}
    </>
  );
  if (href) {
    return (
      // `admin-nav-link`: admin tēma visām saitēm piespiež melnu krāsu; bez tā "+" uz melnā fona nav redzams.
      <Link href={href} aria-label={label} className={`admin-nav-link ${cls}`}>
        {inner}
      </Link>
    );
  }
  return (
    <button type="button" aria-label={label} onClick={onClick} className={cls}>
      {inner}
    </button>
  );
}

export function AdminMobileSaveStatus({
  saved,
  busy,
  onSave,
}: {
  saved: boolean;
  busy?: boolean;
  onSave?: () => void;
}) {
  const label = busy ? "Saglabā…" : saved ? "Saglabāts" : "Nav saglabāts";
  return (
    <button
      type="button"
      onClick={saved ? undefined : onSave}
      disabled={busy || saved}
      className="am-hit inline-flex h-[26px] items-center gap-1 rounded-full bg-[var(--am-fill)] px-2 text-[12px] font-medium text-[var(--am-ink2)]"
    >
      <AdminMobileIcon name={saved ? "saglabats" : "navSaglabats"} className={`h-3.5 w-3.5 ${busy ? "animate-spin" : ""}`} />
      {label}
    </button>
  );
}

export function AdminMobileChips({
  items,
  value,
  onChange,
}: {
  items: { id: string; label: string; count?: number }[];
  value: string;
  onChange: (id: string) => void;
}) {
  return (
    <div className="am-chip-fade -mx-1 flex gap-1.5 overflow-x-auto pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
      {items.map((it) => {
        const on = it.id === value;
        return (
          <button
            key={it.id}
            type="button"
            aria-pressed={on}
            onClick={() => onChange(it.id)}
            className={`am-press inline-flex h-11 shrink-0 items-center gap-1.5 rounded-full px-3 text-[13px] ${
              on
                ? "bg-[var(--chip-active-bg)] font-semibold text-[var(--chip-active-fg)]"
                : "bg-[var(--fill-secondary)] font-medium text-[var(--label)]"
            }`}
          >
            {it.label}
            {it.count != null ? (
              <span className="am-chip-count tabular-nums opacity-60">{it.count}</span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}

export function AdminMobileSegments({
  items,
  value,
  onChange,
  size = "md",
}: {
  items: { id: string; label: string; count?: number }[];
  value: string;
  onChange: (id: string) => void;
  /** «lg» (03.12): katrs segments ≥44 px augsts un 13 px teksts - īkšķim (PRO filtri). */
  size?: "md" | "lg";
}) {
  const lg = size === "lg";
  const i = Math.max(0, items.findIndex((it) => it.id === value));
  const n = Math.max(1, items.length);
  return (
    <div
      className={`relative flex overflow-hidden rounded-full bg-[var(--am-fill)] p-0.5 ${lg ? "h-[50px]" : "h-11"}`}
      role="tablist"
      data-amx-seg-size={lg ? "lg" : undefined}
    >
      <span
        aria-hidden
        className="pointer-events-none absolute top-0.5 bottom-0.5 rounded-full bg-[var(--am-s1)] shadow-sm"
        style={{
          width: `calc((100% - 4px) / ${n})`,
          transform: `translateX(${i * 100}%)`,
          transition: "transform var(--d-std) var(--ease-out)",
        }}
      />
      {items.map((it) => {
        const on = it.id === value;
        return (
          <button
            key={it.id}
            type="button"
            role="tab"
            aria-selected={on}
            onClick={() => onChange(it.id)}
            className={`relative z-[1] h-full min-w-0 flex-1 truncate px-0.5 font-semibold ${lg ? "text-[13px]" : "text-[11px]"} ${on ? "text-[var(--am-ink)]" : "text-[var(--am-ink2)]"}`}
          >
            {lg && it.count != null ? (
              <span className="flex flex-col items-center leading-[1.1] [&_span]:![color:inherit] ![color:inherit]">
                <span className="max-w-full truncate">{it.label}</span>
                <span className="text-[11px] font-medium tabular-nums opacity-70">{it.count}</span>
              </span>
            ) : (
              <>
                {it.label}
                {it.count != null ? ` ${it.count}` : null}
              </>
            )}
          </button>
        );
      })}
    </div>
  );
}

export function AdminMobileCard({ children, href, onClick, className = "" }: { children: ReactNode; href?: string; onClick?: () => void; className?: string }) {
  const cls = `am-row am-press relative block rounded-[22px] bg-[var(--am-s1)] p-3.5 shadow-[var(--am-card-shadow)] ${className}`;
  if (href) {
    return (
      <Link href={href} className={cls} onClick={onClick}>
        {children}
      </Link>
    );
  }
  if (onClick) {
    return (
      <button type="button" className={`${cls} w-full text-left`} onClick={onClick}>
        {children}
      </button>
    );
  }
  return <div className={cls}>{children}</div>;
}

export function AdminMobileStatusTag({
  children,
  onClick,
}: {
  children: ReactNode;
  onClick?: (e: { stopPropagation: () => void }) => void;
}) {
  const cls =
    "inline-flex min-h-11 items-center gap-0.5 rounded-[10px] bg-[var(--fill-secondary)] px-2.5 text-[12px] font-medium text-[var(--label-secondary)]";
  if (onClick) {
    return (
      <button type="button" className={cls} onClick={onClick}>
        {children}
      </button>
    );
  }
  return <span className={cls}>{children}</span>;
}

export function AdminMobileCountBadge({ n, floating = false }: { n: number; floating?: boolean }) {
  const label = formatAdminMobileBadgeCount(n);
  if (!label) return null;
  if (floating) {
    return <span className="am-badge">{label}</span>;
  }
  return (
    <span className="inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-[var(--badge-bg)] px-1 text-[11px] font-semibold tabular-nums text-[var(--badge-fg)]">
      {label}
    </span>
  );
}

type AdminMobileSheetProps = {
  open: boolean;
  title: string;
  subtitle?: string;
  onClose: () => void;
  children: ReactNode;
  action?: ReactNode;
  /** Solid card (LIMITI). Default glass stays for other sheets. */
  opaque?: boolean;
  /** Virs cita fiksēta dialoga (piem. piedāvājuma redaktors z-120). Noklusējums - no CSS (50). */
  zIndex?: number;
};

/** iOS slāņa lapās (līdz 1023 px) - kopīgā lapa no apakšas (components/admin/ios), citur - līdzšinējā. */
export function AdminMobileSheet(props: AdminMobileSheetProps) {
  const ios = useContext(AdminPhoneQueryContext) === ADMIN_IOS_MQ;
  if (!ios) return <AdminMobileGlassSheet {...props} />;
  return (
    <IosSheet open={props.open} title={props.title} onClose={props.onClose}>
      <div className="ios-legacy" data-ios-legacy-sheet="">
        {props.subtitle ? <p>{props.subtitle}</p> : null}
        {props.children}
        {props.action}
      </div>
    </IosSheet>
  );
}

function AdminMobileGlassSheet({
  open,
  title,
  subtitle,
  onClose,
  children,
  action,
  opaque = false,
  zIndex,
}: AdminMobileSheetProps) {

  const [shown, setShown] = useState(open);
  const theme = useAdminMobileColorScheme();
  const layoutWorkspace = useAdminShellLayout()?.workspace ?? "pro";
  const rootRef = useRef<HTMLDivElement>(null);
  // Aizverot: fokuss (meklēšanas lauks) tiek noņemts PIRMS ritināšanas atbrīvošanas - citādi telefonā pēc auto izvēles
  // tastatūra atstāja lapu nobīdītu un formas apakšu nevarēja aizritināt (Pavadzīmes, 19.11).
  useAdminScrollLockBlurOnClose(open, rootRef);
  // Ar atvērtu tastatūru 85vh paliek zem tās - ierobežojam ar redzamo logu.
  const vvh = useVisualViewportHeight(open);
  useEffect(() => {
    if (open) setShown(true);
  }, [open]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);
  const scrimClose = useModalBackdropClose(onClose);
  if (!shown) return null;
  const panel = (
    <div ref={rootRef} className="admin-m admin-sheet-root md:hidden" role="dialog" aria-modal="true" aria-label={title} data-open={open ? "true" : "false"} style={zIndex != null ? { zIndex } : undefined} {...adminChromeDataset(layoutWorkspace, theme)}>
      <button
        type="button"
        aria-label="Aizvērt"
        className="admin-sheet-scrim"
        {...scrimClose}
        onTransitionEnd={() => {
          if (!open) setShown(false);
        }}
      />
      <div
        className={`${opaque ? "admin-sheet-opaque" : "am-glass"} admin-sheet-panel flex max-h-[85dvh] flex-col rounded-t-[36px] px-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-2 ${
          open ? "" : "admin-sheet-out"
        }`}
        style={vvh ? { maxHeight: `${Math.round(Math.min(vvh * 0.85, vvh - 8))}px` } : undefined}
      >
        <div className="mx-auto mb-3 h-1 w-10 shrink-0 rounded-full bg-[var(--am-fill2)]" aria-hidden />
        <div className="mb-3 flex shrink-0 items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-[19px] font-bold text-[var(--am-ink)]">{title}</h2>
            {subtitle ? <p className="mt-0.5 text-[13px] text-[var(--am-ink2)]">{subtitle}</p> : null}
          </div>
          <button type="button" aria-label="Aizvērt" onClick={onClose} className="am-press grid h-11 w-11 shrink-0 place-items-center rounded-full bg-[var(--am-fill)]">
            <AdminMobileIcon name="aizvert" className="h-4 w-4" />
          </button>
        </div>
        <div className="min-h-0 overflow-y-auto overscroll-contain [touch-action:pan-y] [-webkit-overflow-scrolling:touch]">
          {children}
          {action}
        </div>
      </div>
    </div>
  );
  return <AdminBodyPortal>{panel}</AdminBodyPortal>;
}

export function AdminMobileSectionNav({
  items,
  activeId,
  onPick,
}: {
  items: { id: string; label: string }[];
  activeId: string;
  onPick: (id: string) => void;
}) {
  return (
    <div className="am-chip-fade -mx-1 mt-3 flex gap-1.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
      {items.map((it) => {
        const on = it.id === activeId;
        return (
          <button
            key={it.id}
            type="button"
            aria-current={on ? "true" : undefined}
            onClick={() => onPick(it.id)}
            className={`am-press inline-flex h-11 shrink-0 items-center rounded-full px-3 text-[13px] ${
              on
                ? "bg-[var(--chip-active-bg)] font-semibold text-[var(--chip-active-fg)]"
                : "bg-[var(--fill-secondary)] text-[var(--label)]"
            }`}
          >
            {it.label}
          </button>
        );
      })}
    </div>
  );
}

export type AdminMobileDockStatus = {
  text: string;
  tone?: "info" | "ok" | "error";
  busy?: boolean;
  /** Neobligāta poga statusā (piem. FLASH MAX noslēguma pārbaudes ieteikumi). */
  action?: { label: string; onClick: () => void };
};

export function AdminMobileActionDock({
  actions,
  more,
  status = null,
  onDismissStatus,
  glass = false,
}: {
  actions: {
    id: string;
    label: string;
    icon: AdminMobileIconName;
    onClick?: () => void;
    href?: string;
    disabled?: boolean;
    /** Stikla joslā - zilā galvenā darbība (piem. «Sūtīt»). */
    primary?: boolean;
  }[];
  more?: () => void;
  /** Īss stāvoklis virs doka (FLASH MAX progress, VIN SCAN, „nokopēts”), lai darbība nav „klusa”. */
  status?: AdminMobileDockStatus | null;
  onDismissStatus?: () => void;
  /** 22.11 makets v2: viena stikla josla ar 5 vienādām vietām; «Vairāk» ar nosaukumu, nevis melns aplis. */
  glass?: boolean;
}) {
  const tone = status?.tone ?? "info";
  return (
    <div
      className={`pointer-events-none fixed inset-x-0 bottom-0 z-[30] flex items-end justify-center gap-2 px-3 pb-[max(10px,env(safe-area-inset-bottom))] pt-2 md:hidden${glass ? " amx" : ""}`}
      data-amx-dock={glass ? "glass" : undefined}
    >
      {status ? (
        <div
          role="status"
          aria-live="polite"
          data-admin-dock-status={tone}
          className={`pointer-events-auto absolute inset-x-3 bottom-[calc(100%-4px)] flex items-start gap-2 rounded-2xl px-3 py-2 text-[13px] leading-snug shadow-[var(--am-glass-shadow)] ${
            tone === "error"
              ? "bg-[#fdecec] text-[#b42318]"
              : tone === "ok"
                ? "bg-[#e8f5e9] text-[#1b5e20]"
                : "am-glass text-[var(--am-ink)]"
          }`}
        >
          {status.busy ? (
            <span className="mt-[3px] inline-block h-3 w-3 shrink-0 animate-spin rounded-full border-2 border-current border-t-transparent" aria-hidden />
          ) : null}
          <span className="min-w-0 flex-1 whitespace-pre-line">{status.text}</span>
          {status.action && !status.busy ? (
            <button
              type="button"
              onClick={status.action.onClick}
              className="-my-0.5 min-h-8 shrink-0 rounded-full bg-[var(--am-ink)] px-3 text-[12px] font-semibold text-[var(--am-s1)]"
            >
              {status.action.label}
            </button>
          ) : null}
          {onDismissStatus && !status.busy ? (
            <button type="button" aria-label="Aizvērt paziņojumu" onClick={onDismissStatus} className="-mr-1 shrink-0 px-1 text-[15px] leading-none opacity-60">
              ×
            </button>
          ) : null}
        </div>
      ) : null}
      {glass ? (
        <nav className="amx-dock5 pointer-events-auto min-w-0 flex-1" aria-label="Pasūtījuma darbības">
          {actions.map((a) => {
            const inner = (
              <>
                <AdminMobileIcon name={a.icon} className="h-5 w-5" />
                <span className="max-w-full truncate px-0.5 text-center leading-none">{a.label}</span>
              </>
            );
            if (a.href && !a.disabled) {
              return (
                <a key={a.id} href={a.href} target="_blank" rel="noopener noreferrer" className="am-press" data-amx-primary={a.primary ? "true" : undefined}>
                  {inner}
                </a>
              );
            }
            return (
              <button
                key={a.id}
                type="button"
                aria-label={a.label}
                disabled={a.disabled}
                onClick={a.onClick}
                className="am-press"
                data-amx-primary={a.primary ? "true" : undefined}
              >
                {inner}
              </button>
            );
          })}
          {more ? (
            <button type="button" aria-label="Vairāk" onClick={more} className="am-press">
              <AdminMobileIcon name="vairak" className="h-5 w-5" />
              <span className="max-w-full truncate px-0.5 text-center leading-none">Vairāk</span>
            </button>
          ) : null}
        </nav>
      ) : (
      <nav className="am-glass pointer-events-auto flex h-[62px] min-w-0 flex-1 items-stretch rounded-full px-1.5">
        {actions.map((a) => {
          const inner = (
            <>
              <AdminMobileIcon name={a.icon} className="h-5 w-5" />
              <span className="max-w-full truncate px-0.5 text-center text-[10px] font-medium leading-none">{a.label}</span>
            </>
          );
          const cls = `am-press flex min-w-0 flex-1 flex-col items-center justify-center gap-0.5 text-[var(--am-ink)] disabled:opacity-35`;
          if (a.href && !a.disabled) {
            return (
              <a key={a.id} href={a.href} target="_blank" rel="noopener noreferrer" className={cls}>
                {inner}
              </a>
            );
          }
          return (
            <button key={a.id} type="button" aria-label={a.label} disabled={a.disabled} onClick={a.onClick} className={cls}>
              {inner}
            </button>
          );
        })}
      </nav>
      )}
      {more && !glass ? (
        <button
          type="button"
          aria-label="Vairāk"
          onClick={more}
          className="am-press pointer-events-auto grid h-14 w-14 shrink-0 place-items-center rounded-full bg-[var(--am-ink)] text-[var(--am-s1)] shadow-[var(--am-glass-shadow)]"
        >
          <AdminMobileIcon name="vairak" className="h-5 w-5" />
        </button>
      ) : null}
    </div>
  );
}

export function AdminMobileSearchField({
  value,
  onChange,
  placeholder,
  onSubmit,
  trailing,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder: string;
  onSubmit?: () => void;
  trailing?: ReactNode;
}) {
  return (
    <label className="am-search text-[var(--label-secondary)]">
      <AdminMobileIcon name="meklet" className="h-4 w-4" />
      <input
        type="search"
        inputMode="search"
        enterKeyHint="search"
        autoComplete="off"
        spellCheck={false}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") onSubmit?.();
        }}
        placeholder={placeholder}
        className="min-w-0 flex-1 bg-transparent text-[15px] text-[var(--am-ink)] outline-none placeholder:text-[var(--am-ink3)]"
      />
      {trailing}
    </label>
  );
}

export function AdminMobilePrimaryButton({ children, onClick, disabled }: { children: ReactNode; onClick?: () => void; disabled?: boolean }) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className="am-press h-11 w-full rounded-full bg-[var(--am-btn-primary-bg,var(--am-ink))] text-[16px] font-semibold text-[var(--am-btn-primary-fg,var(--am-s1))] disabled:bg-[var(--fill-secondary)] disabled:text-[var(--label-secondary)]"
    >
      {children}
    </button>
  );
}

export function AdminMobileSecondaryButton({ children, onClick, disabled }: { children: ReactNode; onClick?: () => void; disabled?: boolean }) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className="am-press flex h-11 w-full items-center justify-center gap-2 rounded-full bg-[var(--am-fill)] text-[15px] font-semibold text-[var(--am-ink)] disabled:opacity-40"
    >
      {children}
    </button>
  );
}

export function AdminMobileTabPill({ index, count }: { index: number; count: number }) {
  if (index < 0 || count <= 0) return null;
  const style: CSSProperties = {
    width: `calc((100% - 12px) / ${count})`,
    transform: `translateX(${index * 100}%)`,
    transition: "transform var(--d-std) var(--ease-out)",
  };
  return (
    <span
      aria-hidden
      className="pointer-events-none absolute top-1 bottom-1 left-1.5 rounded-full bg-[var(--am-fill2)]"
      style={style}
    />
  );
}
