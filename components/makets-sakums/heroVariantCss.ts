import tp5 from "@/components/test-pricing-5/test-pricing-5.module.css";
import h from "@/components/home/v6/hero-v6.module.css";

/**
 * Telefona sākumskata varianti A un B: tikai atstarpes un izmēri virs esošajām hero klasēm.
 * Klašu nosaukumi nāk no īstajiem CSS moduļiem, tāpēc dzīvajā hero nekas nav jāmaina.
 */
export function heroVariantCss(variant: "a" | "b"): string {
  const r = `[data-makets-hero="${variant}"]`;
  const shared = `
${r} .${h.inner}{min-height:0}
${r} .${h.card}{padding:14px}
${r} .${h.options}{grid-template-columns:minmax(0,1fr)}
${r} .${h.rSub},${r} .${h.rRefund}{white-space:normal}
${r} .${h.field}{margin-top:8px}
${r} .${h.uBox}{margin-top:10px;padding:0;background:none}
${r} .${h.uChoices}{grid-template-columns:1fr 1fr;gap:8px}
${r} .${h.uChoice}{position:relative;align-items:flex-start;gap:9px;min-height:0;padding:10px 11px;border:1px solid rgba(255,255,255,.1)}
${r} .${h.uChoice}[aria-checked="true"]{border-color:rgba(255,255,255,.34)}
${r} .${h.uDot}{width:16px;height:16px}
${r} .${h.uChoice}[aria-checked="true"] .${h.uDot}{border-width:4.5px}
${r} .${h.uChoice}{flex-wrap:wrap}
${r} .${h.uText}{flex:1 1 0}
${r} .${h.uText} b{font-size:13.5px}
${r} .${h.uPrice}{flex-basis:100%;padding-left:25px;margin-top:-3px;font-size:13px;font-weight:700}
${r} .${h.uChoices}{padding-bottom:22px;position:relative}
${r} .${h.uChoice}{position:static}
${r} .${h.uRef}{position:absolute;left:0;right:0;bottom:0;margin:0;justify-content:center;white-space:nowrap;font-size:11.5px}
${r} .${h.cta}{margin-top:10px}
`;
  const only =
    variant === "a"
      ? `
${r} .${h.map}{top:22px}
${r} .${h.cardCol}{margin-top:38px}
${r} .${h.card} .${h.option}.${h.rRow}{padding:11px 14px}
${r} .${h.input}{height:46px}
`
      : `
${r} .${h.inner}{padding-top:4px}
${r} .${h.map}{top:-6px;opacity:.5}
${r} .${h.title}{font-size:clamp(27px,8.3vw,34px);line-height:1.06}
${r} .${h.lead}{margin-top:8px;font-size:15px;line-height:1.45}
${r} .${h.rating}{margin-top:7px;font-size:13px}
${r} .${h.cardCol}{margin-top:12px}
${r} .${h.card}{padding:10px}
${r} .${h.options}{gap:6px}
${r} .${h.card} .${h.option}.${h.rRow}{padding:7px 12px}
${r} .${h.rSub},${r} .${h.rRefund}{margin-top:3px}
${r} .${h.input}{height:44px}
${r} .${h.field}{margin-top:7px}
${r} .${h.uBox}{margin-top:8px}
${r} .${h.uChoice}{padding:7px 10px}
${r} .${h.uChoices}{padding-bottom:20px}
${r} .${h.cta}{margin-top:8px}
${r} .${tp5.liquidCta}{min-height:48px;padding-block:0}
`;
  return `@media (max-width:900px){${shared}${only}}`;
}
