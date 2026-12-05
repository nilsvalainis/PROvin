"use client";

import Link from "next/link";
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode, type PointerEvent as ReactPointerEvent } from "react";
import { AdminMobileSheet } from "@/components/admin/mobile/AdminMobileChrome";
import { MenuIcon, menuIconBleed, menuIconLight, menuIconPadded } from "@/components/admin/mobile/MenuIcons";
import {
  MENU_SIZE_LABEL,
  MENU_TAP_GUARD_MS,
  addMenuEntry,
  defaultMenuLayout,
  menuLayoutStorageKey,
  menuSpan,
  menuTapAllowed,
  missingMenuItems,
  moveMenuEntry,
  nextMenuSize,
  normalizeMenuLayout,
  parseMenuLayout,
  removeMenuEntry,
  setMenuEntrySize,
  type MenuCatalogItem,
  type MenuLayout,
  type MenuSize,
} from "@/lib/admin-menu-layout";

/** Cik ilgi jātur nospiestu, lai ieslēgtos kārtošana (kā iOS). */
const LONG_PRESS_MS = 420;
/** Ja pirksts pārvietojas vairāk, tā ir ritināšana, nevis nospiešana. */
const MOVE_CANCEL_PX = 10;

/** Pārlūkā pirms pirmās zīmēšanas (izkārtojums nemainās acu priekšā), serverī parasts efekts. */
const useBeforePaintEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

type Props = {
  workspace: "iriss" | "pro";
  catalog: MenuCatalogItem[];
  defaultIds: readonly string[];
  /** Skaits nozīmītē: ikonai un arī logrīkam, kas samazināts līdz ikonai. */
  badgeOf: (item: MenuCatalogItem) => number;
  /** Logrīks sarkanā tonī (piem. ir kavētie). */
  alertOf?: (item: MenuCatalogItem) => boolean;
  /** Ja saite atkarīga no datiem (piem. tikai kavētie). Noklusējums: item.href. */
  hrefOf?: (item: MenuCatalogItem) => string;
  renderWidget: (item: MenuCatalogItem, size: MenuSize) => ReactNode;
  /**
   * Servera saglabātais izkārtojums no lapas renderēšanas: masīvs = rāda uzreiz, null = nav saglabāts,
   * undefined = nav zināms (pārlūks to ielādē pats, bet nepārkārto režģi, ja tam jau pieskārās).
   */
  initialLayout?: MenuLayout | null;
};

/**
 * iOS stila sākuma režģis: nospied un tur, lai kārtotu, noņemtu vai mainītu izmēru;
 * "+ Pievienot" atver visu, ko vēl nav režģī.
 */
export function MenuGrid({ workspace, catalog, defaultIds, badgeOf, alertOf, hrefOf, renderWidget, initialLayout }: Props) {
  const fallback = useMemo(() => defaultMenuLayout(catalog, defaultIds), [catalog, defaultIds]);
  const byId = useMemo(() => new Map(catalog.map((c) => [c.id, c])), [catalog]);
  const fromServer = Boolean(initialLayout && initialLayout.length > 0);
  const [layout, setLayout] = useState<MenuLayout>(() =>
    fromServer ? normalizeMenuLayout(initialLayout, catalog, fallback) : fallback,
  );
  const [ready, setReady] = useState(false);
  const [editing, setEditing] = useState(false);
  const [dragId, setDragId] = useState<string | null>(null);
  const [addOpen, setAddOpen] = useState(false);
  const [syncHint, setSyncHint] = useState<string | null>(null);

  const pressRef = useRef<{ x: number; y: number; timer: number } | null>(null);
  const suppressClickRef = useRef(false);
  const dragIndexRef = useRef(-1);
  const skipNextSyncRef = useRef(false);
  const userChangedRef = useRef(false);
  /** Lietotājs jau pieskārās režģim: vēlu atnākušais izkārtojums vairs neko nepārbīda zem pirksta (j23). */
  const touchedRef = useRef(false);
  /** Ikona, kuras sadaļa pašlaik atveras: citi pieskārieni to nepārraksta (j23). */
  const pendingTapRef = useRef<{ id: string; at: number } | null>(null);
  const [pendingId, setPendingId] = useState<string | null>(null);
  useEffect(() => {
    if (!pendingId) return;
    // Ja navigācija neizdevās (nav tīkla), pēc brīža ikonas atkal strādā kā parasti.
    const t = window.setTimeout(() => {
      pendingTapRef.current = null;
      setPendingId(null);
    }, MENU_TAP_GUARD_MS);
    return () => window.clearTimeout(t);
  }, [pendingId]);
  const edit = (fn: (prev: MenuLayout) => MenuLayout) => {
    userChangedRef.current = true;
    setLayout(fn);
  };
  const storageKey = menuLayoutStorageKey(workspace);

  // Ielādē saglabāto izkārtojumu tikai pēc montāžas (serverī un pārlūkā tas pats HTML, nav hydration atšķirību).
  // Ja serveris to jau iedeva lapā, nekas netiek pārkārtots: tieši šī pārkārtošana zem pirksta atvēra citu sadaļu (j23).
  useBeforePaintEffect(() => {
    if (fromServer) {
      setReady(true);
      return;
    }
    let raw: unknown = null;
    try {
      raw = parseMenuLayout(localStorage.getItem(storageKey));
    } catch {
      raw = null;
    }
    if (!touchedRef.current) setLayout(normalizeMenuLayout(raw, catalog, fallback));
    setReady(true);
    // null: serveris jau pateica, ka saglabāta izkārtojuma nav.
    if (initialLayout === null) return;
    // Servera izkārtojums (kopīgs iPhone un datoram) aizstāj vietējo, ja tāds ir.
    let stop = false;
    void fetch(`/api/admin/menu-layout?ws=${workspace}`, { credentials: "include", cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { layout?: unknown } | null) => {
        if (stop) return;
        if (!data || !Array.isArray(data.layout) || data.layout.length === 0) {
          if (!touchedRef.current) setSyncHint("Kopīgotais izkārtojums šobrīd nav pieejams.");
          return;
        }
        if (touchedRef.current) return;
        skipNextSyncRef.current = true;
        setSyncHint(null);
        setLayout(normalizeMenuLayout(data.layout, catalog, fallback));
      })
      .catch(() => {
        if (!stop && !touchedRef.current) setSyncHint("Kopīgotais izkārtojums šobrīd nav pieejams.");
      });
    return () => {
      stop = true;
    };
    // Katalogs un noklusējums nemainās starp renderēšanām; izmaiņa ir apzināta.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storageKey]);

  useEffect(() => {
    if (!ready) return;
    try {
      localStorage.setItem(storageKey, JSON.stringify(layout));
    } catch {
      // nav krātuves (privātais režīms): izkārtojums paliek tikai šajā sesijā
    }
    // Uz serveri tikai lietotāja izmaiņas (ne pirmo ielādi un ne paša servera atbildi).
    if (skipNextSyncRef.current || !userChangedRef.current) {
      skipNextSyncRef.current = false;
      return;
    }
    const t = window.setTimeout(() => {
      void fetch("/api/admin/menu-layout", {
        method: "PUT",
        credentials: "include",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ ws: workspace, layout }),
      })
        .then((r) => {
          if (!r.ok) setSyncHint("Neizdevās saglabāt izkārtojumu. Mēģini vēlreiz.");
          else setSyncHint(null);
        })
        .catch(() => setSyncHint("Neizdevās saglabāt izkārtojumu. Mēģini vēlreiz."));
    }, 800);
    return () => window.clearTimeout(t);
  }, [layout, ready, storageKey, workspace]);

  function cancelPress() {
    if (pressRef.current) window.clearTimeout(pressRef.current.timer);
    pressRef.current = null;
  }

  function onPointerDown(e: ReactPointerEvent<HTMLDivElement>, id: string, index: number) {
    if (editing) {
      dragIndexRef.current = index;
      setDragId(id);
      const move = (ev: PointerEvent) => {
        const el = document.elementFromPoint(ev.clientX, ev.clientY)?.closest?.("[data-menu-idx]") as HTMLElement | null;
        if (!el) return;
        const to = Number(el.dataset.menuIdx);
        if (!Number.isFinite(to) || to === dragIndexRef.current) return;
        const from = dragIndexRef.current;
        dragIndexRef.current = to;
        edit((prev) => moveMenuEntry(prev, from, to));
      };
      const up = () => {
        window.removeEventListener("pointermove", move);
        window.removeEventListener("pointerup", up);
        window.removeEventListener("pointercancel", up);
        dragIndexRef.current = -1;
        setDragId(null);
      };
      window.addEventListener("pointermove", move);
      window.addEventListener("pointerup", up);
      window.addEventListener("pointercancel", up);
      return;
    }
    cancelPress();
    const x = e.clientX;
    const y = e.clientY;
    const timer = window.setTimeout(() => {
      suppressClickRef.current = true;
      setEditing(true);
      pressRef.current = null;
      try {
        navigator.vibrate?.(12);
      } catch {
        // nav vibrācijas
      }
    }, LONG_PRESS_MS);
    pressRef.current = { x, y, timer };
  }

  function onPointerMove(e: ReactPointerEvent<HTMLDivElement>) {
    const p = pressRef.current;
    if (!p) return;
    if (Math.hypot(e.clientX - p.x, e.clientY - p.y) > MOVE_CANCEL_PX) cancelPress();
  }

  function removeItem(id: string) {
    edit((prev) => removeMenuEntry(prev, id));
  }

  function cycleSize(id: string) {
    const item = byId.get(id);
    if (!item) return;
    edit((prev) => {
      const cur = prev.find((e) => e.id === id);
      if (!cur) return prev;
      return setMenuEntrySize(prev, catalog, id, nextMenuSize(item, cur.size));
    });
  }

  const missing = missingMenuItems(layout, catalog);

  return (
    <div className="menu-home">
      {editing ? (
        <div className="menu-edit-bar" role="toolbar" aria-label="Kārtošana">
          <button type="button" className="menu-edit-btn" onClick={() => setAddOpen(true)} disabled={missing.length === 0}>
            + Pievienot
          </button>
          <span className="menu-edit-hint">Velc, lai kārtotu</span>
          <button type="button" className="menu-edit-btn menu-edit-done" onClick={() => setEditing(false)}>
            Gatavs
          </button>
        </div>
      ) : null}

      <div
        className={`menu-grid${editing ? " is-editing" : ""}`}
        onPointerDownCapture={() => {
          touchedRef.current = true;
        }}
      >
        {layout.map((entry, index) => {
          const item = byId.get(entry.id);
          if (!item) return null;
          const span = menuSpan(entry.size);
          // Logrīks, kas samazināts līdz ikonai, izskatās un uzvedas kā ikona (skaits nozīmītē).
          const isWidget = item.kind === "widget" && entry.size !== "app";
          const badge = isWidget ? 0 : badgeOf(item);
          const alert = Boolean(alertOf?.(item));
          return (
            <div
              key={entry.id}
              data-menu-idx={index}
              className={`menu-tile ${isWidget ? "menu-widget" : "menu-app"}${alert ? " menu-alert" : ""}${dragId === entry.id ? " is-dragging" : ""}${pendingId === entry.id ? " is-pending" : ""}`}
              style={{
                gridColumn: `span ${span.cols}`,
                gridRow: `span ${span.rows}`,
                ["--menu-tone" as string]: item.tone,
                ...(item.ink ? { ["--menu-ink" as string]: item.ink } : {}),
                animationDelay: `${-((index % 5) * 0.09)}s`,
              }}
              onPointerDown={(e) => onPointerDown(e, entry.id, index)}
              onPointerMove={onPointerMove}
              onPointerUp={cancelPress}
              onPointerCancel={cancelPress}
              onContextMenu={(e) => e.preventDefault()}
            >
              <Link
                href={hrefOf ? hrefOf(item) : item.href}
                className="menu-tile-link"
                aria-label={item.title}
                tabIndex={editing ? -1 : 0}
                draggable={false}
                onDragStart={(e) => e.preventDefault()}
                onClick={(e) => {
                  if (editing || suppressClickRef.current) {
                    e.preventDefault();
                    suppressClickRef.current = false;
                    return;
                  }
                  const now = Date.now();
                  if (!menuTapAllowed(pendingTapRef.current, entry.id, now)) {
                    e.preventDefault();
                    return;
                  }
                  pendingTapRef.current = { id: entry.id, at: now };
                  setPendingId(entry.id);
                }}
              >
                {isWidget ? (
                  <>
                    {item.hideHead ? null : (
                      <span className="menu-widget-head">
                        <MenuIcon name={item.icon} size={14} />
                        {item.title}
                      </span>
                    )}
                    <span className="menu-widget-body">{renderWidget(item, entry.size)}</span>
                  </>
                ) : (
                  <>
                    <span
                      className={`menu-app-icon${menuIconBleed(item.icon) ? " is-bleed" : ""}${menuIconPadded(item.icon) ? " is-pad" : ""}${item.ink || menuIconLight(item.icon) ? " is-light" : ""}`}
                    >
                      <MenuIcon name={item.icon} size={menuIconBleed(item.icon) ? 58 : menuIconPadded(item.icon) ? 40 : item.icon === "pin" ? 34 : 28} />
                    </span>
                    <span className="menu-app-label">{item.title}</span>
                    {badge > 0 ? <span className="menu-badge">{badge > 99 ? "99+" : badge}</span> : null}
                  </>
                )}
              </Link>

              {editing ? (
                <button
                  type="button"
                  className="menu-remove"
                  aria-label={`Noņemt: ${item.title}`}
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={() => removeItem(entry.id)}
                >
                  <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden>
                    <path d="M6 12h12" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
                  </svg>
                </button>
              ) : null}
              {editing && item.sizes.length > 1 ? (
                <button
                  type="button"
                  className="menu-size"
                  aria-label={`Izmērs ${MENU_SIZE_LABEL[entry.size]}, mainīt`}
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={() => cycleSize(entry.id)}
                >
                  {MENU_SIZE_LABEL[entry.size]}
                </button>
              ) : null}
            </div>
          );
        })}
      </div>

      {syncHint ? (
        <p className="menu-hint" role="status">
          {syncHint}
        </p>
      ) : null}
      {!editing ? <p className="menu-hint">Nospied un tur, lai kārtotu vai pievienotu</p> : null}

      <AdminMobileSheet open={addOpen} title="Pievienot" subtitle="Izvēlies, ko likt sākumā un kādā izmērā" onClose={() => setAddOpen(false)}>
        <ul className="menu-gallery">
          {missing.length === 0 ? <li className="menu-gallery-empty">Viss jau ir sākumā.</li> : null}
          {missing.map((item) => (
            <li key={item.id} className="menu-gallery-row">
              <span
                className={`menu-gallery-icon${menuIconBleed(item.icon) ? " is-bleed" : ""}${menuIconPadded(item.icon) ? " is-pad" : ""}${item.ink || menuIconLight(item.icon) ? " is-light" : ""}`}
                style={{ ["--menu-tone" as string]: item.tone, ...(item.ink ? { ["--menu-ink" as string]: item.ink } : {}) }}
              >
                <MenuIcon name={item.icon} size={menuIconBleed(item.icon) ? 44 : 28} />
              </span>
              <span className="menu-gallery-text">
                <span className="menu-gallery-title">{item.title}</span>
                <span className="menu-gallery-kind">{item.kind === "widget" ? "Logrīks" : "Ikona"}</span>
              </span>
              <span className="menu-gallery-sizes">
                {item.sizes.map((s) => (
                  <button
                    key={s}
                    type="button"
                    className="menu-gallery-size"
                    onClick={() => {
                      edit((prev) => addMenuEntry(prev, item, s));
                      setAddOpen(false);
                    }}
                  >
                    {s === "app" ? (item.kind === "widget" ? "Ikona" : "Pievienot") : s}
                  </button>
                ))}
              </span>
            </li>
          ))}
        </ul>
      </AdminMobileSheet>
    </div>
  );
}
