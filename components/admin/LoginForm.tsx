"use client";

import { useState } from "react";
import { sanitizeOperatorMessage } from "@/lib/operator-action-feedback";

type Props = {
  /** Lokālai izstrādei: aizpilda laukus, ja nav .env */
  devPrefill?: { username: string; password: string } | null;
  /** Pēc veiksmīgas pierakstīšanās (validē serverī). */
  postLoginPath?: string;
  /** No uzaicinājuma saites (?email=), ja nav devPrefill. */
  emailPrefill?: string | null;
};

export function LoginForm({ devPrefill = null, postLoginPath = "/admin", emailPrefill = null }: Props) {
  const [username, setUsername] = useState(devPrefill?.username ?? emailPrefill ?? "");
  const [password, setPassword] = useState(devPrefill?.password ?? "");
  const [totp, setTotp] = useState("");
  const [challenge, setChallenge] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/admin/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username: username.trim(), password, totp, challenge }),
      });
      const data = (await res.json()) as {
        error?: string;
        totpRequired?: boolean;
        challenge?: string;
        redirect?: string;
      };
      if (!res.ok) {
        setError(sanitizeOperatorMessage(data.error, "Neizdevās pieteikties"));
        return;
      }
      if (data.totpRequired && data.challenge) {
        setChallenge(data.challenge);
        return;
      }
      if (data.redirect?.startsWith("/admin") && !data.redirect.startsWith("/admin/login")) {
        window.location.href = data.redirect;
        return;
      }
      window.location.href =
        postLoginPath.startsWith("/admin") && !postLoginPath.startsWith("/admin/login")
          ? postLoginPath
          : "/admin";
    } catch {
      setError("Tīkla kļūda");
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="space-y-5">
      <div>
        <label htmlFor="admin-username" className="mb-2 block text-sm font-medium text-[var(--color-apple-text)]">
          E-pasts vai lietotājvārds
        </label>
        <input
          id="admin-username"
          name="username"
          type="text"
          autoComplete="username"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          inputMode="email"
          value={username}
          onChange={(e) => setUsername(e.target.value)}
          className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-[16px] text-[var(--color-apple-text)] shadow-sm outline-none ring-0 transition focus:border-[var(--color-provin-accent)] focus:ring-2 focus:ring-[var(--color-provin-accent)]/25"
          required
        />
      </div>
      <div>
        <label htmlFor="admin-password" className="mb-2 block text-sm font-medium text-[var(--color-apple-text)]">
          Parole
        </label>
        <input
          id="admin-password"
          name="password"
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-[16px] text-[var(--color-apple-text)] shadow-sm outline-none ring-0 transition focus:border-[var(--color-provin-accent)] focus:ring-2 focus:ring-[var(--color-provin-accent)]/25"
          required
        />
      </div>
      {challenge ? (
        <div>
          <label htmlFor="admin-totp" className="mb-2 block text-sm font-medium text-[var(--color-apple-text)]">
            2FA kods
          </label>
          <input
            id="admin-totp"
            name="totp"
            inputMode="numeric"
            autoComplete="one-time-code"
            value={totp}
            onChange={(e) => setTotp(e.target.value)}
            className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-[16px] text-[var(--color-apple-text)] shadow-sm outline-none ring-0 transition focus:border-[var(--color-provin-accent)] focus:ring-2 focus:ring-[var(--color-provin-accent)]/25"
            required
          />
        </div>
      ) : null}
      {error ? (
        <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800" role="alert">
          {error}
        </p>
      ) : null}
      <button
        type="submit"
        disabled={loading}
        className="provin-btn w-full rounded-full px-6 py-3.5 text-[16px] font-medium disabled:opacity-60"
      >
        {loading ? "Pārbauda…" : "Pieteikties"}
      </button>
    </form>
  );
}
