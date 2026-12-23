import Link from "next/link";
import { B2B_DEMO_APP_PREFIX } from "@/lib/b2b-demo-host";

/** Agrāk Next noklusējums angliski («This page could not be found») bez izejas. */
export default function B2bDemoNotFound() {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-4 bg-[#f5f5f7] px-6 text-center text-[#1d1d1f]">
      <h1 className="text-xl font-semibold">Ieraksts vai lapa nav atrasta</h1>
      <Link href={`${B2B_DEMO_APP_PREFIX}/pasutijumi`} className="inline-flex min-h-11 items-center text-sm font-semibold underline">
        Uz pasūtījumiem
      </Link>
    </div>
  );
}
