"use server";

import { revalidatePath } from "next/cache";
import { getAdminSession } from "@/lib/admin-auth";
import { isValidOrderEmail, isValidOrderPhone } from "@/lib/order-field-validation";
import { updateListingPeekContact, updateListingPeekStatus, type ListingPeekStatus } from "@/lib/listing-peek-store";

const STATUSES: ListingPeekStatus[] = ["new", "in_progress", "completed", "rejected"];

export async function setQuickEvalStatus(formData: FormData): Promise<boolean> {
  if (!(await getAdminSession())) return false;
  const id = String(formData.get("id") ?? "");
  const status = String(formData.get("status") ?? "") as ListingPeekStatus;
  if (!id || !STATUSES.includes(status)) return false;
  const saved = await updateListingPeekStatus(id, status);
  revalidatePath("/admin/atras-vertesanas");
  return Boolean(saved);
}

export async function saveQuickEvalContact(formData: FormData): Promise<"saved" | "invalid" | "missing"> {
  if (!(await getAdminSession())) return "missing";
  const id = String(formData.get("id") ?? "").trim();
  const email = String(formData.get("email") ?? "").trim();
  const phone = String(formData.get("phone") ?? "").trim();
  if (!id || !isValidOrderEmail(email) || (phone && !isValidOrderPhone(phone))) return "invalid";
  const updated = await updateListingPeekContact(id, { email, phone });
  revalidatePath("/admin/atras-vertesanas");
  return updated ? "saved" : "missing";
}
