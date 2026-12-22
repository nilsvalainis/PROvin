/**
 * Ģenerē `app/admin/mobile/dark-contrast.css` - PRO admin telefonā tumšajā režīmā lasāms teksts (WCAG AA ≥4.5:1).
 *   node scripts/admin-dark-contrast-css.mjs
 *
 * Kāpēc ģenerēts: gaišās Tailwind klases (bg-white, bg-slate-50, text-[#1d1d1f], text-red-700 …) ir simtiem
 * komponentu; tumšajā režīmā tās pārkrāso tēmas līmenī (pēc klases nosaukuma), nevis katrā komponentē.
 * Jaunu gaišu klasi pievieno šeit sarakstā un palaiž skriptu vēlreiz.
 */
import { writeFileSync } from "node:fs";

const OUT = new URL("../app/admin/mobile/dark-contrast.css", import.meta.url);
/** Tikai PRO (IRISS - nē); uz body, lai der arī portāliem (Copilot, apakšējās lapas). */
const P = 'body:has(.admin-m[data-section="pro"])';
/** Apzināti gaiši bloki (inline fons vai [color-scheme:light]) un telefona stikla klases (amx-*, savs fons) paliek kā ir. */
const keepBg = ':not(:where([style*="background"], [class*="[color-scheme:light]"], [class*="amx-"]))';
const keepTx = ':not(:where([class*="[color-scheme:light]"], [class*="[color-scheme:light]"] *))';
/** Elementi, kurus gaišajā tēma piespiež melnus (admin-ios-theme.css) - tumšajā tie paliek --admin-ios-force-ink, nevis krāsaini. */
const forced = ':not(:where(.admin-ios-theme :is(p, span, h1, h2, h3, h4, h5, h6, label, small, li, dt, dd, a)))';
const ex = (tokens, pad = "    ") => tokens.map((t) => `[class~="${t}"]`).join(`,\n${pad}`);
const alphas = (base, list) => [base, ...list.map((a) => `${base}/${a}`)];

const white = alphas("bg-white", [40, 50, 55, 60, 65, 70, 75, 80, 85, 90, 95, 98]);
const grays = [];
for (const h of ["slate", "zinc", "gray", "neutral", "stone"]) {
  for (const s of [50, 100, 200]) grays.push(...alphas(`bg-${h}-${s}`, [30, 40, 50, 60, 70, 80, 90, 95]));
}
grays.push(
  ...["f2f2f7", "f2f2f4", "f5f5f7", "fafafa", "e9e9ee", "ececf3", "F8FAFC", "f8fafc", "F4F6F9", "f4f6f9", "f9fafb", "f3f4f6", "e5e5ea", "eef0f3", "f1f5f9", "fff", "ffffff", "FFFFFF", "f0f0f3", "f7f7f9", "e6e8ee", "e8eaf0"].map(
    (x) => `bg-[#${x}]`,
  ),
  "bg-[var(--admin-ios-bg)]",
);

const borders = [];
for (const h of ["slate", "zinc", "gray", "neutral", "stone"]) {
  for (const s of [100, 200, 300]) borders.push(...alphas(`border-${h}-${s}`, [50, 60, 70, 80, 90]));
}
borders.push(
  ...["e5e5ea", "d2d2d7", "e2e8f0", "E2E8F0", "d1d5db", "e5e7eb", "ececf3", "e9e9ee", "f2f2f7", "c7c7cc"].map((x) => `border-[#${x}]`),
  "border-[var(--admin-ios-border)]",
);

/** Toņi: [Tailwind krāsas], tumšais fons (caurspīdīgs), gaišs teksts (≥4.5:1 uz #1c1c1e). */
const hues = {
  red: [["red", "rose", "pink", "fuchsia"], "rgba(255, 107, 97, 0.16)", "#ff9b93"],
  amber: [["amber", "yellow", "orange"], "rgba(240, 164, 58, 0.16)", "#f5c26b"],
  green: [["emerald", "green", "teal", "lime"], "rgba(76, 195, 138, 0.16)", "#7ee2b0"],
  blue: [["sky", "blue", "indigo", "cyan"], "rgba(96, 145, 255, 0.18)", "#a8c4ff"],
  violet: [["violet", "purple"], "rgba(167, 139, 250, 0.18)", "#c9b8ff"],
};
const hexBg = {
  red: ["fff5f5", "FFF5F5", "fef2f2", "fff1f2", "fee2e2", "fde4e1"],
  amber: ["fffbeb", "FFFBEB", "fff7ed", "fef3c7"],
  green: ["f0fdf4", "ecfdf3", "ecfdf5", "dcfce7"],
  blue: ["EEF2FF", "eef2ff", "eef4ff", "e8eefc", "dbeafe", "eff6ff", "e8f2fc"],
  violet: ["f5f3ff", "ede9fe"],
};
const hexText = {
  red: ["d70015", "B42318", "b42318", "b3261e", "c62828", "b91c1c", "d92d20", "dc2626", "DC2626"],
  amber: ["92400e", "b45309", "a16207"],
  green: ["166534", "15803d", "047857", "1c8a4d"],
  blue: ["0b3fa8", "2563EB", "2563eb", "0a66d8", "0061D2", "0061d2", "1e40af", "0a84ff", "0066cc", "0066ff", "007aff"],
  violet: ["6d28d9", "7d3fa0"],
};
/** Tailwind `!text-[…]` (important) - atsevišķi, `@layer base`. */
const importantText = {
  red: ["c62828", "dc2626", "c8102e"],
  amber: ["b45309", "d97706", "a15c07"],
  green: ["1f8a3b", "1d7a3e", "16a34a"],
  blue: ["0061D2"],
};
const darkText = [
  "text-black",
  "text-[#1d1d1f]",
  "text-[#111]",
  "text-[#3a3a3c]",
  "text-[#424245]",
  "text-[#0F172A]",
  "text-[#0f172a]",
  "text-[#111827]",
  "text-[#334155]",
  "text-[#000]",
  "text-[#000000]",
  "text-[var(--pro-text)]",
];
for (const h of ["slate", "zinc", "gray", "neutral", "stone"]) {
  for (const sh of [700, 800, 900, 950]) darkText.push(`text-${h}-${sh}`);
}
const midText = [
  "text-[#6e6e73]",
  "text-[#86868b]",
  "text-[#6b7280]",
  "text-[#5e636e]",
  "text-[#475569]",
  "text-[#8e8e93]",
  "text-[#aeaeb2]",
  "text-[#c7c7cc]",
  "text-[var(--pro-muted)]",
  "text-[var(--pro-faint)]",
];
for (const h of ["slate", "zinc", "gray", "neutral", "stone"]) {
  for (const sh of [400, 500, 600]) midText.push(`text-${h}-${sh}`);
}

const HEADER = `/*
 * ĢENERĒTS ar scripts/admin-dark-contrast-css.mjs - nelabot ar roku.
 * PRO admin telefonā (<768 px) tumšajā režīmā: lasāms teksts (WCAG AA ≥4.5:1) tēmas līmenī.
 * Cēlonis: admin-ios-theme.css piespiež tekstu melnu (span, p, a, text-slate-* …) - tumšajā tas ir
 * --admin-ios-force-ink (gaišs); gaišās Tailwind klases (foni, teksts, apmales) šeit kļūst tumšas.
 * Telefons: media (max-width: 767px) and (prefers-color-scheme: dark). Dators: tikai PRO pasūtījuma lapa ar .dark
 * (.admin-order-page.dark). Gaišais režīms netiek aiztikts.
 * Krāsains teksts tikai tur, kur tas jau bija (gaišāks tonis); datu trūkums - caurspīdīgs sarkans fons.
 */`;
function build(P, MEDIA, first, NOTE = "") {
const out = [];
out.push(`${first ? HEADER : `\n/* ${NOTE} */`}
@media ${MEDIA} {
  /* Tokeni uz body: der arī portāliem (Copilot, apakšējās lapas), kas nav .admin-ios-theme iekšā. */
  ${P} {
    --admin-ios-force-ink: #f2f2f7;
    --admin-dk-s1: #1c1c1e;
    --admin-dk-s2: #2c2c2e;
    --admin-dk-ink: #f2f2f7;
    --admin-dk-mut: #a1a1a6;
    --color-apple-text: var(--admin-dk-ink);
    --color-provin-muted: var(--admin-dk-mut);
    --color-provin-accent: #2f62d8;
    --admin-surface-elevated: var(--admin-dk-s1);
    --admin-field-bg: var(--admin-dk-s2);
    --admin-field-text: var(--admin-dk-ink);
    --admin-field-border: rgba(255, 255, 255, 0.14);
    --admin-field-placeholder: var(--admin-dk-mut);
    --admin-border-subtle: rgba(255, 255, 255, 0.1);
    --pro-text: var(--admin-dk-ink);
    --pro-muted: var(--admin-dk-mut);
    --pro-faint: #8e8e93;
    --pro-card: var(--admin-dk-s1);
    --pro-line: rgba(255, 255, 255, 0.1);
    --amx-glass: rgba(255, 255, 255, 0.07);
    --amx-edge: rgba(255, 255, 255, 0.12);
    --amx-tx: #f3f3f5;
    --amx-mut: #9b9da4;
    --admin-field-ink: var(--admin-dk-ink);
    /* admin-ios-theme.css oranžo tekstu pārkrāso šajā zilajā - tumšajā gaišāks. */
    --admin-ios-blue: #6ea8ff;
  }
  ${P} :is(.admin-ios-theme, .admin-ios-theme .admin-m, .admin-ios-theme .admin-order-page.dark) {
    --color-apple-text: var(--admin-dk-ink);
    --color-provin-muted: var(--admin-dk-mut);
    --color-provin-accent: #2f62d8;
    --admin-ios-force-ink: var(--admin-dk-ink);
    /* admin-ios-theme.css oranžo tekstu pārkrāso šajā zilajā - tumšajā gaišāks. */
    --admin-ios-blue: #6ea8ff;
  }

  /* Sekundārais teksts uz pelēkas pildījuma pogas bija 4,4:1. */
  ${P} .admin-m {
    --label-secondary: #b4b4b9;
  }
  /* Apzināti gaišs bloks: piespiestais teksts paliek melns. */
  ${P} [class*="[color-scheme:light]"] {
    --admin-ios-force-ink: #000000;
  }

  /* Toņu pogas (admin-pro-order-theme.css) - tumšajā gaišs teksts. */
  ${P} .provin-tone-neutral { color: var(--admin-dk-ink) !important; }
  ${P} .provin-tone-client { color: #a8c4ff !important; background: rgba(96, 145, 255, 0.18) !important; }
  ${P} .provin-tone-money { color: #7ee2b0 !important; }
  ${P} .provin-tone-danger { color: #ff9b93 !important; background: rgba(255, 107, 97, 0.16) !important; }
  ${P} .provin-tone-primary { background: #f2f2f7 !important; color: #000000 !important; }
  ${P} .provin-timeline-strip :is(.provin-timeline-label, .provin-timeline-k, .provin-timeline-pct) { color: var(--admin-dk-mut) !important; }
  /* Tumša poga (gaišajā melna) - tumšajā pelēka, balts teksts paliek. */
  ${P} :is([class~="bg-[var(--color-apple-text)]"], [class~="bg-[#1d1d1f]"], [class~="bg-black"])${keepBg} {
    background-color: #3a3a3c !important;
  }
  /* PDF priekšskatījumi paliek «papīrs» - balts fons, tumšs teksts. */
  ${P} :is(.provin-csdd-owner-chart, .admin-oil-preview) {
    --admin-ios-force-ink: #000000;
    --am-s1: #ffffff;
    --am-card-shadow: none;
    color: #1d1d1f;
    background-color: #ffffff;
    color-scheme: light;
    border-radius: 8px;
  }
  /* Blāvi elementi tumšajā zem 4,5:1: cilnes skaitlis (opacity-70), «i» ikona (opacity-50). */
  ${P} [role="tab"] [class~="opacity-70"] { opacity: 0.9 !important; }
  ${P} .admin-info-tip > summary { opacity: 0.85 !important; }
${first ? `  /* Peldošā cilņu josla: gaišais stikls tumšajā bija pelēks ar neredzamām ikonām. */
  ${P} .am-capsule { background: rgba(44, 44, 46, 0.86); box-shadow: 0 0 0 0.5px rgba(255, 255, 255, 0.14), 0 10px 30px rgba(0, 0, 0, 0.5); }
  /* «+» (Jauns pasūtījums): tumša poga kļūst pelēka, tāpēc zīme balta, nevis melna. */
  ${P} [data-pro-create] button { color: #ffffff !important; }
  ${P} .am-capsule .admin-nav-link { color: #c7c7cc; }
  ${P} .am-capsule .admin-nav-link[aria-current="page"] { color: #ffffff; background: rgba(255, 255, 255, 0.14); }
` : ""}  /* Neapmaksātās rindas: 0,55 necaurspīdīgums tumšajā par blāvu. */
  ${P} .amx-list > li[class*="opacity-[0.55]"] { opacity: 0.75 !important; }

  /* Gaiši foni - tumša virsma. */
  ${P} :is(
    ${ex(white)}
  )${keepBg} {
    background-color: var(--admin-dk-s1) !important;
  }
  ${P} :is(
    ${ex(grays)}
  )${keepBg} {
    background-color: var(--admin-dk-s2) !important;
  }

  /* Gaišas apmales - smalkas. */
  ${P} :is(
    ${ex(borders)}
  ) {
    border-color: rgba(255, 255, 255, 0.14) !important;
  }
`);

const layered = [];
for (const [key, [names, bg, tx]] of Object.entries(hues)) {
  const bgTokens = [];
  for (const h of names) for (const s of [50, 100, 200]) bgTokens.push(...alphas(`bg-${h}-${s}`, [20, 30, 35, 40, 50, 60, 70, 80, 90, 95]));
  bgTokens.push(...(hexBg[key] ?? []).map((x) => `bg-[#${x}]`));
  const txTokens = [];
  for (const h of names) for (const s of [500, 600, 700, 800, 900, 950]) txTokens.push(`text-${h}-${s}`);
  txTokens.push(...(hexText[key] ?? []).map((x) => `text-[#${x}]`));
  if (key === "blue") txTokens.push("text-[var(--color-provin-accent)]", "text-provin-accent", "text-[var(--color-provin-accent-hover)]");
  if (importantText[key]) layered.push([importantText[key].map((x) => `!text-[#${x}]`), tx]);
  out.push(`
  /* Tonis: ${key}. */
  ${P} :is(
    ${ex(bgTokens)}
  )${keepBg} {
    background-color: ${bg} !important;
  }
  ${P} :is(
    ${ex(txTokens)}
  ):not(:where([class*="dark:text-"]))${keepTx}${forced} {
    color: ${tx} !important;
  }
`);
}
layered.push([["!text-[#8e8e93]", "!text-[#6e6e73]"], "var(--admin-dk-mut)"]);

out.push(`
  /* Tumšs teksts - gaišs; vidēji pelēks - gaiši pelēks. */
  ${P} :is(
    ${ex(darkText)}
  )${keepTx} {
    color: var(--admin-dk-ink) !important;
  }
  ${P} :is(
    ${ex(midText)}
  )${keepTx} {
    color: var(--admin-dk-mut) !important;
  }
}

/*
 * Tailwind \`!text-[…]\` ir @layer utilities ar !important - to pārspēj tikai !important agrākā slānī,
 * tāpēc šie pārrakstījumi ir @layer base (nesaslāņots !important šeit zaudētu).
 */
@layer base {
  @media ${MEDIA} {
${layered
  .map(
    ([toks, tx]) => `    ${P} :is(
      ${ex(toks, "      ")}
    ) {
      color: ${tx} !important;
    }`,
  )
  .join("\n")}
  }
}
`);
  return out.join("");
}

const css =
  build(P, "(max-width: 767px) and (prefers-color-scheme: dark)", true) +
  build(
    ':is(body:has(.admin-m[data-section="pro"]) .admin-order-page.dark, body:has(.admin-m[data-section="pro"]):has(.admin-order-page.dark) > :not(.admin-ios-theme, :has(.admin-ios-theme)))',
    "(min-width: 768px)",
    false,
    "Dators: PRO pasūtījuma lapa tumšajā (.admin-order-page.dark, sk. globals.css) un tās portāli uz body (Copilot) - tie paši pārkrāsojumi.",
  );
writeFileSync(OUT, css);
console.log("dark-contrast.css:", css.split("\n").length, "rindas");
