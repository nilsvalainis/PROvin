import Link from "next/link";

export default function AdminNotFound() {
  return (
    <div className="mx-auto max-w-md text-center">
      <h1 className="text-xl font-semibold text-[var(--color-apple-text)]">Lapa nav atrasta</h1>
      <p className="mt-2 text-sm text-[var(--color-provin-muted)]">Šī admin adrese neeksistē vai vairs nav pieejama.</p>
      <Link
        href="/admin/dashboard"
        className="mt-6 inline-block text-sm font-medium text-[var(--color-provin-accent)] hover:underline"
      >
        Atpakaļ uz sarakstu
      </Link>
    </div>
  );
}