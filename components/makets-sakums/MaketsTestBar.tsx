"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { createPortal } from "react-dom";
import { usePathname, useRouter } from "next/navigation";
import { CookieConsent, type CookieConsentCompact } from "@/components/CookieConsent";
import { CONSENT_STORAGE_KEY, PROVIN_CONSENT_UPDATED_EVENT } from "@/lib/cookie-consent";
import { BF_SELECT_DEALER_EVENT } from "@/lib/promo/black-friday-hero";
import { FREE_EVAL_SECTION_ID } from "@/lib/paths";
import {
  MAKETS_ALL_NEW,
  MAKETS_AS_NOW,
  maketsQuery,
  type MaketsFlags,
  type MaketsHero,
  type MaketsToggle,
} from "@/lib/makets-sakums";
import { MAKETS_NOTICE_EVENT, type MaketsNotice } from "@/lib/makets-sakums-guard";
import s from "./makets-sakums.module.css";

const HEROES: [MaketsHero, string][] = [
  ["tagad", "Tagad"],
  ["a", "A"],
  ["b", "B"],
];
const TOGGLES: [MaketsToggle, string][] = [
  ["seciba", "2. Jaunā secība"],
  ["bloks", "3. «Ko saņem par 99,99 €»"],
  ["apaksa", "4. Īsā apakšdaļa"],
  ["sikdatnes", "5. Zemā sīkdatņu josla (telefonā)"],
];
const NOTICES: Record<MaketsNotice, [string, string]> = {
  apmaksa: ["Testa lapa - te sāktos apmaksa", "Pasūtījums nav izveidots, nekas nav nosūtīts."],
  forma: ["Testa lapa - te tiktu nosūtīts sludinājums", "Nekas nav nosūtīts."],
  numurzime: ["Testa lapa - numurzīmes pārbaude te izslēgta", "VIN koda pārbaude strādā."],
};

/** Saites uz sākumlapu paliek maketā: citādi poga aizvestu uz īsto pasūtīšanu. */
function useStayOnMockup() {
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      const a = (e.target as Element | null)?.closest?.("a");
      if (!a || e.button !== 0 || a.target === "_blank") return;
      const url = new URL(a.href, window.location.href);
      if (url.origin !== window.location.origin || !/^\/(lv|en|ru|de)?\/?$/.test(url.pathname)) return;
      e.preventDefault();
      const id = url.hash.slice(1);
      if (id === FREE_EVAL_SECTION_ID) return; // To atver pati saite.
      if (url.searchParams.get("plan") === "dealer") {
        window.dispatchEvent(new CustomEvent(BF_SELECT_DEALER_EVENT));
        return;
      }
      const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      const target = (id && document.getElementById(id)) || document.body;
      target.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
    };
    window.addEventListener("click", onClick, true);
    return () => window.removeEventListener("click", onClick, true);
  }, []);
}

/** Josla paceļas virs sīkdatņu paziņojuma, lai abi ir lietojami. */
function useCookieLift(): number {
  const [lift, setLift] = useState(0);
  useEffect(() => {
    let ro: ResizeObserver | null = null;
    const measure = () => {
      ro?.disconnect();
      const panels = [...document.querySelectorAll<HTMLElement>(".cookie-consent-panel")];
      const panel = panels.find((p) => p.offsetHeight > 0);
      setLift(panel ? panel.offsetHeight + 16 : 0);
      if (!panel) return;
      ro = new ResizeObserver(() => setLift(panel.offsetHeight ? panel.offsetHeight + 16 : 0));
      ro.observe(panel);
    };
    measure();
    const mo = new MutationObserver(measure);
    mo.observe(document.body, { childList: true });
    const main = document.getElementById("main-content")?.parentElement;
    if (main && main !== document.body) mo.observe(main, { childList: true });
    return () => {
      mo.disconnect();
      ro?.disconnect();
    };
  }, []);
  return lift;
}

export function MaketsTestBar({ flags, cookies }: { flags: MaketsFlags; cookies: CookieConsentCompact }) {
  const router = useRouter();
  const pathname = usePathname();
  const [mounted, setMounted] = useState(false);
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [answered, setAnswered] = useState(false);
  const [notice, setNotice] = useState<MaketsNotice | null>(null);
  const [pending, start] = useTransition();
  const dialog = useRef<HTMLDialogElement>(null);
  const lift = useCookieLift();
  useStayOnMockup();

  useEffect(() => {
    setMounted(true);
    const onNotice = (e: Event) => setNotice((e as CustomEvent<MaketsNotice>).detail);
    const onConsent = () => setAnswered(true);
    window.addEventListener(MAKETS_NOTICE_EVENT, onNotice);
    window.addEventListener(PROVIN_CONSENT_UPDATED_EVENT, onConsent);
    return () => {
      window.removeEventListener(MAKETS_NOTICE_EVENT, onNotice);
      window.removeEventListener(PROVIN_CONSENT_UPDATED_EVENT, onConsent);
    };
  }, []);

  useEffect(() => {
    if (notice && !dialog.current?.open) dialog.current?.showModal();
  }, [notice]);

  const go = (next: MaketsFlags) => {
    setCopied(false);
    start(() => router.replace(`${pathname}?${maketsQuery(next)}`, { scroll: false }));
  };
  const query = maketsQuery(flags);

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}${pathname}?${query}`);
      setCopied(true);
    } catch {
      window.prompt("Saite", `${window.location.origin}${pathname}?${query}`);
    }
  };

  const showCookies = () => {
    localStorage.removeItem(CONSENT_STORAGE_KEY);
    window.location.reload();
  };

  if (!mounted) return null;

  return createPortal(
    <>
      {/* Izkārtojuma sīkdatņu josla paliek apakšā esošajam skatam; kompaktā to aizstāj, kad 5. punkts ieslēgts. */}
      {flags.sikdatnes || answered ? (
        <style>{`.cookie-consent-panel:not([data-cookie-variant="compact"]){display:none}`}</style>
      ) : null}
      {flags.sikdatnes && !answered ? <CookieConsent compact={cookies} /> : null}

      <div className={s.bar} style={{ ["--makets-lift" as string]: `${lift}px` }} data-makets-bar>
        {open ? (
          <div className={`${s.panel}${pending ? ` ${s.isPending}` : ""}`} role="region" aria-label="Testa josla" aria-busy={pending}>
            <div className={s.panelHead}>
              Testa josla
              <button type="button" onClick={() => setOpen(false)}>
                Aizvērt
              </button>
            </div>
            <div className={s.toggle}>
              <span id="makets-hero-label">1. Telefona sākums</span>
              <span className={s.seg} role="radiogroup" aria-labelledby="makets-hero-label">
                {HEROES.map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    role="radio"
                    aria-checked={flags.sakums === id}
                    onClick={() => go({ ...flags, sakums: id })}
                  >
                    {label}
                  </button>
                ))}
              </span>
            </div>
            {TOGGLES.map(([key, label]) => (
              <button
                key={key}
                type="button"
                role="switch"
                aria-checked={flags[key]}
                className={s.toggle}
                onClick={() => go({ ...flags, [key]: !flags[key] })}
              >
                {label}
                <span className={s.switch} aria-hidden />
              </button>
            ))}
            <div className={s.actions}>
              <button type="button" aria-pressed={query === maketsQuery(MAKETS_AS_NOW)} onClick={() => go(MAKETS_AS_NOW)}>
                Viss kā tagad
              </button>
              <button
                type="button"
                aria-pressed={query === maketsQuery({ ...MAKETS_ALL_NEW, sakums: flags.sakums === "b" ? "b" : "a" })}
                onClick={() => go({ ...MAKETS_ALL_NEW, sakums: flags.sakums === "b" ? "b" : "a" })}
              >
                Viss jaunais
              </button>
              <button type="button" onClick={showCookies}>
                Rādīt sīkdatnes
              </button>
              <button type="button" onClick={copyLink}>
                {copied ? "Nokopēts" : "Kopēt saiti"}
              </button>
            </div>
          </div>
        ) : (
          <button type="button" className={`${s.barTab}${lift ? ` ${s.barTabLow}` : ""}`} aria-label="Atvērt testa joslu" onClick={() => setOpen(true)}>
            Tests
          </button>
        )}
      </div>

      <dialog ref={dialog} className={s.notice} onClose={() => setNotice(null)} aria-labelledby="makets-notice-h">
        {notice ? (
          <>
            <h2 id="makets-notice-h">{NOTICES[notice][0]}</h2>
            <p>{NOTICES[notice][1]}</p>
          </>
        ) : null}
        <button type="button" onClick={() => dialog.current?.close()}>
          Labi
        </button>
      </dialog>
    </>,
    document.body,
  );
}
