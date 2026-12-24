"use client";

/**
 * Apakšlapas vienā maršrutā: pārskats rāda rindas, rinda atver savu apakšlapu ar «Atpakaļ».
 *
 * Svarīgākais - nekas netiek demontēts: apakšlapas saturs paliek DOM un tikai tiek paslēpts, tāpēc iesākts teksts,
 * autosaglabāšana un ielādes turpinās arī pēc «Atpakaļ». Datorā IosSub ir parasts elements bez papildu atribūtiem.
 */

import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type HTMLAttributes, type ReactNode } from "react";
import { ADMIN_OPEN_BLOCK_EVENT } from "@/lib/admin-mobile-ds";
import { iosBackStack } from "@/lib/admin-ios-back";

type SubpagesValue = {
  /** Telefona režīms ar apakšlapām. */
  enabled: boolean;
  active: string | null;
  /** Apakšlapa, uz kuru ved «Atpakaļ» (null - pārskats). */
  parent: string | null;
  open: (id: string) => void;
  back: () => void;
};

const Ctx = createContext<SubpagesValue>({ enabled: false, active: null, parent: null, open: () => {}, back: () => {} });
export const useIosSubpages = () => useContext(Ctx);

/** Apakšlapas saturam: `null` - ne apakšlapā (dators); citādi vai šī apakšlapa ir atvērta. */
const InsideCtx = createContext<{ active: boolean } | null>(null);
export const useInsideIosSub = () => useContext(InsideCtx);

export function IosSubpagesProvider({ enabled, children }: { enabled: boolean; children: ReactNode }) {
  const [stack, setStack] = useState<readonly string[]>([]);
  const live = useRef<readonly string[]>([]);
  const frames = useRef<{ scroll: number; release: () => void }[]>([]);
  const target = useRef<number | null>(null);

  const pop = useCallback(() => {
    const f = frames.current.pop();
    if (!f) return;
    // Lauks pabeidz ievadi (onBlur) pirms paslēpšanas; tastatūra aizveras.
    (document.activeElement as HTMLElement | null)?.blur?.();
    f.release();
    target.current = f.scroll;
    live.current = live.current.slice(0, -1);
    setStack(live.current);
  }, []);

  const open = useCallback(
    (id: string) => {
      if (live.current[live.current.length - 1] === id) return;
      frames.current.push({ scroll: window.scrollY, release: iosBackStack().open(pop) });
      target.current = 0;
      live.current = [...live.current, id];
      setStack(live.current);
    },
    [pop],
  );

  useLayoutEffect(() => {
    if (target.current == null) return;
    window.scrollTo(0, target.current);
    target.current = null;
  }, [stack]);

  useEffect(
    () => () => {
      for (const f of frames.current) f.release();
      frames.current = [];
    },
    [],
  );

  // Doks, «Vairāk» un dīlera panelis lūdz atvērt bloku (requestOpenAdminBlock) - telefonā tā ir bloka apakšlapa.
  useEffect(() => {
    if (!enabled) return;
    const onOpen = (e: Event) => {
      const id = (e as CustomEvent<{ blockId?: string }>).detail?.blockId;
      const sub = id ? document.querySelector(`[data-admin-block="${CSS.escape(id)}"]`)?.closest("[data-ios-sub]")?.getAttribute("data-ios-sub") : null;
      if (sub) open(sub);
    };
    document.addEventListener(ADMIN_OPEN_BLOCK_EVENT, onOpen);
    return () => document.removeEventListener(ADMIN_OPEN_BLOCK_EVENT, onOpen);
  }, [enabled, open]);

  const active = enabled ? (stack[stack.length - 1] ?? null) : null;
  const parent = enabled ? (stack[stack.length - 2] ?? null) : null;
  const value = useMemo(() => ({ enabled, active, parent, open, back: pop }), [enabled, active, parent, open, pop]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

/** Pārskata daļa: redzama, kad neviena apakšlapa nav atvērta. */
export const IOS_OVERVIEW = "";

/** `lazy` - saturu uzstāda, pirmo reizi atverot (smagi redaktori), un pēc tam vairs nenoņem. */
export function IosSub({ sub, as: Tag = "div", lazy = false, children, ...rest }: { sub: string; as?: "div" | "section" | "header"; lazy?: boolean } & HTMLAttributes<HTMLElement>) {
  const { enabled, active } = useIosSubpages();
  const on = sub === IOS_OVERVIEW ? active === null : active === sub;
  const inside = useMemo(() => (enabled && sub !== IOS_OVERVIEW ? { active: on } : null), [enabled, sub, on]);
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    if (on) setSeen(true);
  }, [on]);
  const attrs = enabled ? { "data-ios-sub": sub, "data-ios-on": on ? "" : undefined } : {};
  return (
    <Tag {...rest} {...attrs}>
      <InsideCtx.Provider value={inside}>{lazy && enabled && !on && !seen ? null : children}</InsideCtx.Provider>
    </Tag>
  );
}
