import Link from "next/link";
import { redirect } from "next/navigation";
import { LoginForm } from "@/components/admin/LoginForm";
import { LoginEmailQueryCleanup } from "@/components/admin/LoginEmailQueryCleanup";
import { resolveLoginEmailPrefill } from "@/lib/admin-login-prefill";
import {
  adminAuthConfigured,
  adminAuthMissingReason,
  adminUsesLocalDevDefaults,
  getAdminSession,
  getDevLoginPrefill,
} from "@/lib/admin-auth";
import { resolveAdminGoogleConfig } from "@/lib/admin-google-oidc";
import { getRequestOrigin } from "@/lib/request-origin";
import { getStaffSession } from "@/lib/staff-auth";
import { staffHomePath } from "@/lib/staff-roles";

export const dynamic = "force-dynamic";

type LoginPageProps = { searchParams: Promise<{ next?: string; google_error?: string; email?: string }> };

function resolvePostLoginPath(nextParam: string | undefined): string {
  const raw = typeof nextParam === "string" ? nextParam.trim() : "";
  if (raw.startsWith("/admin") && !raw.startsWith("/admin/login")) return raw;
  return "/admin";
}

export default async function AdminLoginPage({ searchParams }: LoginPageProps) {
  const sp = await searchParams;
  const postLoginPath = resolvePostLoginPath(sp.next);

  const session = await getAdminSession();
  if (session) {
    redirect(postLoginPath);
  }
  const staff = await getStaffSession();
  if (staff) {
    redirect(staffHomePath(staff.user.sections));
  }

  const configured = adminAuthConfigured();
  const missingHint = adminAuthMissingReason();
  const devDefaults = adminUsesLocalDevDefaults();
  const devPrefill = getDevLoginPrefill();
  const origin = await getRequestOrigin();
  const adminLoginUrl = `${origin}/admin/login`;
  const isDev = process.env.NODE_ENV === "development";
  // Karogs ADMIN_GOOGLE_LOGIN_ENABLED=1 + OAuth vide; citādi lapa paliek nemainīta.
  const googleLoginHref = resolveAdminGoogleConfig()
    ? `/api/admin/login/google?next=${encodeURIComponent(postLoginPath)}`
    : null;

  return (
    <div className="flex min-h-dvh flex-col items-center justify-center bg-[var(--color-provin-surface)] px-4 py-12">
      <div className="w-full max-w-md rounded-2xl border border-slate-200/70 bg-white p-8 shadow-[0_8px_40px_rgba(15,23,42,0.07),0_1px_0_rgba(15,23,42,0.04)]">
        <header className="mb-6 text-center">
          <p className="text-xs font-medium uppercase tracking-wide text-[var(--color-provin-muted)]">
            PROVIN
          </p>
          <h1 className="mt-1 text-2xl font-semibold text-[var(--color-apple-text)]">
            Administrēšana
          </h1>
          <p className="mt-2 text-sm text-[var(--color-provin-muted)]">
            {configured
              ? devDefaults
                ? "Lokālā izstrāde: ADMIN_* nav nepieciešami - vari uzreiz pieteikties (lauki aizpildīti)."
                : "Ievadi lietotājvārdu un paroli, lai skatītu pasūtījumus."
              : "Piekļuve pasūtījumu panelim ir iespējama pēc administratora vides iestatīšanas."}
          </p>
        </header>

        {!configured ? (
          <div className="space-y-4">
            <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-950">
              <p className="font-semibold tracking-tight">Vide nav gatava</p>
              {missingHint ? (
                <p className="mt-2 rounded-lg border border-amber-300/80 bg-amber-100/50 px-2.5 py-2 text-[13px] font-medium leading-snug text-amber-950">
                  {missingHint}
                </p>
              ) : null}
              <p className="mt-2 leading-relaxed text-amber-950/95">
                Servera vidē jānorāda administratora parametri (kopēj no{" "}
                <code className="rounded bg-amber-100/90 px-1.5 py-0.5 font-mono text-[13px]">
                  .env.example
                </code>
                ):
              </p>
              <ul className="mt-3 list-disc space-y-1.5 pl-5 text-amber-950/95">
                <li>
                  <code className="rounded bg-amber-100/90 px-1 font-mono text-[13px]">ADMIN_SECRET</code> - vismaz
                  16 rakstzīmes (nejauša virkne)
                </li>
                <li>
                  <code className="rounded bg-amber-100/90 px-1 font-mono text-[13px]">ADMIN_USERNAME</code>
                </li>
                <li>
                  <code className="rounded bg-amber-100/90 px-1 font-mono text-[13px]">ADMIN_PASSWORD</code>
                </li>
              </ul>
              <p className="mt-3 text-xs leading-relaxed text-amber-900/85">
                Pēc izmaiņām .env - restartē{" "}
                <code className="rounded bg-amber-100/80 px-1 font-mono">npm run dev</code> vai veic jaunu deploy
                (Vercel).
              </p>
            </div>

            {isDev ? (
              <div className="rounded-lg border border-slate-200/90 bg-slate-50/90 px-3 py-2.5 text-left text-xs leading-relaxed text-[var(--color-provin-muted)]">
                <p className="font-medium text-[var(--color-apple-text)]">Pareizā adrese šajā sesijā</p>
                <a
                  href={adminLoginUrl}
                  className="mt-1 block break-all text-[var(--color-provin-accent)] underline decoration-[var(--color-provin-accent)]/40 underline-offset-2"
                >
                  {adminLoginUrl}
                </a>
                <p className="mt-2 text-[11px] leading-relaxed">
                  Izmanto pilnu adresi ar <code className="rounded bg-slate-200/80 px-1">http://</code> un portu, ko
                  rāda terminālis pēc <code className="rounded bg-slate-200/80 px-1">npm run dev</code> (ja 3000 ir
                  aizņemts - bieži 3001, 3010 utt.).
                </p>
              </div>
            ) : null}
          </div>
        ) : (
          <div className="space-y-6">
            {devDefaults ? (
              <div className="rounded-lg border border-[var(--color-provin-accent)]/25 bg-[var(--color-provin-accent-soft)]/90 px-3 py-2.5 text-left text-xs leading-relaxed text-[var(--color-apple-text)]">
                <p className="font-medium text-[var(--color-provin-accent)]">Tikai lokāli (npm run dev)</p>
                <p className="mt-1 text-[var(--color-provin-muted)]">
                  Noklusējums: lietotājvārds <code className="rounded bg-white/80 px-1 font-mono">admin</code>, parole{" "}
                  <code className="rounded bg-white/80 px-1 font-mono">provin-local-dev</code>. Produkcijā (Vercel)
                  obligāti iestatiet <code className="font-mono">ADMIN_SECRET</code>,{" "}
                  <code className="font-mono">ADMIN_USERNAME</code>, <code className="font-mono">ADMIN_PASSWORD</code>.
                </p>
              </div>
            ) : null}
            {isDev ? (
              <div className="rounded-lg border border-slate-200/90 bg-slate-50/90 px-3 py-2.5 text-left text-xs leading-relaxed text-[var(--color-provin-muted)]">
                <p className="font-medium text-[var(--color-apple-text)]">Šīs sesijas pieteikšanās URL</p>
                <a
                  href={adminLoginUrl}
                  className="mt-1 block break-all text-[var(--color-provin-accent)] underline decoration-[var(--color-provin-accent)]/40 underline-offset-2"
                >
                  {adminLoginUrl}
                </a>
                <p className="mt-2 text-[11px] leading-relaxed">
                  Lokāli: ja ports nav 3000, izmanto to, ko izdrukā <code className="rounded bg-slate-200/80 px-1">npm run dev</code>.
                </p>
              </div>
            ) : null}
            <LoginEmailQueryCleanup active={!devPrefill && Boolean(resolveLoginEmailPrefill(sp.email))} />
            <LoginForm
              devPrefill={devPrefill}
              postLoginPath={postLoginPath}
              emailPrefill={devPrefill ? null : resolveLoginEmailPrefill(sp.email)}
            />
            {googleLoginHref ? (
              <div className="space-y-2">
                {sp.google_error ? (
                  <p className="text-center text-sm text-red-700" role="alert">
                    Google pieteikšanās neizdevās.
                  </p>
                ) : null}
                <a
                  href={googleLoginHref}
                  className="block w-full rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-center text-sm font-medium text-[var(--color-apple-text)] hover:bg-slate-50"
                >
                  Sign in with Google
                </a>
              </div>
            ) : null}
          </div>
        )}

        <p className="mt-8 text-center text-sm text-[var(--color-provin-muted)]">
          <Link href="/" className="text-[var(--color-provin-accent)] hover:underline">
            Atpakaļ uz sākumlapu
          </Link>
          {" · "}
          <Link href="/en" className="hover:underline">
            EN
          </Link>
        </p>
      </div>
    </div>
  );
}
