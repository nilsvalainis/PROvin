import type { SyntheticEvent } from "react";

/**
 * React `<img onError>`: mark failed once, clear handler (no retry loop, never swap src).
 */
export function onceImgOnError(setFailed: (failed: boolean) => void): (e: SyntheticEvent<HTMLImageElement>) => void {
  let done = false;
  return (e) => {
    if (done) return;
    done = true;
    e.currentTarget.onerror = null;
    setFailed(true);
  };
}