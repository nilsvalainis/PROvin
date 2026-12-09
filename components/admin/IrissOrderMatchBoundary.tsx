"use client";

import { Component, type ErrorInfo, type ReactNode } from "react";

export function IrissOrderMatchFallback() {
  return <p className="mt-2 text-[12px] text-[var(--color-provin-muted)]">Atbilstības dati nav pieejami.</p>;
}

type Props = { children: ReactNode };
type State = { failed: boolean };

/** Atbilstības / statusa / dublikātu kļūda nedrīkst aizvērt pasūtījuma istabu. */
export class IrissOrderMatchBoundary extends Component<Props, State> {
  state: State = { failed: false };

  static getDerivedStateFromError(error: unknown): State {
    void error;
    return { failed: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    void error;
    void info;
    /* istaba paliek atvērta; detaļas neliekam klientam */
  }

  render() {
    if (this.state.failed) return <IrissOrderMatchFallback />;
    return this.props.children;
  }
}
