"use client";

type Props = {
  error: Error & { digest?: string };
  reset: () => void;
  retryLabel?: string;
  digestLabel?: string;
};

/** Zem neitrālās „nederīga saite” lapas: digest un mēģināt vēlreiz (bez error.message). */
export function ClientLinkTokenErrorActions({
  error,
  reset,
  retryLabel = "Mēģināt vēlreiz",
  digestLabel = "Kods",
}: Props) {
  return (
    <div className="mx-auto max-w-md px-6 pb-12 text-center">
      {error.digest ? (
        <p className="mt-2 font-mono text-[11px] text-[#6e6e73]">
          {digestLabel}: {error.digest}
        </p>
      ) : null}
      <button
        type="button"
        onClick={() => reset()}
        className="mt-4 inline-flex min-h-[44px] items-center justify-center rounded-full border border-[#d2d2d7] bg-white px-5 text-[14px] font-semibold text-[#1d1d1f] transition hover:bg-[#f5f5f7]"
      >
        {retryLabel}
      </button>
    </div>
  );
}