"use client";

import "@/app/globals.css";

type Props = {
  error: Error & { digest?: string };
  reset: () => void;
};

export default function GlobalError({ error, reset }: Props) {
  const digest = typeof error.digest === "string" ? error.digest.trim() : "";

  return (
    <html lang="lv">
      <body className="min-h-dvh bg-[#0a0a0a] font-sans text-white antialiased">
        <main className="mx-auto flex min-h-dvh max-w-lg flex-col items-center justify-center px-6 text-center">
          <h1 className="text-2xl font-bold tracking-tight">Kaut kas nogāja greizi</h1>
          <p className="mt-3 text-sm leading-relaxed text-zinc-400">
            Neizdevās ielādēt lapu. Mēģini vēlreiz vai atver vietni no jauna.
          </p>
          {digest ? <p className="mt-4 font-mono text-[11px] text-zinc-500">Kļūdas kods: {digest}</p> : null}
          <button
            type="button"
            onClick={() => reset()}
            className="provin-press mt-8 inline-flex min-h-[44px] items-center rounded-full border border-white/20 px-[18px] text-[14px] font-bold text-white transition hover:bg-white hover:text-[#0a0a0a]"
          >
            Mēģināt vēlreiz
          </button>
        </main>
      </body>
    </html>
  );
}