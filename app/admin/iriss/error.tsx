"use client";

type Props = {
  error: Error & { digest?: string };
  reset: () => void;
};

export default function IrissAdminError({ error, reset }: Props) {
  const digest = typeof error.digest === "string" ? error.digest.trim() : "";

  return (
    <div className="mx-auto max-w-md text-center">
      <h1 className="text-xl font-semibold text-[var(--color-apple-text)]">Kaut kas nogāja greizi</h1>
      <p className="mt-2 text-sm text-[var(--color-provin-muted)]">
        Neizdevās ielādēt šo IRISS admin lapu. Mēģini vēlreiz vai atver citu sadaļu.
      </p>
      {digest ? <p className="mt-3 font-mono text-[10px] text-[var(--color-provin-muted)]">Kļūdas kods: {digest}</p> : null}
      <button
        type="button"
        onClick={() => reset()}
        className="mt-6 inline-block text-sm font-medium text-[var(--color-provin-accent)] hover:underline"
      >
        Mēģināt vēlreiz
      </button>
    </div>
  );
}