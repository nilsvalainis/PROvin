"use client";

import { useEffect, useRef, useState } from "react";
import { IrissWaybillSavePdfButton } from "@/components/admin/IrissWaybillSavePdfButton";
import { pdfjsWorkerSrc } from "@/lib/pdfjs-worker-src";
import { Nav, Row, Grp, SheetLayer, styles as s } from "./ui";

/**
 * PDF lietotnē (arī iPhone): lapas zīmē pdf.js (iframe iPhone rāda tikai pirmo lapu). Darbojas visos platumos.
 * «Kopīgot»: iPhone kopīgošanas logs ar failu; citur - lejupielāde (IrissWaybillSavePdfButton).
 */
export function WaybillIosPdfSheet({ href, title, fileName, onClose }: { href: string | null; title: string; fileName?: string; onClose: () => void }) {
  if (!href) return null;
  return <PdfInner href={href} title={title} fileName={fileName || "pavadzime.pdf"} onClose={onClose} />;
}

function PdfInner({ href, title, fileName, onClose }: { href: string; title: string; fileName: string; onClose: () => void }) {
  const box = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setState("loading");
    const host = box.current;
    if (host) host.innerHTML = "";
    void (async () => {
      try {
        const res = await fetch(href, { credentials: "include" });
        if (!res.ok) throw new Error("pdf");
        const data = await res.arrayBuffer();
        const pdfjs = await import("pdfjs-dist");
        pdfjs.GlobalWorkerOptions.workerSrc = pdfjsWorkerSrc(pdfjs.version);
        const pdf = await pdfjs.getDocument({ data }).promise;
        const width = Math.min(host?.clientWidth || 360, 900);
        const ratio = Math.min(window.devicePixelRatio || 1, 2);
        for (let p = 1; p <= Math.min(pdf.numPages, 6); p++) {
          if (cancelled || !host) return;
          const page = await pdf.getPage(p);
          const base = page.getViewport({ scale: 1 });
          const viewport = page.getViewport({ scale: (width / base.width) * ratio });
          const canvas = document.createElement("canvas");
          canvas.width = viewport.width;
          canvas.height = viewport.height;
          canvas.style.width = `${width}px`;
          const ctx = canvas.getContext("2d");
          if (!ctx) continue;
          await page.render({ canvasContext: ctx, viewport }).promise;
          host.appendChild(canvas);
        }
        if (!cancelled) setState("ready");
      } catch {
        if (!cancelled) setState("error");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [href, attempt]);

  return (
    <SheetLayer full onClose={onClose}>
      <Nav
        title={title || "Pavadzīme"}
        left="Aizvērt"
        onLeft={onClose}
        rightNode={<IrissWaybillSavePdfButton href={href} fileName={fileName} label="Kopīgot" className={s.navLink} />}
      />
      <div className={`${s.scroll} ${s.scrollPad}`}>
        {state === "loading" ? <p className={s.pdfNote}>Ielādē PDF...</p> : null}
        {state === "error" ? (
          <div className={s.pdfNote}>
            <p>PDF neizdevās atvērt.</p>
            <div style={{ marginTop: 12 }}>
              <Grp>
                <Row tt="Mēģināt vēlreiz" act chv onClick={() => setAttempt((n) => n + 1)} />
              </Grp>
            </div>
          </div>
        ) : null}
        <div ref={box} className={s.paper} hidden={state !== "ready"} />
        <Grp>
          <Row tt="Atvērt pilnā izmērā" act chv newTab href={`${href}${href.includes("?") ? "&" : "?"}inline=1`} />
        </Grp>
      </div>
    </SheetLayer>
  );
}
