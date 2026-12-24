"use client";

/** IRISS pasūtījuma rinda: auto, klients un budžets, pa labi viens notikums un posms. Pārējais zem «···» vai pavelkot. */

import { GripVertical } from "lucide-react";
import { motion, Reorder, useDragControls } from "framer-motion";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { memo, useCallback, useEffect, useRef, useState, type PointerEvent } from "react";
import { Dot, Icon, cx, iosStyles as s } from "@/components/admin/ios/ui";
import l from "@/components/admin/iriss-order/list.module.css";
import type { IrissOfferListBadge } from "@/lib/iriss-offer-deadline-ui";
import { formatIrissListClientLine, formatIrissListRowSub, formatIrissListSpecBrief, irissListBudgetText, irissListRowSignal } from "@/lib/iriss-pasutijumi-list-view";
import { isIrissPasutijumsSearchOn, type IrissPasutijumsListRow } from "@/lib/iriss-pasutijumi-types";
import { irissListRowStage } from "@/lib/iriss-order-stage";
import { isIrissRecordDeleted } from "@/lib/iriss-pasutijumi-audit-fields";

const SWIPE_ACTION_WIDTH = 160;
const SWIPE_CLOSE_THRESHOLD = SWIPE_ACTION_WIDTH * 0.4;
const SWIPE_OPEN_THRESHOLD = SWIPE_ACTION_WIDTH * 0.5;
const SWIPE_VELOCITY_OPEN = -620;
const SWIPE_VELOCITY_CLOSE = 620;
const SWIPE_SPRING = { type: "spring" as const, stiffness: 1000, damping: 60, mass: 0.45 };
const LONG_PRESS_MS = 450;
const MOVE_CANCEL_LONG_PRESS_PX = 10;
const SWIPE_AXIS_MIN = 14;
const SWIPE_AXIS_BIAS = 8;

export type IrissPasutijumiListRowProps = {
  row: IrissPasutijumsListRow;
  /** Jaunākā piedāvājuma saite: Apstiprināts / Noraidīts / Beidzies / atlicis (T4). */
  offerBadge?: IrissOfferListBadge | null;
  newHits: number;
  onPin: (id: string) => void;
  onAskDelete: (id: string) => void;
  onRestore: (id: string) => void;
  onMenu: (id: string) => void;
  registerSwipeCloser: (id: string, closer: (() => void) | null) => void;
  closeOtherSwipes: (exceptId: string) => void;
  phone: boolean;
  dragReorderEnabled: boolean;
};

export const IrissPasutijumiListRow = memo(function IrissPasutijumiListRow({
  row,
  offerBadge = null,
  newHits,
  onPin,
  onAskDelete,
  onRestore,
  onMenu,
  registerSwipeCloser,
  closeOtherSwipes,
  phone,
  dragReorderEnabled,
}: IrissPasutijumiListRowProps) {
  const reorderDragControls = useDragControls();
  const swipeDragControls = useDragControls();
  const swipeAxisRef = useRef<"idle" | "vertical" | "horizontal">("idle");
  const pointerStartRef = useRef<{ x: number; y: number } | null>(null);
  const longPressTimerRef = useRef<number | null>(null);
  /** Pēc pavilkšanas vai pārvietošanas pirksta atlaišana nav pieskāriens rindai. */
  const draggedRef = useRef(false);
  const [isOpen, setIsOpen] = useState(false);
  /** Darbības zem rindas redzamas tikai vilkšanas laikā. */
  const [swipeBackVisible, setSwipeBackVisible] = useState(false);
  const deleted = isIrissRecordDeleted(row);
  const pinned = Boolean(row.pinnedAt);
  const client = formatIrissListClientLine(row);
  const budget = irissListBudgetText(row.totalBudget);
  const title = row.brandModel === "-" ? "Auto nav norādīts" : row.brandModel;
  const signal = irissListRowSignal({ stage: irissListRowStage(row), searchOn: isIrissPasutijumsSearchOn(row), newHits, offer: offerBadge, hasExpiredOffer: row.hasExpiredOffer });
  const router = useRouter();
  const href = `/admin/iriss/pasutijumi/${encodeURIComponent(row.id)}`;
  const prefetchedRef = useRef(false);
  const prefetchRow = useCallback(() => {
    if (prefetchedRef.current) return;
    prefetchedRef.current = true;
    void router.prefetch(href);
  }, [href, router]);

  const clearLongPressTimer = useCallback(() => {
    if (longPressTimerRef.current === null) return;
    clearTimeout(longPressTimerRef.current);
    longPressTimerRef.current = null;
  }, []);

  const onPointerDown = (e: PointerEvent<HTMLElement>) => {
    swipeAxisRef.current = "idle";
    draggedRef.current = false;
    pointerStartRef.current = { x: e.clientX, y: e.clientY };
    clearLongPressTimer();
    closeOtherSwipes(row.id);
    if (!dragReorderEnabled || !phone) return;
    longPressTimerRef.current = window.setTimeout(() => {
      longPressTimerRef.current = null;
      draggedRef.current = true;
      reorderDragControls.start(e);
    }, LONG_PRESS_MS);
  };

  const onPointerMove = (e: PointerEvent<HTMLElement>) => {
    const start = pointerStartRef.current;
    if (!start) return;
    const absX = Math.abs(e.clientX - start.x);
    const absY = Math.abs(e.clientY - start.y);
    if (absX > MOVE_CANCEL_LONG_PRESS_PX || absY > MOVE_CANCEL_LONG_PRESS_PX) clearLongPressTimer();
    if (!phone || swipeAxisRef.current !== "idle") return;
    if (absY > SWIPE_AXIS_MIN && absY > absX + SWIPE_AXIS_BIAS) swipeAxisRef.current = "vertical";
    else if (absX > SWIPE_AXIS_MIN && absX > absY + SWIPE_AXIS_BIAS) {
      swipeAxisRef.current = "horizontal";
      draggedRef.current = true;
      setSwipeBackVisible(true);
      swipeDragControls.start(e.nativeEvent);
    }
  };

  const onPointerEnd = () => {
    clearLongPressTimer();
    pointerStartRef.current = null;
    swipeAxisRef.current = "idle";
  };

  useEffect(() => {
    registerSwipeCloser(row.id, () => setIsOpen(false));
    return () => registerSwipeCloser(row.id, null);
  }, [registerSwipeCloser, row.id]);
  useEffect(() => clearLongPressTimer, [clearLongPressTimer]);

  const inner = (
    <>
      {dragReorderEnabled && !phone ? (
        <button
          type="button"
          aria-label={`Mainīt vietu: ${title}`}
          className={l.grip}
          onPointerDown={(e) => {
            e.stopPropagation();
            e.preventDefault();
            reorderDragControls.start(e);
          }}
        >
          <GripVertical size={16} aria-hidden />
        </button>
      ) : null}
      <Link
        href={href}
        prefetch={false}
        draggable={false}
        onPointerEnter={prefetchRow}
        onPointerDown={prefetchRow}
        onFocus={prefetchRow}
        onClick={(e) => {
          if (!draggedRef.current && !isOpen) return;
          e.preventDefault();
          draggedRef.current = false;
          setIsOpen(false);
        }}
        className={cx("admin-nav-link", s.orderMain)}
      >
        <Dot tone={signal.tone} />
        <span className={cx(s.main, l.cells)}>
          <span className={l.auto}>
            <span className={cx(s.strong, l.one)}>{title}</span>
            <span className={cx(s.sb, l.one, l.phoneSub)}>{formatIrissListRowSub(row)}</span>
          </span>
          <span className={l.wide}>
            <span className={l.one}>{client.name === "-" ? "" : client.name}</span>
            <span className={l.one}>{client.phone}</span>
          </span>
          <span className={l.wide}>
            <span className={l.one}>{budget === "-" ? "" : budget}</span>
            <span className={l.one}>{formatIrissListSpecBrief(row)}</span>
          </span>
        </span>
        <span className={l.end}>
          {signal.main ? <b>{signal.main}</b> : null}
          {signal.sub ? <span>{signal.sub}</span> : null}
        </span>
      </Link>
      <button type="button" className={s.orderMore} aria-label={`Darbības: ${title}`} aria-haspopup="dialog" onPointerDown={(e) => e.stopPropagation()} onClick={() => onMenu(row.id)}>
        <Icon name="more" />
      </button>
    </>
  );

  const pointer = { onPointerDown, onPointerMove, onPointerUp: onPointerEnd, onPointerCancel: onPointerEnd };
  const body = phone ? (
    <div className={l.clip}>
      <div className={l.acts} style={{ visibility: swipeBackVisible || isOpen ? "visible" : "hidden" }}>
        <button
          type="button"
          onClick={() => {
            setIsOpen(false);
            onPin(row.id);
          }}
        >
          {pinned ? "Noņemt" : "Piespraust"}
        </button>
        <button
          type="button"
          className={deleted ? undefined : l.danger}
          onClick={() => {
            setIsOpen(false);
            if (deleted) onRestore(row.id);
            else onAskDelete(row.id);
          }}
        >
          {deleted ? "Atjaunot" : "Dzēst"}
        </button>
      </div>
      <motion.div
        drag="x"
        dragControls={swipeDragControls}
        dragListener={false}
        dragConstraints={{ left: -SWIPE_ACTION_WIDTH, right: 0 }}
        dragElastic={0.12}
        dragMomentum={false}
        dragDirectionLock
        onDirectionLock={(axis) => {
          if (axis === "x") closeOtherSwipes(row.id);
        }}
        animate={{ x: isOpen ? -SWIPE_ACTION_WIDTH : 0 }}
        transition={SWIPE_SPRING}
        onAnimationComplete={() => {
          if (!isOpen) setSwipeBackVisible(false);
        }}
        {...pointer}
        onDragEnd={(_, info) => {
          const dragBase = isOpen ? -SWIPE_ACTION_WIDTH : 0;
          const finalX = Math.max(-SWIPE_ACTION_WIDTH, Math.min(0, dragBase + info.offset.x));
          const velocityX = info.velocity.x;
          const revealed = Math.abs(finalX);
          let open = false;
          if (velocityX <= SWIPE_VELOCITY_OPEN) open = true;
          else if (velocityX >= SWIPE_VELOCITY_CLOSE) open = false;
          else if (revealed >= SWIPE_OPEN_THRESHOLD) open = true;
          else if (revealed >= SWIPE_CLOSE_THRESHOLD) open = Math.abs(finalX + velocityX * 0.18) >= SWIPE_OPEN_THRESHOLD;
          setIsOpen(open);
          if (open) closeOtherSwipes(row.id);
        }}
        className={l.front}
        style={{ touchAction: "pan-y pinch-zoom" }}
      >
        {inner}
      </motion.div>
    </div>
  ) : (
    <div className={l.front} {...pointer}>
      {inner}
    </div>
  );

  const shared = {
    className: l.item,
    "data-order-row": row.id,
    onContextMenu: (e: { preventDefault: () => void }) => {
      e.preventDefault();
      // Telefonā garš pieskāriens pārvieto rindu; citādi atver darbības kā PRO sarakstā.
      if (!(phone && dragReorderEnabled)) onMenu(row.id);
    },
  };
  if (!dragReorderEnabled) return <li {...shared}>{body}</li>;
  return (
    <Reorder.Item value={row.id} dragListener={false} dragControls={reorderDragControls} {...shared}>
      {body}
    </Reorder.Item>
  );
});
