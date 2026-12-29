/**
 * PROVIN klientu e-pastu kopīgais rāmis - Nila apstiprinātais makets, variants A «Gaišā kartīte» (22.11.2026).
 *
 * - tabulu izkārtojums, inline stili, bulletproof pogas (td ar bgcolor + a);
 * - @media telefonam (≤480 px), tumšais režīms: meta color-scheme + prefers-color-scheme + [data-ogsc];
 * - ikonas tikai PNG 2x no https://www.provin.lv/email/*.png (Gmail neattēlo SVG; data: URI nelieto);
 * - bez JS. Teksts vienmēr escapots šeit vai izsaucējā.
 */
import type { ClientReportLang } from "@/lib/client-report-i18n";
import {
  CLIENT_EMAIL_CONTACT_EMAIL,
  CLIENT_EMAIL_CONTACT_PHONE_DISPLAY,
  CLIENT_EMAIL_CONTACT_PHONE_TEL,
  CLIENT_EMAIL_CONTACT_SITE_LABEL,
  clientEmailSiteUrl,
  CLIENT_EMAIL_CONTACT_VARIANT,
  CLIENT_EMAIL_CONTRACT_LINK_LABELS,
  CLIENT_EMAIL_CONTRACT_NOTE,
  clientEmailContractLinks,
  type ClientEmailContactVariant,
} from "@/lib/email/client-email-contact";

export const EMAIL_ICON_BASE_URL = "https://www.provin.lv/email";

export type EmailIconName =
  | "check"
  | "refund"
  | "doc"
  | "shield"
  | "gavel"
  | "search"
  | "star"
  // Tumšās (melnās) ikonas pelēkā aplī - «Dati gatavi» makets A5a (16.12.2026).
  | "check-k"
  | "shield-k"
  | "gavel-k"
  | "search-k"
  | "doc-k"
  | "alert-k"
  | "photo-k";

/** Gaišā režīma krāsas (inline). Tumšās - tikai caur <style> klasēm. */
export const EMAIL_COLORS = {
  bg: "#f2f3f5",
  card: "#ffffff",
  ink: "#16181d",
  mut: "#646b76",
  line: "#e4e7eb",
  tint: "#eef4ff",
  tintLine: "#dbe6fb",
  tile: "#f6f7f9",
  blue: "#0061D2",
  logoBlue: "#0066ff",
  ghostLine: "#cfd4db",
} as const;

export const EMAIL_FONT = "Inter,-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif";
const MONO = "Menlo,Consolas,monospace";

const C = EMAIL_COLORS;
const F = EMAIL_FONT;

const DARK_RULES: Record<string, string> = {
  ".c-bg": "background-color:#0d0e11 !important",
  ".c-card": "background-color:#17191e !important",
  ".c-ink": "color:#eef0f3 !important",
  ".c-mut": "color:#9aa1ac !important",
  ".c-line": "border-color:#2a2d34 !important",
  ".c-hr": "background-color:#2a2d34 !important",
  ".c-tint": "background-color:#13223d !important;border-color:#1f3560 !important",
  ".c-tile": "background-color:#1f2228 !important",
  ".c-lnk": "color:#6ea2ff !important",
  ".c-gh": "border-color:#3a3e46 !important",
  ".c-ght": "color:#eef0f3 !important",
  /* Vecais brīvais saturs (piem. sludinājuma komentārs): teksts gaišs uz tumšās kartītes. */
  ".c-gen p,.c-gen li,.c-gen strong,.c-gen span": "color:#eef0f3 !important",
};

function darkCss(prefix: string): string {
  return Object.entries(DARK_RULES)
    .map(([sel, rule]) => `${sel.split(",").map((x) => `${prefix}${x}`).join(",")}{${rule}}`)
    .join("");
}

const MOBILE_CSS =
  "@media (max-width:480px){" +
  ".m-pad{padding-left:20px !important;padding-right:20px !important}" +
  ".m-pad2{padding:18px 16px !important}" +
  ".m-outer{padding:12px 8px 28px !important}" +
  ".m-stack{display:block !important;width:100% !important;padding:0 0 8px 0 !important;text-align:left !important}" +
  ".m-full{width:100% !important}" +
  ".m-tile{padding:12px 10px 10px !important}" +
  ".m-num{font-size:18px !important;line-height:24px !important}" +
  ".m-btn{display:block !important}" +
  "}";

export function escHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/** Escapots teksts ar rindu pārtraukumiem (operatora teksts). */
export function escMultiline(s: string): string {
  return escHtml(s.replace(/\r\n/g, "\n")).replace(/\n/g, "<br/>");
}

export function emailIconUrl(name: EmailIconName): string {
  return `${EMAIL_ICON_BASE_URL}/${name}.png`;
}

export function emailIconImg(name: EmailIconName, size = 20, alt = ""): string {
  return `<img src="${emailIconUrl(name)}" width="${size}" height="${size}" alt="${escHtml(alt)}" style="display:block;border:0;outline:none;width:${size}px;height:${size}px;">`;
}

/** Datums DD.MM.YYYY Rīgas laikā. */
export function formatEmailDate(d: Date = new Date(), lang: ClientReportLang = "lv"): string {
  // EN klientam mēnesis vārdiem (nav jāmin, vai 03.12 ir 3. decembris vai 12. marts).
  if (lang === "en") {
    return new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Riga", day: "numeric", month: "short", year: "numeric" }).format(d);
  }
  const parts = new Intl.DateTimeFormat("lv-LV", {
    timeZone: "Europe/Riga",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).formatToParts(d);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  return `${get("day")}.${get("month")}.${get("year")}`;
}

/** ISO → DD.MM.YYYY (Rīga); nederīgs → "". */
export function formatEmailDateIso(iso: string | null | undefined): string {
  const t = Date.parse(String(iso ?? ""));
  return Number.isFinite(t) ? formatEmailDate(new Date(t)) : "";
}

const TABLE = 'role="presentation" cellpadding="0" cellspacing="0" border="0"';

export function emailRow(inner: string, pad = "18px 36px 0"): string {
  return `<tr><td class="m-pad" style="padding:${pad};font-family:${F};">${inner}</td></tr>`;
}

export function emailParagraph(innerHtml: string, extraStyle = ""): string {
  return `<p class="c-ink" style="margin:0 0 14px;font-family:${F};font-size:15px;line-height:24px;color:${C.ink};${extraStyle}">${innerHtml}</p>`;
}

export function emailSmall(innerHtml: string, extraStyle = ""): string {
  return `<p class="c-mut" style="margin:0;font-family:${F};font-size:13px;line-height:20px;color:${C.mut};${extraStyle}">${innerHtml}</p>`;
}

export function emailLink(href: string, label: string, extraStyle = ""): string {
  return `<a href="${escHtml(href)}" target="_blank" class="c-lnk" style="color:${C.blue};text-decoration:none;font-weight:600;${extraStyle}">${label}</a>`;
}

/** Bulletproof poga. `label` - jau escapots HTML. */
export function emailButton(href: string, labelHtml: string, kind: "primary" | "ghost" = "primary"): string {
  const h = escHtml(href);
  if (kind === "ghost") {
    return `<table ${TABLE} class="m-full"><tr><td align="center" class="c-gh" style="border:1px solid ${C.ghostLine};border-radius:999px;"><a href="${h}" target="_blank" class="c-ght m-btn" style="display:inline-block;padding:13px 26px;font-family:${F};font-size:15px;font-weight:600;line-height:20px;color:${C.ink};text-decoration:none;border-radius:999px;">${labelHtml}</a></td></tr></table>`;
  }
  return `<table ${TABLE} class="m-full"><tr><td align="center" bgcolor="${C.blue}" style="border-radius:999px;background-color:${C.blue};"><a href="${h}" target="_blank" class="m-btn" style="display:inline-block;padding:14px 28px;font-family:${F};font-size:15px;font-weight:600;line-height:20px;color:#ffffff;text-decoration:none;border-radius:999px;">${labelHtml}</a></td></tr></table>`;
}

export function emailSpacer(h: number): string {
  return `<div style="height:${h}px;line-height:${h}px;font-size:1px;">&nbsp;</div>`;
}

function emailHr(): string {
  return `<table ${TABLE} width="100%"><tr><td class="c-hr" height="1" style="height:1px;line-height:1px;font-size:1px;background-color:${C.line};">&nbsp;</td></tr></table>`;
}

/** Ietvars ar apmali (piedāvājums, konsultācija). `inner` - gatavs HTML. */
export function emailBorderedBox(inner: string): string {
  return `<table ${TABLE} width="100%" class="c-line" style="border:1px solid ${C.line};border-radius:14px;"><tr><td class="m-pad2" style="padding:20px 22px;font-family:${F};">${inner}</td></tr></table>`;
}

/** Logo kā teksts: «PRO» + zils «VIN» (+ «.LV» privātiem klientiem; B2B tikai PROVIN). */
export function emailHeaderRow(b2b: boolean): string {
  const suffix = b2b ? "" : `<span class="c-ink" style="color:${C.ink};">.LV</span>`;
  return `<tr><td class="m-pad" style="padding:26px 36px 0;"><table ${TABLE} width="100%"><tr><td style="font-family:${F};font-size:22px;font-weight:800;letter-spacing:-0.4px;line-height:26px;"><span class="c-ink" style="color:${C.ink};">PRO</span><span style="color:${C.logoBlue};">VIN</span>${suffix}</td></tr></table></td></tr>`;
}

export type EmailStatusCard = {
  icon: EmailIconName;
  /** "success" - zilgana karte; "neutral" - pelēka (atmaksa / atcelts, ne sarkana). */
  tone?: "success" | "neutral";
  eyebrow: string;
  title: string;
  car?: string | null;
  vin?: string | null;
  date?: string | null;
};

export function emailStatusCardRow(o: EmailStatusCard): string {
  const neutral = o.tone === "neutral";
  const bg = neutral ? C.tile : C.tint;
  const border = neutral ? C.line : C.tintLine;
  const cls = neutral ? "c-tile c-line" : "c-tint";
  const car = (o.car ?? "").trim();
  const vin = (o.vin ?? "").trim();
  const date = (o.date ?? "").trim();
  const metaParts = [
    vin ? `VIN <span style="font-family:${MONO};letter-spacing:0.3px;">${escHtml(vin)}</span>` : "",
    date ? escHtml(date) : "",
  ].filter(Boolean);
  const icon = `<table ${TABLE}><tr><td class="c-card" width="40" height="40" align="center" valign="middle" bgcolor="#ffffff" style="width:40px;height:40px;border-radius:999px;background-color:#ffffff;">${emailIconImg(o.icon, 20)}</td></tr></table>`;
  return `<tr><td class="m-pad" style="padding:22px 36px 0;"><table ${TABLE} width="100%" class="${cls}" bgcolor="${bg}" style="background-color:${bg};border:1px solid ${border};border-radius:14px;"><tr>
<td width="40" valign="top" style="padding:18px 0 18px 18px;">${icon}</td>
<td valign="top" style="padding:16px 18px 16px 14px;font-family:${F};">
<p class="c-mut" style="margin:0 0 2px;font-size:12px;line-height:16px;font-weight:600;letter-spacing:0.6px;text-transform:uppercase;color:${C.mut};">${escHtml(o.eyebrow)}</p>
<p class="c-ink" style="margin:0;font-size:20px;line-height:26px;font-weight:700;letter-spacing:-0.3px;color:${C.ink};">${escHtml(o.title)}</p>${
    car
      ? `\n<p class="c-ink" style="margin:6px 0 0;font-size:15px;line-height:22px;font-weight:600;color:${C.ink};">${escHtml(car)}</p>`
      : ""
  }${
    metaParts.length
      ? `\n<p class="c-mut" style="margin:${car ? "2px" : "6px"} 0 0;font-size:13px;line-height:20px;color:${C.mut};">${metaParts.join(" · ")}</p>`
      : ""
  }
</td></tr></table></td></tr>`;
}

export type EmailFact = { value: string; label: string };

/** 2-3 faktu flīzes (tikai fakti, bez ieteikumiem). Tukšs saraksts - nekas. */
export function emailFactsRow(facts: readonly EmailFact[]): string {
  const list = facts.filter((f) => f.value.trim() && f.label.trim()).slice(0, 3);
  if (list.length === 0) return "";
  const w = Math.floor(100 / list.length);
  const cells = list
    .map(
      (f, i) =>
        `<td width="${w}%" valign="top" style="padding:${i ? "0 0 0 8px" : "0"};"><table ${TABLE} width="100%"><tr><td class="c-tile m-tile" bgcolor="${C.tile}" style="background-color:${C.tile};border-radius:10px;padding:14px 14px 12px;font-family:${F};"><p class="c-ink m-num" style="margin:0;font-size:22px;line-height:28px;font-weight:700;letter-spacing:-0.3px;color:${C.ink};">${escHtml(f.value)}</p><p class="c-mut" style="margin:2px 0 0;font-size:12px;line-height:16px;color:${C.mut};">${escHtml(f.label)}</p></td></tr></table></td>`,
    )
    .join("");
  return `<tr><td class="m-pad" style="padding:16px 36px 0;"><table ${TABLE} width="100%"><tr>${cells}</tr></table></td></tr>`;
}

export type EmailAttachmentCard = { name: string; meta?: string | null };

export function emailAttachmentsRow(files: readonly EmailAttachmentCard[]): string {
  const list = files.filter((f) => f.name.trim());
  if (list.length === 0) return "";
  const cards = list
    .map(
      (f) =>
        `<table ${TABLE} width="100%" class="c-line" style="border:1px solid ${C.line};border-radius:10px;margin:0 0 8px;"><tr><td width="24" valign="middle" style="padding:12px 0 12px 14px;">${emailIconImg("doc", 20)}</td><td valign="middle" style="padding:12px 14px 12px 10px;font-family:${F};"><p class="c-ink" style="margin:0;font-size:14px;line-height:20px;font-weight:600;color:${C.ink};word-break:break-all;">${escHtml(f.name)}</p>${
          f.meta?.trim()
            ? `<p class="c-mut" style="margin:0;font-size:12px;line-height:16px;color:${C.mut};">${escHtml(f.meta.trim())}</p>`
            : ""
        }</td></tr></table>`,
    )
    .join("");
  return `<tr><td class="m-pad" style="padding:16px 36px 0;">${cards}</td></tr>`;
}

/** Faila izmērs «1,4 MB» / «320 KB». */
export function formatEmailFileSize(bytes: number | null | undefined, lang: ClientReportLang = "lv"): string {
  if (bytes == null || !Number.isFinite(bytes) || bytes <= 0) return "";
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1).replace(".", lang === "en" ? "." : ",")} MB`;
}

export type EmailOfferRowItem = {
  icon: EmailIconName;
  title: string;
  sub: string;
  /** Etiķete labajā pusē (pelēka, ar mazu pilnkrāsas punktu); tukša - nerāda. */
  tag?: string;
  dot?: "yellow" | "blue" | "red" | "grey";
};

export type EmailOfferBlock = {
  eyebrow: string;
  title: string;
  lead: string;
  rows: readonly EmailOfferRowItem[];
  ctaHref: string;
  ctaLabel: string;
  note?: string | null;
  /** Izsoļu arhīvs: «Jau samaksāts (…)» rinda virs pogas (melns / pelēks teksts, bez kopsummas). */
  paid?: { label: string; value: string } | null;
};

/** Pilnkrāsas punkts etiķetē (span 10x10, fona krāsa + apaļš). Teksts nekad nav krāsains. */
export const EMAIL_DOT_COLORS = { yellow: "#f59e0b", blue: "#2563eb", red: "#dc2626", grey: "#9aa1ac" } as const;
export function emailDot(color: keyof typeof EMAIL_DOT_COLORS): string {
  const c = EMAIL_DOT_COLORS[color];
  return `<span style="display:inline-block;width:10px;height:10px;border-radius:50%;background-color:${c};font-size:0;line-height:0;vertical-align:middle;">&nbsp;</span>`;
}

/** Pelēks aplis (40 px) ar tumšu ikonu. */
function emailIconCircle(icon: EmailIconName): string {
  return `<table ${TABLE}><tr><td width="40" height="40" align="center" valign="middle" bgcolor="${C.bg}" style="width:40px;height:40px;border-radius:999px;background-color:${C.bg};">${emailIconImg(icon, 20)}</td></tr></table>`;
}

export type EmailStatusPlain = {
  icon: EmailIconName;
  eyebrow: string;
  title: string;
  car?: string | null;
  vin?: string | null;
};

/** Statusa bloks makets A5a: balts, plāna pelēka mala, pelēks aplis ar ķeksi, melns teksts. */
export function emailStatusPlainRow(o: EmailStatusPlain): string {
  const car = (o.car ?? "").trim();
  const vin = (o.vin ?? "").trim();
  const sub = [car ? escHtml(car) : "", vin ? `VIN <span style="font-family:${MONO};letter-spacing:0.3px;">${escHtml(vin)}</span>` : ""]
    .filter(Boolean)
    .join(" · ");
  return `<tr><td class="m-pad" style="padding:22px 36px 0;"><table ${TABLE} width="100%" class="c-line" style="border:1px solid ${C.line};border-radius:14px;"><tr>
<td width="40" valign="top" style="padding:18px 0 18px 18px;">${emailIconCircle(o.icon)}</td>
<td valign="top" style="padding:16px 18px 16px 14px;font-family:${F};">
<p class="c-mut" style="margin:0 0 2px;font-size:12px;line-height:16px;font-weight:600;letter-spacing:0.6px;text-transform:uppercase;color:${C.mut};">${escHtml(o.eyebrow)}</p>
<p class="c-ink" style="margin:0;font-size:18px;line-height:24px;font-weight:700;letter-spacing:-0.3px;color:${C.ink};">${escHtml(o.title)}</p>${
    sub ? `\n<p class="c-mut" style="margin:4px 0 0;font-size:13px;line-height:20px;color:${C.mut};">${sub}</p>` : ""
  }
</td></tr></table></td></tr>`;
}

/**
 * Piedāvājuma kartīte makets A5a: eyebrow + virsraksts + ievads, rindas (pelēka ikona aplī, treknrakstā melns
 * nosaukums, pelēks apraksts, labajā pusē pelēka etiķete ar mazu krāsainu punktu), zila poga, sīks teksts.
 * Nekādas kopsummas. Visi burti melni / pelēki; krāsa tikai punktā un zilajā pogā.
 */
export function emailOfferRow(o: EmailOfferBlock): string {
  const rows = o.rows
    .map((r) => {
      const tag = (r.tag ?? "").trim();
      const tagCell = tag
        ? `<td valign="top" align="right" style="padding:1px 0 0 10px;font-family:${F};"><span class="c-tile c-ink" style="display:inline-block;white-space:nowrap;background-color:#eef0f3;border-radius:999px;padding:4px 10px;font-size:12px;line-height:16px;font-weight:600;color:#2a2d34;">${emailDot(r.dot ?? "grey")}&nbsp;${escHtml(tag)}</span></td>`
        : "";
      const sub = r.sub.trim()
        ? `<p class="c-mut" style="margin:2px 0 0;font-size:13px;line-height:18px;color:${C.mut};">${escHtml(r.sub)}</p>`
        : "";
      return `<table ${TABLE} width="100%" style="margin:0 0 12px;"><tr><td width="40" valign="top">${emailIconCircle(r.icon)}</td><td valign="top" style="padding:0 0 0 12px;font-family:${F};"><p class="c-ink" style="margin:0;font-size:15px;line-height:20px;font-weight:600;color:${C.ink};">${escHtml(r.title)}</p>${sub}</td>${tagCell}</tr></table>`;
    })
    .join("");
  const paidRow = o.paid
    ? `<table ${TABLE} width="100%" class="c-line" style="margin:4px 0 14px;border-top:1px solid ${C.line};"><tr><td class="c-mut" style="padding:10px 0 0;font-family:${F};font-size:14px;line-height:20px;color:${C.mut};">${escHtml(o.paid.label)}</td><td align="right" class="c-ink" style="padding:10px 0 0;font-family:${F};font-size:14px;line-height:20px;font-weight:600;color:${C.ink};white-space:nowrap;">${escHtml(o.paid.value).replace(/ €/g, "&nbsp;€")}</td></tr></table>`
    : "";
  const inner = `<p class="c-mut" style="margin:0 0 4px;font-size:12px;line-height:16px;font-weight:600;letter-spacing:0.6px;text-transform:uppercase;color:${C.mut};">${escHtml(o.eyebrow)}</p>
<p class="c-ink" style="margin:0 0 6px;font-size:19px;line-height:26px;font-weight:700;letter-spacing:-0.3px;color:${C.ink};">${escHtml(o.title)}</p>
<p class="c-mut" style="margin:0 0 16px;font-size:14px;line-height:21px;color:${C.mut};">${escMultiline(o.lead)}</p>
${rows}${paidRow}${emailSpacer(4)}${emailButton(o.ctaHref, escHtml(o.ctaLabel).replace(/ €/g, "&nbsp;€"))}${
    o.note?.trim()
      ? `\n<p class="c-mut" style="margin:10px 0 0;font-size:12px;line-height:18px;color:${C.mut};text-align:center;">${escHtml(o.note.trim())}</p>`
      : ""
  }`;
  return `<tr><td class="m-pad" style="padding:24px 36px 0;"><table ${TABLE} width="100%" class="c-line" style="border:1px solid ${C.line};border-radius:14px;"><tr><td class="m-pad2" style="padding:22px 22px 20px;font-family:${F};">${inner}</td></tr></table></td></tr>`;
}

/** 5 zvaigznes - katra ved uz Google atsauksmi. */
export function emailReviewStars(href: string, size = 22): string {
  const h = escHtml(href);
  let out = "";
  for (let i = 0; i < 5; i++) {
    out += `<td style="padding:0 4px 0 0;"><a href="${h}" target="_blank" style="text-decoration:none;">${emailIconImg("star", size, "★")}</a></td>`;
  }
  return `<table ${TABLE}><tr>${out}</tr></table>`;
}

const FOOTER_AUTO: Record<ClientReportLang, string> = {
  lv: "Šis e-pasts nosūtīts automātiski.",
  en: "This email was sent automatically.",
  ru: "Это письмо отправлено автоматически.",
  de: "Diese E-Mail wurde automatisch gesendet.",
};

/** Klientu vēstulēm (Reply-To = info@provin.lv): atbildēt var, mēs lasām. B2B un iekšējiem paliek FOOTER_AUTO. */
const FOOTER_REPLY: Record<ClientReportLang, string> = {
  lv: "Uz šo e-pastu varat atbildēt - mēs to lasām.",
  en: "You can reply to this email - we read every reply.",
  ru: "Вы можете ответить на это письмо - мы читаем все ответы.",
  de: "Sie können auf diese E-Mail antworten - wir lesen jede Antwort.",
};

/** Kontaktu saite kājenē - pelēka, bez zilā akcenta (Nils 26.11: kājene neuzkrītoša). */
function footerLink(href: string, label: string): string {
  return `<a href="${escHtml(href)}" target="_blank" class="c-mut" style="color:${C.mut};text-decoration:none;">${label}</a>`;
}

/**
 * Klientu e-pasta kājene (sk. `CLIENT_EMAIL_CONTACT_VARIANT`):
 * A - līnija + viena maza pelēka rinda «provin.lv · +371 29 502 039» (B2B - tikai tālrunis, bez «.LV»);
 * B - bez līnijas, rinda «info@provin.lv · +371 29 502 039» uzreiz zem paraksta.
 */
export function emailFooterRows(
  b2b: boolean,
  variant: ClientEmailContactVariant = CLIENT_EMAIL_CONTACT_VARIANT,
  lang: ClientReportLang = "lv",
): string {
  const phone = footerLink(`tel:${CLIENT_EMAIL_CONTACT_PHONE_TEL}`, CLIENT_EMAIL_CONTACT_PHONE_DISPLAY.replace(/ /g, "&nbsp;"));
  const lineStyle = `margin:0;font-family:${F};font-size:12px;line-height:18px;color:${C.mut};`;
  if (variant === "B") {
    const mail = footerLink(`mailto:${CLIENT_EMAIL_CONTACT_EMAIL}`, CLIENT_EMAIL_CONTACT_EMAIL);
    return `<tr><td class="m-pad" style="padding:6px 36px 28px;"><p class="c-mut" style="${lineStyle}">${mail} · ${phone}</p></td></tr>`;
  }
  const items = b2b ? [phone] : [footerLink(clientEmailSiteUrl(lang), CLIENT_EMAIL_CONTACT_SITE_LABEL), phone];
  return `<tr><td class="m-pad" style="padding:26px 36px 0;">${emailHr()}</td></tr>
<tr><td class="m-pad" style="padding:14px 36px 26px;"><p class="c-mut" style="${lineStyle}">${items.join(" · ")}</p></td></tr>`;
}

/** Maza pelēka rinda zem kartītes: līguma apstiprinājums + saites (bez personas datiem). */
export function emailContractNoteHtml(lang: ClientReportLang): string {
  const links = clientEmailContractLinks(lang);
  const labels = CLIENT_EMAIL_CONTRACT_LINK_LABELS[lang];
  return `\n<p class="c-mut" data-contract-note="1" style="margin:18px auto 0;max-width:560px;font-family:${F};font-size:11px;line-height:17px;color:${C.mut};text-align:center;">${escHtml(CLIENT_EMAIL_CONTRACT_NOTE[lang])} ${footerLink(links.terms, escHtml(labels.terms))} · ${footerLink(links.privacy, escHtml(labels.privacy))}</p>`;
}

/**
 * Pilns HTML dokuments: fons → kartīte (max 600 px) → kājene (klientam «Uz šo e-pastu varat atbildēt - mēs to lasām.», B2B/iekšējiem «nosūtīts automātiski»).
 * `rows` - <tr> rindas kartītes iekšienē (bez galvenes un kājenes - tās pieliek šeit).
 */
export function emailDocument(opts: {
  rows: string;
  lang?: ClientReportLang;
  b2b?: boolean;
  preheader?: string | null;
  /** Bez kontaktu kājenes (iekšējie admin e-pasti). */
  omitContacts?: boolean;
  /** false - tikai gaišs (iekšējie e-pasti ar krāsainām flīzēm). Noklusējums: true. */
  darkMode?: boolean;
  /** Tekstu apstiprināja un sūta cilvēks (piem. atmaksas logs) - bez «nosūtīts automātiski». */
  humanSent?: boolean;
  /** Līguma apstiprinājums kājenē + noteikumu / privātuma saites (checkout `withdrawal_waiver_ack`, Nils 02.12). */
  contractNote?: boolean;
}): string {
  const dark = opts.darkMode !== false;
  const lang = opts.lang ?? "lv";
  const b2b = opts.b2b === true;
  const pre = (opts.preheader ?? "").trim();
  const preheader = pre
    ? `<div style="display:none;max-height:0;overflow:hidden;opacity:0;mso-hide:all;">${escHtml(pre)}</div>`
    : "";
  return `<!DOCTYPE html>
<html lang="${lang}">
<head>
<meta charset="utf-8"/>
<meta name="viewport" content="width=device-width, initial-scale=1"/>
${
    dark
      ? `<meta name="color-scheme" content="light dark"/>
<meta name="supported-color-schemes" content="light dark"/>`
      : `<meta name="color-scheme" content="light"/>
<meta name="supported-color-schemes" content="light"/>`
  }
<title>PROVIN</title>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;600;700;800&amp;display=swap" rel="stylesheet"/>
<style>
:root{color-scheme:${dark ? "light dark" : "light"};supported-color-schemes:${dark ? "light dark" : "light"}}
body{margin:0;padding:0;-webkit-text-size-adjust:100%}
a{text-decoration:none}
${MOBILE_CSS}${dark ? `\n@media (prefers-color-scheme:dark){${darkCss("")}}\n${darkCss("[data-ogsc] ")}` : ""}
</style>
</head>
<body class="c-bg" style="margin:0;padding:0;background-color:${C.bg};">
${preheader}<table ${TABLE} width="100%" class="c-bg" bgcolor="${C.bg}" style="background-color:${C.bg};"><tr><td align="center" class="m-outer" style="padding:32px 16px 40px;">
<table ${TABLE} width="100%" class="c-card" bgcolor="${C.card}" style="max-width:600px;background-color:${C.card};border-radius:14px;">
${emailHeaderRow(b2b)}
${opts.rows}
${opts.omitContacts ? `<tr><td style="padding:0 0 28px;"></td></tr>` : emailFooterRows(b2b, CLIENT_EMAIL_CONTACT_VARIANT, lang)}
</table>${opts.contractNote ? emailContractNoteHtml(lang) : ""}
${
    opts.humanSent
      ? ""
      : `<p class="c-mut" style="margin:18px 0 0;font-family:${F};font-size:12px;line-height:18px;color:${C.mut};text-align:center;">${(b2b || opts.omitContacts ? FOOTER_AUTO : FOOTER_REPLY)[lang]}</p>`
  }
</td></tr></table>
</body>
</html>`;
}
