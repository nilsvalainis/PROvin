import { resolveActiveB2bPartner } from "@/lib/b2b-partner-auth";
import { readB2bWallet } from "@/lib/b2b-wallet-store";
import { buildB2bWalletView } from "@/lib/b2b-wallet-view";
import { noStoreJson } from "@/lib/http-private-cache";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const partner = await resolveActiveB2bPartner();
  if (!partner) return noStoreJson({ error: "unauthorized" }, 401);
  const wallet = await readB2bWallet(partner.id);
  return noStoreJson({
    wallet: buildB2bWalletView(wallet, partner.walletPrices, 50, partner.walletHiddenProducts),
  });
}