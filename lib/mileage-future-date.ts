/**
 * Odometra rādījums nevar būt nākotnē. Nākotnes datums pie km dīlera izdrukās ir servisa
 * termiņš (BMW CBS „Due Date”, Mercedes ASSYST „Fälligkeit”, VW „Service fällig”), ne nobraukums.
 */
export function isFutureLvDate(date: string, now: Date = new Date()): boolean {
  const m = date.trim().match(/^(?:(\d{1,2})\.)?(\d{1,2})\.(\d{4})$/);
  if (!m) return false;
  const day = m[1] ? Number(m[1]) : 1;
  const ms = Date.UTC(Number(m[3]), Number(m[2]) - 1, day);
  // +1 diena laika joslām (serveris UTC, Rīga UTC+2/+3).
  return Number.isFinite(ms) && ms > now.getTime() + 24 * 60 * 60 * 1000;
}
