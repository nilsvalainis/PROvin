/**
 * Vienkārša vēstule klientam (admina rakstīts teksts): rindkopas, `**treknraksts**` un `[teksts](https://…provin.lv/…)`.
 * Saites tikai uz provin.lv. Gmail konektors saites pārraksta par google.com/url, tāpēc šādas vēstules sūta sistēma (28.12.2026).
 */
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const LINK_RE = /\[([^\]\n]+)\]\((https:\/\/(?:www\.)?provin\.lv(?:\/[^\s)]*)?)\)/g;

export function simpleLetterHtml(source: string): string {
  const paras = source.replace(/\r\n?/g, "\n").trim().split(/\n{2,}/);
  const body = paras
    .map((p) =>
      esc(p)
        .replace(LINK_RE, '<a href="$2" style="color:#0061d2">$1</a>')
        .replace(/\*\*([^*\n]+)\*\*/g, "<b>$1</b>")
        .replace(/\n/g, "<br>"),
    )
    .map((p) => `<p style="margin:0 0 14px">${p}</p>`)
    .join("");
  return `<div style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.5;color:#1d1d1f;max-width:600px">${body}</div>`;
}

export function simpleLetterText(source: string): string {
  return source.replace(/\r\n?/g, "\n").trim().replace(LINK_RE, (_, t: string, u: string) => (u.endsWith(t) ? t : `${t}: ${u}`)).replace(/\*\*([^*\n]+)\*\*/g, "$1");
}
