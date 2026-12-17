/** Ierobežota periodiska pārlasīšana: skaitītājs dzīvo ārpus renderiem, tāpēc pārstartējot intervālu tas neatiestatās. */
export type PollCounter = { n: number };

export function startLimitedPoll(counter: PollCounter, tick: () => void, everyMs: number, max: number): () => void {
  const t = setInterval(() => {
    if (counter.n >= max) {
      clearInterval(t);
      return;
    }
    counter.n += 1;
    tick();
  }, everyMs);
  return () => clearInterval(t);
}
