/**
 * Tīras palīgfunkcijas bez Playwright, lai tās var testēt ar node:test.
 */

/** systemd EnvironmentFile komentāru aiz `=` ieliek vērtībā. Atstāj tikai pirmo vārdu. */
export function envToken(raw, fallback) {
  const token = String(raw ?? "")
    .split("#")[0]
    .trim()
    .split(/\s+/)[0];
  return token || fallback;
}

/**
 * Pozitīvs vesels skaitlis no env. Komentārs, teksts vai 0 dod noklusējumu, nevis NaN
 * (`n >= NaN` vienmēr ir false, un dienas limits pazustu).
 */
export function envPositiveInt(raw, fallback, max = Number.MAX_SAFE_INTEGER) {
  const n = Number(envToken(raw, ""));
  if (!Number.isFinite(n) || n < 1) return fallback;
  return Math.min(Math.floor(n), max);
}

/**
 * Publiskie dati, ja auto-login neizdodas. Autobid vienmēr, Openlane ja
 * OPENLANE_ALLOW_PUBLIC_FALLBACK. `error` (ne tikai login_required) arī lasa publiski.
 */
export function shouldReadPublic(platform, sessionStatus, openlanePublicFallback) {
  const allow =
    platform === "autobid" ||
    platform === "ecarstrade" ||
    (platform === "openlane" && Boolean(openlanePublicFallback));
  return allow && (sessionStatus === "login_required" || sessionStatus === "error");
}


/**
 * Atkāpe (backoff) pēc platformas kļūdām: pēc `threshold` secīgām neveiksmēm bez neviena auto
 * platformu uz laiku nelasa (Chrome netiek atvērts). Pauze dubultojas līdz `maxMs`;
 * pēc pauzes viens mēģinājums - ja atkal kļūda, pauze garāka. Viena veiksme visu nodzēš.
 */
export class FetchBackoff {
  constructor({ threshold = 3, baseMs = 15 * 60_000, maxMs = 4 * 60 * 60_000, now = () => Date.now() } = {}) {
    this.threshold = Math.max(1, threshold);
    this.baseMs = Math.max(1, baseMs);
    this.maxMs = Math.max(this.baseMs, maxMs);
    this.now = now;
    this.byPlatform = new Map();
  }

  entry(platform) {
    let e = this.byPlatform.get(platform);
    if (!e) {
      e = { failures: 0, trips: 0, until: 0, status: "", note: "" };
      this.byPlatform.set(platform, e);
    }
    return e;
  }

  /** Ja platforma ir pauzē - {status, note, until}; citādi null. */
  blocked(platform) {
    const e = this.byPlatform.get(platform);
    if (!e || !e.until || this.now() >= e.until) return null;
    return { status: e.status || "error", note: e.note, until: new Date(e.until).toISOString() };
  }

  /** Reģistrē nolasīšanas rezultātu. Atgriež pauzes beigu ISO, ja tikko ieslēgta pauze. */
  record(platform, { status, itemCount = 0, note = "" }) {
    const e = this.entry(platform);
    if (status === "ok" || itemCount > 0) {
      this.byPlatform.delete(platform);
      return "";
    }
    if (!["error", "blocked", "login_required"].includes(status)) return "";
    e.failures += 1;
    e.status = status;
    e.note = String(note || "").slice(0, 200);
    const halfOpenRetry = e.trips > 0 && e.until && this.now() >= e.until;
    if (e.failures < this.threshold && !halfOpenRetry) return "";
    const ms = Math.min(this.maxMs, this.baseMs * 2 ** e.trips);
    e.trips += 1;
    e.until = this.now() + ms;
    return new Date(e.until).toISOString();
  }
}
