/**
 * Telefona «atpakaļ» (žests, pārlūka poga) iOS slānim: katra atvērta lapa no apakšas vai apakšlapa ir viens
 * vēstures ieraksts, tāpēc «atpakaļ» aizver tieši augšējo, nevis pamet pasūtījumu.
 *
 * Vēsturi saskaņo nākamajā solī (setTimeout 0): ja viena lapa aizveras un tajā pašā brīdī atveras cita, vēsture
 * nemainās vispār (history.back() ir asinhrons un citādi aizvērtu tikko atvērto).
 */
export type IosBackEnv = {
  getState(): unknown;
  pushState(state: unknown): void;
  replaceState(state: unknown): void;
  go(delta: number): void;
  onPop(cb: (state: unknown) => void): () => void;
  later(cb: () => void): void;
  setManualScroll(manual: boolean): void;
};

const KEY = "iosDepth";

function depthOf(state: unknown): number | null {
  const v = state && typeof state === "object" ? (state as Record<string, unknown>)[KEY] : undefined;
  return typeof v === "number" ? v : null;
}

const withDepth = (state: unknown, d: number) => ({ ...(state && typeof state === "object" ? state : {}), [KEY]: d });

export function createIosBackStack(env: IosBackEnv) {
  type Entry = { onBack: () => void };
  let stack: Entry[] = [];
  /** Cik mūsu ierakstu ir pārlūka vēsturē zem pašreizējā. */
  let depth = 0;
  let going = false;
  let scheduled = false;
  let unlisten: (() => void) | null = null;

  const sync = () => {
    scheduled = false;
    if (going) return;
    if (depth > 0 && depthOf(env.getState()) !== depth) depth = 0; // lapa nomainīta - tie ieraksti vairs nav mūsu
    if (stack.length > depth) {
      if (depth === 0) env.replaceState(withDepth(env.getState(), 0));
      env.setManualScroll(true);
      while (depth < stack.length) {
        depth += 1;
        env.pushState(withDepth(env.getState(), depth));
      }
      env.setManualScroll(true);
    } else if (stack.length < depth) {
      going = true;
      env.go(stack.length - depth);
    } else if (stack.length === 0) {
      env.setManualScroll(false);
      unlisten?.();
      unlisten = null;
    }
  };
  const schedule = () => {
    if (scheduled) return;
    scheduled = true;
    env.later(sync);
  };
  const onPop = (state: unknown) => {
    const next = depthOf(state) ?? 0;
    depth = next;
    if (going) {
      going = false;
      schedule();
      return;
    }
    const closed: Entry[] = [];
    while (stack.length > next) closed.push(stack.pop()!);
    for (const e of closed) e.onBack();
    schedule();
  };

  return {
    /** Atver ierakstu; atgriež atbrīvošanu (izsauc, kad lapa aizvērta jebkurā citā veidā). */
    open(onBack: () => void): () => void {
      if (!unlisten) unlisten = env.onPop(onPop);
      const entry = { onBack };
      stack.push(entry);
      schedule();
      return () => {
        if (!stack.includes(entry)) return;
        stack = stack.filter((e) => e !== entry);
        schedule();
      };
    },
    size: () => stack.length,
  };
}

let shared: ReturnType<typeof createIosBackStack> | null = null;

export function iosBackStack() {
  if (!shared) {
    shared = createIosBackStack({
      getState: () => window.history.state,
      pushState: (s) => window.history.pushState(s, ""),
      replaceState: (s) => window.history.replaceState(s, ""),
      go: (d) => window.history.go(d),
      onPop: (cb) => {
        const h = (e: PopStateEvent) => cb(e.state);
        window.addEventListener("popstate", h);
        return () => window.removeEventListener("popstate", h);
      },
      later: (cb) => void window.setTimeout(cb, 0),
      setManualScroll: (m) => {
        window.history.scrollRestoration = m ? "manual" : "auto";
      },
    });
  }
  return shared;
}
