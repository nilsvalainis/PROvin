/**
 * «Dati gatavi» e-pasta signālu rindas (makets A5a, Nils 16.12.2026).
 * Tīrs modulis (der klienta komponentei, serverim un testiem). Biznesa loģika nemainās: rindas ir tās pašas,
 * ko PDF sadaļa «Signāli ārpus dīlera datiem» (`dealerSignalsPdfRows`); šeit tikai kartējums uz e-pasta
 * punkta krāsu un īso etiķeti. Teksts vienmēr melns/pelēks - krāsa tikai punktā.
 */
import type { ClientReportLang } from "@/lib/client-report-i18n";
import {
  DEALER_SIGNAL_PHOTO_COUNT_LABEL,
  dealerSignalsPdfRows,
  isDealerSignalTextAllowed,
  type DealerSignalTrMap,
  type DealerSignalsState,
  type DealerSignalTone,
} from "@/lib/dealer-signals";
import { EMAIL_DOT_COLORS, type EmailIconName } from "@/lib/email/email-layout";

/** Punkta krāsa: dzeltens - jāpārbauda, zils - foto / papildu info, sarkans - negadījumi / bojājumi, pelēks - parasts. */
export type EmailSignalDot = "yellow" | "blue" | "red" | "grey";

export type EmailSignalRow = {
  title: string;
  text: string;
  dot: EmailSignalDot;
  /** Etiķete rindas labajā pusē (klienta valodā); tukša - nerāda. */
  tag: string;
  /** Rindas ikona (tumša, pelēkā aplī). */
  icon: EmailIconName;
};

export const EMAIL_SIGNAL_DOT_COLORS: Record<EmailSignalDot, string> = EMAIL_DOT_COLORS;

const EMAIL_SIGNAL_DOTS = new Set<string>(["yellow", "blue", "red", "grey"]);
const EMAIL_SIGNAL_ICONS = new Set<string>(["alert-k", "photo-k", "doc-k", "search-k", "shield-k", "gavel-k"]);

const TAG_CHECK: Record<ClientReportLang, string> = {
  lv: "jāpārbauda",
  en: "to check",
  ru: "проверить",
  de: "zu prüfen",
};
const TAG_INFO: Record<ClientReportLang, string> = {
  lv: "papildu dati",
  en: "more data",
  ru: "доп. данные",
  de: "weitere Daten",
};

/** PDF signāla krāsa -> e-pasta punkts: oranžs = dzeltens; zaļš (foto / vēsture) = zils; sarkans paliek. */
export function emailSignalDot(tone: DealerSignalTone): EmailSignalDot {
  switch (tone) {
    case "red":
      return "red";
    case "orange":
      return "yellow";
    case "blue":
    case "green":
      return "blue";
    default:
      return "grey";
  }
}

function emailSignalIcon(kind: string): EmailIconName {
  if (kind === "auction_photos" || kind === "archive_photos") return "photo-k";
  if (kind === "foreign_registry" || kind === "extra_history" || kind === "custom") return "doc-k";
  return "alert-k";
}

/** Signālu rindas e-pastam klienta valodā no efektīvā «Signāli» stāvokļa (tas pats, kas PDF). Nav sadaļas - []. */
export function dealerEmailSignalRows(
  state: DealerSignalsState | null | undefined,
  lang: ClientReportLang,
  translated?: DealerSignalTrMap | null,
): EmailSignalRow[] {
  return dealerSignalsPdfRows(state, lang, translated).map((r) => {
    const dot = emailSignalDot(r.tone);
    const photos = r.photos != null ? DEALER_SIGNAL_PHOTO_COUNT_LABEL[lang](r.photos) : "";
    const tag = photos || (dot === "yellow" || dot === "red" ? TAG_CHECK[lang] : dot === "blue" ? TAG_INFO[lang] : "");
    return { title: r.title, text: r.text, dot, tag, icon: emailSignalIcon(r.kind) };
  });
}

const MAX_ROWS = 8;

function clean(v: unknown, max: number): string {
  return typeof v === "string" ? v.replace(/[–—]/g, "-").replace(/\s+/g, " ").trim().slice(0, max) : "";
}

/**
 * Servera puse: klienta atsūtītās signālu rindas -> drošas rindas (garumi, krāsa, ikona, bez avotu nosaukumiem).
 * Nederīgas rindas atmet; tukšs / nederīgs ievads -> [].
 */
export function parseEmailSignalRows(input: unknown): EmailSignalRow[] {
  if (!Array.isArray(input)) return [];
  const out: EmailSignalRow[] = [];
  for (const raw of input.slice(0, MAX_ROWS)) {
    if (!raw || typeof raw !== "object") continue;
    const o = raw as Record<string, unknown>;
    const title = clean(o.title, 80);
    if (!title || !isDealerSignalTextAllowed(title)) continue;
    const textRaw = clean(o.text, 300);
    const text = textRaw && isDealerSignalTextAllowed(textRaw) ? textRaw : "";
    const tagRaw = clean(o.tag, 24);
    const tag = tagRaw && isDealerSignalTextAllowed(tagRaw) ? tagRaw : "";
    const dot = typeof o.dot === "string" && EMAIL_SIGNAL_DOTS.has(o.dot) ? (o.dot as EmailSignalDot) : "grey";
    const icon = typeof o.icon === "string" && EMAIL_SIGNAL_ICONS.has(o.icon) ? (o.icon as EmailIconName) : "alert-k";
    out.push({ title, text, dot, tag, icon });
  }
  return out;
}
