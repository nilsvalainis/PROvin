"use client";

/** Zem IRISS neitrālās saites lapas: digest un mēģināt vēlreiz (bez error.message). */
export function IrissPublicTokenErrorActions({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="mx-auto max-w-md px-6 pb-12 text-center">
      {error.digest ? <p className="mt-2 font-mono text-[11px] text-[#6e6e73]">Kods: {error.digest}</p> : null}
      <button
        type="button"
        onClick={() => reset()}
        className="mt-4 inline-flex min-h-[44px] items-center justify-center rounded-full border border-[#d2d2d7] bg-white px-5 text-[14px] font-semibold text-[#1d1d1f] transition hover:bg-[#f4f4f5]"
      >
        Mēģināt vēlreiz
      </button>
    </div>
  );
}