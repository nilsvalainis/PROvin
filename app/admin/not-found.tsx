import Link from "next/link";

/** Agrāk Next noklusējums angliski («This page could not be found») bez izejas - strupceļš telefonā. */
export default function AdminNotFound() {
  return (
    <div className="mx-auto flex min-h-[60vh] max-w-sm flex-col items-center justify-center gap-4 px-6 text-center">
      <h1 className="text-[18px] font-semibold">Ieraksts vai lapa nav atrasta</h1>
      <p className="text-[14px]">Iespējams, ieraksts ir dzēsts vai saite ir novecojusi.</p>
      <Link href="/admin" className="inline-flex min-h-11 items-center text-[15px] font-semibold underline">
        Uz sākumu
      </Link>
    </div>
  );
}
