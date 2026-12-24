import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import Script from "next/script";
import { RootHtml } from "@/components/RootHtml";
import "@/app/globals.css";
import { AdminBgJobsBanner } from "@/components/admin/AdminBgJobsBanner";
import { AdminSessionExpiredBanner } from "@/components/admin/AdminSessionExpiredBanner";
import { PROVIN_USERSCRIPT_GUARD_SNIPPET } from "@/lib/provin-userscript-presence";
import { ADMIN_VIEWPORT_HINT_SCRIPT } from "@/lib/admin-viewport-hint";
import "./admin-ios-theme.css";
import "./admin-motion.css";
import "./admin-pro-order-theme.css";
import "./admin-mobile.css";
import "./mobile/workspace-switch.css";
import "./mobile/pro-home.css";
import "./mobile/link-contrast.css";
import "./mobile/order-tones.css";
import "./mobile/menu-grid.css";
import "./mobile/glass.css";
import "./mobile/order-glass.css";
import "./mobile/order-colors.css";
import "./mobile/pro-today.css";
import "./admin-iriss-theme.css";
import "./iriss-tokens.css";
import "./mobile/pages-glass-2.css";
import "./admin-costs-theme.css";
import "./mobile/pages-glass.css";
import "./mobile/dark-contrast.css";

export const metadata: Metadata = {
  title: "Administrēšana | PROVIN",
  applicationName: "PROVIN",
  robots: { index: false, follow: false },
  manifest: "/admin/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    title: "PROVIN",
    statusBarStyle: "black-translucent",
  },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#F2F2F7" },
    { media: "(prefers-color-scheme: dark)", color: "#000000" },
  ],
  colorScheme: "light dark",
  width: "device-width",
  initialScale: 1,
  // Nils 04.11 (iOS 18): bez šī Safari pietuvina visu lapu, pieskaroties laukam ar burtiem < 16 px, un tā paliek
  // pietuvināta. iOS pirkstu tuvināšanu (pinch) tas neaizliedz - tikai automātisko tuvināšanu ievadei.
  maximumScale: 1,
  viewportFit: "cover",
};

export default function AdminRootLayout({ children }: { children: ReactNode }) {
  return (
    <RootHtml lang="lv">
      <Script
        id="provin-userscript-guard"
        strategy="beforeInteractive"
        dangerouslySetInnerHTML={{ __html: PROVIN_USERSCRIPT_GUARD_SNIPPET }}
      />
      {/* Loga platums serverim: nākamā lapa uzreiz telefona vai datora izkārtojumā (sk. lib/admin-viewport-hint.ts). */}
      <Script id="admin-viewport-hint" strategy="beforeInteractive" dangerouslySetInnerHTML={{ __html: ADMIN_VIEWPORT_HINT_SCRIPT }} />
      <div className="admin-ios-theme min-h-dvh bg-[var(--admin-ios-bg)]">
        {children}
        <AdminBgJobsBanner />
        <AdminSessionExpiredBanner />
      </div>
    </RootHtml>
  );
}
