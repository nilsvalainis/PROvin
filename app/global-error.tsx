"use client";

import type { CSSProperties } from "react";

type Props = {
  error: Error & { digest?: string };
  reset: () => void;
};

const page: CSSProperties = {
  margin: 0,
  minHeight: "100dvh",
  display: "flex",
  flexDirection: "column",
  alignItems: "center",
  justifyContent: "center",
  padding: "24px",
  fontFamily: 'system-ui, -apple-system, "Segoe UI", sans-serif',
  backgroundColor: "#f5f5f7",
  color: "#1d1d1f",
  textAlign: "center",
};

const brand: CSSProperties = {
  margin: 0,
  fontSize: "13px",
  fontWeight: 600,
  letterSpacing: "0.14em",
};

const heading: CSSProperties = {
  margin: "24px 0 0",
  fontSize: "26px",
  fontWeight: 600,
  letterSpacing: "-0.02em",
};

const lead: CSSProperties = {
  margin: "12px 0 0",
  maxWidth: "22rem",
  fontSize: "15px",
  lineHeight: 1.5,
  color: "#6e6e73",
};

const enLine: CSSProperties = {
  margin: "8px 0 0",
  maxWidth: "22rem",
  fontSize: "14px",
  lineHeight: 1.5,
  color: "#86868b",
};

const digestStyle: CSSProperties = {
  margin: "16px 0 0",
  fontFamily: "ui-monospace, monospace",
  fontSize: "11px",
  color: "#86868b",
};

const button: CSSProperties = {
  marginTop: "20px",
  minHeight: "44px",
  padding: "0 20px",
  borderRadius: "999px",
  border: "1px solid #d2d2d7",
  backgroundColor: "#fff",
  color: "#1d1d1f",
  fontSize: "14px",
  fontWeight: 600,
  cursor: "pointer",
};

export default function GlobalError({ error, reset }: Props) {
  return (
    <html lang="lv">
      <body style={page}>
        <p style={brand}>PROVIN</p>
        <h1 style={heading}>Neizdevās ielādēt lapu</h1>
        <p style={lead}>Pagaidām nevarējām parādīt saturu. Vari mēģināt vēlreiz.</p>
        <p style={enLine}>We could not load this page. You can try again.</p>
        {error.digest ? <p style={digestStyle}>Kods: {error.digest}</p> : null}
        <button type="button" style={button} onClick={() => reset()}>
          Mēģināt vēlreiz
        </button>
      </body>
    </html>
  );
}