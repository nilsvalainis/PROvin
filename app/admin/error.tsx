"use client";

import Link from "next/link";

type Props = {
  error: Error & { digest?: string };
  reset: () => void;
};

export default function AdminError({ error, reset }: Props) {
  return (
    <div className="mx-auto max-w-md text-center">
      <h1 className="text-xl font-semibold text-[var(--color-apple-text)]">Kļūda ielādējot lapu</h1>
      <p className="mt-2 text-sm text-[var(--color-provin-muted)]">
        Pagaidām neizdevās parādīt saturu. Vari mēģināt vēlreiz vai atgriezties vadības panelī.
      </p>
      {error.digest ? (
        <p className="mt-3 font-mono text-[10px] text-[var(--color-provin-muted)]">Kods: {error.digest}</p>
      ) : null}
      <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
        <button
          type="button"
          onClick={() => reset()}
          className="rounded-lg bg-[var(--color-provin-accent)] px-4 py-2 text-sm font-semibold text-white hover:opacity-90"
        >
          Mēģināt vēlreiz
        </button>
        <Link
          href="/admin/dashboard"
          className="text-sm font-medium text-[var(--color-provin-accent)] hover:underline"
        >
          Vadības panelis
        </Link>
      </div>
    </div>
  );
}