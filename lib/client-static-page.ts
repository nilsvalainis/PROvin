/** Statiska klienta lapa (saite nederīga / apmaksāta) API maršrutiem, kas nerenderē React. Dizains kā `components/client-pages`. */
import { NextResponse } from "next/server";
import { clientLinkCopy, normalizeClientLinkLang } from "@/lib/client-link-i18n";
import { CLIENT_CONTACT_EMAIL, CLIENT_CONTACT_PHONE, CLIENT_CONTACT_PHONE_HREF } from "@/lib/client-page-copy";

function esc(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

export function buildClientStaticHtml(opts: { lang?: string | null; title: string; body?: string }): string {
  const lang = normalizeClientLinkLang(opts.lang);
  const c = clientLinkCopy(lang);
  const title = esc(opts.title.replace(/\.$/, ""));
  return `<!doctype html>
<html lang="${lang}">
<head>
<meta charset="utf-8"/>
<meta name="viewport" content="width=device-width, initial-scale=1"/>
<meta name="robots" content="noindex, nofollow"/>
<meta name="theme-color" content="#030304"/>
<title>${title} - PROVIN</title>
<style>
@font-face{font-family:Inter;src:url(/fonts/report-inter/inter-latin-ext.woff2);font-weight:100 900;unicode-range:U+0100-02BA,U+1E00-1E9F,U+20A0-20C0}
@font-face{font-family:Inter;src:url(/fonts/report-inter/inter-cyrillic.woff2);font-weight:100 900;unicode-range:U+0301,U+0400-045F,U+0490-0491,U+04B0-04B1,U+2116}
@font-face{font-family:Inter;src:url(/fonts/report-inter/inter-latin.woff2);font-weight:100 900;unicode-range:U+0000-00FF,U+2000-206F}
*{box-sizing:border-box}
body{margin:0;min-height:100vh;background:#000 url(/textures/home-canvas-mobile.png) 50% 0/100% 100vh no-repeat;color:#f4f4f5;font-family:Inter,system-ui,sans-serif}
a{color:inherit;text-decoration:none}
header,main{width:100%;max-width:560px;margin:0 auto;padding:18px 16px}
header{max-width:1120px;display:flex;justify-content:space-between;align-items:center}
.l{font-weight:800;font-size:23px;letter-spacing:-.035em}.l i{font-style:normal;color:#06f}
.t{display:inline-flex;align-items:center;min-height:44px;padding:0 14px;border:1px solid rgba(255,255,255,.2);border-radius:99px;font-size:13px;font-weight:600}
h1{margin:0;font-weight:800;font-size:clamp(32px,8vw,46px);line-height:1.05;letter-spacing:-.04em}
p{margin:14px 0 0;color:#a1a1aa;line-height:1.5}
.c{margin-top:26px;padding:20px;border-radius:24px;border:1px solid rgba(255,255,255,.12);background:linear-gradient(160deg,rgba(255,255,255,.07),rgba(255,255,255,.02)),rgba(10,12,16,.92)}
.b{display:flex;align-items:center;justify-content:center;min-height:54px;border-radius:99px;font-size:16px;font-weight:600;border:1px solid rgba(255,255,255,.22)}
.b+.b{margin-top:10px}.p{font-weight:700;background:linear-gradient(180deg,#1a6fd4,#1459ad);border-color:rgba(255,255,255,.12)}
</style>
</head>
<body>
<header><a class="l" href="/${lang}">PRO<i>VIN</i></a><a class="t" href="${CLIENT_CONTACT_PHONE_HREF}">${CLIENT_CONTACT_PHONE}</a></header>
<main>
<h1>${title}</h1>
${opts.body ? `<p>${esc(opts.body)}</p>` : ""}
<div class="c"><a class="b p" href="mailto:${CLIENT_CONTACT_EMAIL}">${esc(c.writeUs)}</a><a class="b" href="${CLIENT_CONTACT_PHONE_HREF}">${esc(c.callUs)} ${CLIENT_CONTACT_PHONE}</a></div>
</main>
</body>
</html>`;
}

export function clientStaticPageResponse(
  status: number,
  opts: { lang?: string | null; title: string; body?: string },
  headers: Record<string, string> = {},
): NextResponse {
  return new NextResponse(buildClientStaticHtml(opts), {
    status,
    headers: {
      "Cache-Control": "private, no-store",
      "X-Robots-Tag": "noindex, nofollow",
      ...headers,
      "Content-Type": "text/html; charset=utf-8",
    },
  });
}
