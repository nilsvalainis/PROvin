"use client";

/** Pavadzīmju lapas saskarne: kopīgās iOS komponentes + gredzeni (tikai pavadzīmēm). */

import type { PlateRing } from "@/lib/iriss-waybill-ios";
import { cx, iosStyles } from "@/components/admin/ios/ui";
import w from "./waybill-ios.module.css";

export { AlertBox, Btn, cx, Gh, Grp, Nav, Row, SearchBox, SheetLayer, Toast } from "@/components/admin/ios/ui";

/** Kopīgās + pavadzīmju klases; ja nosaukums ir abos, der abas. */
const s: Record<string, string> = { ...iosStyles };
for (const [k, v] of Object.entries(w)) s[k] = s[k] ? `${s[k]} ${v}` : v;
s.root = `ios-t ${s.root}`;
export { s as styles };

const R = 19;
const C = 2 * Math.PI * R;

export function RingSvg({ share, tone, spin }: { share: number; tone?: "ok" | "soon" | "idle"; spin?: boolean }) {
  const col = tone === "soon" ? "var(--ios-orange)" : tone === "ok" ? "var(--ios-green)" : "var(--ios-grey)";
  return (
    <svg viewBox="0 0 44 44" aria-hidden="true" className={spin ? s.spin : undefined}>
      <circle cx="22" cy="22" r={R} fill="none" stroke="var(--ios-track)" strokeWidth="4" />
      {share > 0 ? (
        <circle
          className={s.arc}
          cx="22"
          cy="22"
          r={R}
          fill="none"
          stroke={col}
          strokeWidth="4"
          strokeLinecap="round"
          strokeDasharray={`${(share * C).toFixed(2)} ${(C + 1).toFixed(2)}`}
          transform="rotate(-90 22 22)"
        />
      ) : null}
    </svg>
  );
}

export function Ring({ ring, big, text, share, tone, spin, plate }: { ring?: PlateRing; big?: boolean; plate?: boolean; text?: string; share?: number; tone?: "ok" | "soon" | "idle"; spin?: boolean }) {
  const t = text ?? ring?.center ?? "";
  const small = ring ? ring.state !== "busy" : false;
  const minutes = ring ? ring.state === "busy" && ring.minutes < 60 : false;
  return (
    <span className={cx(s.ring, big && s.big)}>
      <RingSvg share={share ?? ring?.share ?? 0} tone={tone ?? ring?.tone} spin={spin ?? ring?.state === "issuing"} />
      <span className={cx(s.ringC, small && (ring?.state === "issuing" ? s.t2 : s.t), minutes && s.m, plate && s.plateT)}>{t}</span>
    </span>
  );
}
