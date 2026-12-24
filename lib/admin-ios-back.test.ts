import { describe, expect, it, vi } from "vitest";
import { keyboardViewportBox } from "@/lib/use-visual-viewport-height";
import { createIosBackStack } from "@/lib/admin-ios-back";

/** Pārlūka vēstures modelis: go() ir asinhrons, kā īstajā pārlūkā. */
function browser() {
  let entries: unknown[] = [{ next: 1 }];
  let i = 0;
  let pop: ((s: unknown) => void) | null = null;
  const queue: (() => void)[] = [];
  const flush = () => {
    while (queue.length) queue.shift()!();
  };
  const go = (d: number) =>
    queue.push(() => {
      i = Math.max(0, i + d);
      pop?.(entries[i]);
    });
  const stack = createIosBackStack({
    getState: () => entries[i],
    pushState: (s) => {
      entries = [...entries.slice(0, i + 1), s];
      i += 1;
    },
    replaceState: (s) => {
      entries[i] = s;
    },
    go,
    onPop: (cb) => {
      pop = cb;
      return () => {
        pop = null;
      };
    },
    later: (cb) => void queue.push(cb),
    setManualScroll: () => {},
  });
  return {
    stack,
    flush,
    back: () => {
      go(-1);
      flush();
    },
    index: () => i,
    navigate: () => {
      entries = [...entries.slice(0, i + 1), { next: 2 }];
      i += 1;
    },
  };
}

describe("iOS atpakaļ", () => {
  it("«atpakaļ» aizver tikai augšējo lapu", () => {
    const b = browser();
    const a = vi.fn();
    const c = vi.fn();
    b.stack.open(a);
    b.flush();
    b.stack.open(c);
    b.flush();
    expect(b.index()).toBe(2);
    b.back();
    expect(c).toHaveBeenCalledTimes(1);
    expect(a).not.toHaveBeenCalled();
    b.back();
    expect(a).toHaveBeenCalledTimes(1);
    expect(b.index()).toBe(0);
  });

  it("aizverot ar pogu, vēsturē nepaliek lieks ieraksts un onBack neizsaucas", () => {
    const b = browser();
    const a = vi.fn();
    const release = b.stack.open(a);
    b.flush();
    release();
    b.flush();
    expect(b.index()).toBe(0);
    expect(a).not.toHaveBeenCalled();
  });

  it("aizver vienu un uzreiz atver citu: jaunā paliek atvērta", () => {
    const b = browser();
    const next = vi.fn();
    const release = b.stack.open(() => {});
    b.flush();
    release();
    b.stack.open(next);
    b.flush();
    expect(next).not.toHaveBeenCalled();
    expect(b.stack.size()).toBe(1);
    expect(b.index()).toBe(1);
  });

  it("ja pa to laiku atvērta cita adrese, atbrīvošana to neatceļ", () => {
    const b = browser();
    const release = b.stack.open(() => {});
    b.flush();
    b.navigate();
    release();
    b.flush();
    expect(b.index()).toBe(2);
  });
});

describe("iPhone tastatūras redzamā daļa", () => {
  const box = (o: Partial<Parameters<typeof keyboardViewportBox>[0]>) => keyboardViewportBox({ innerHeight: 844, height: 844, offsetTop: 0, scale: 1, ...o });
  it("tastatūra atvērta - lapa no apakšas ieņem tikai redzamo daļu", () => {
    expect(box({ height: 508, offsetTop: 120 })).toEqual({ top: 120, height: 508 });
  });
  it("bez tastatūras, ar pārlūka joslu vai tuvinātu lapu - nekas nemainās", () => {
    expect(box({})).toBeNull();
    expect(box({ height: 760 })).toBeNull();
    expect(box({ height: 400, scale: 2 })).toBeNull();
  });
});
