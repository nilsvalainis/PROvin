"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import {
  adminLoginRedirectTarget,
  LISTING_PEEK_ADMIN_HOME,
  safeAdminRelativeBack,
} from "@/lib/admin-server-action-gate";
import { getAdminSession } from "@/lib/admin-auth";
import { isValidOrderEmail, isValidOrderPhone } from "@/lib/order-field-validation";
import { isSafeListingPeekId } from "@/lib/listing-peek-photos";
import { updateListingPeekContact, updateListingPeekStatus, type ListingPeekStatus } from "@/lib/listing-peek-store";

const STATUSES: ListingPeekStatus[] = ["new", "in_progress", "completed", "rejected"];

async function requireAdminSessionOrRedirect(intendedBack?: string | null): Promise<void> {
  if (await getAdminSession()) return;
  redirect(adminLoginRedirectTarget(intendedBack, LISTING_PEEK_ADMIN_HOME));
}

export async function setQuickEvalStatus(formData: FormData) {
  const backRaw = formData.get("back");
  const intendedBack = backRaw != null ? String(backRaw) : null;
  await requireAdminSessionOrRedirect(intendedBack);
  const id = String(formData.get("id") ?? "").trim();
  const status = String(formData.get("status") ?? "") as ListingPeekStatus;
  if (!isSafeListingPeekId(id) || !STATUSES.includes(status)) return;
  await updateListingPeekStatus(id, status);
  revalidatePath(LISTING_PEEK_ADMIN_HOME);
  if (backRaw) redirect(safeAdminRelativeBack(String(backRaw), LISTING_PEEK_ADMIN_HOME));
}

export async function saveQuickEvalContact(formData: FormData) {
  const back = safeAdminRelativeBack(
    formData.get("back") != null ? String(formData.get("back")) : null,
    LISTING_PEEK_ADMIN_HOME,
  );
  await requireAdminSessionOrRedirect(back);
  const id = String(formData.get("id") ?? "").trim();
  const email = String(formData.get("email") ?? "").trim();
  const phone = String(formData.get("phone") ?? "").trim();
  const sep = back.includes("?") ? "&" : "?";
  if (!isSafeListingPeekId(id) || !isValidOrderEmail(email) || (phone && !isValidOrderPhone(phone))) {
    redirect(`${back}${sep}contact=invalid`);
  }
  const updated = await updateListingPeekContact(id, { email, phone });
  if (!updated) redirect(`${back}${sep}contact=missing`);
  revalidatePath(LISTING_PEEK_ADMIN_HOME);
  redirect(`${back}${sep}contact=saved`);
}