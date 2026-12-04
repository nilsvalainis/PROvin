import Link from "next/link";
import { B2B_DEMO_APP_PREFIX } from "@/lib/b2b-demo-host";

export default function B2bDemoNotFound() {
  return (
    <div className="flex min-h-dvh items-center justify-center bg-[#f5f5f7] px-4 py-12">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
        <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#F26522]">IRISS B2B</p>
        <h1 className="mt-2 text-xl font-semibold text-slate-900">Lapa nav atrasta</h1>
        <p className="mt-2 text-sm text-slate-500">
          Iespējams, pasūtījums nav atrasts vai adrese ir nepareiza demo vidē.
        </p>
        <Link
          href={`${B2B_DEMO_APP_PREFIX}/pasutijumi`}
          className="mt-6 inline-flex h-10 min-h-10 items-center justify-center rounded-full bg-[#F26522] px-4 text-[13px] font-semibold text-white no-underline"
        >
          Atpakaļ uz pasūtījumiem
        </Link>
      </div>
    </div>
  );
}