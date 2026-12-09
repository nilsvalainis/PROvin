/** Vilkšana / ielīmēšana portfolio zonā: tikai attēli (kā paste handleris). */

export const ADMIN_PORTFOLIO_PASTE_IMAGE_ONLY_HINT_LV = "Šeit var ielīmēt tikai attēlu.";

type FileLike = { type: string; name: string };

export function isAdminPortfolioImageFile(file: FileLike): boolean {
  const mime = (file.type || "").toLowerCase();
  if (mime.startsWith("image/")) return true;
  return /\.(jpe?g|png|gif|webp|heic|heif)$/i.test(file.name || "");
}

/** Failu izvēle (input accept): attēli un PDF. */
export function isAdminPortfolioPickerFile(file: FileLike): boolean {
  if (isAdminPortfolioImageFile(file)) return true;
  const mime = (file.type || "").toLowerCase();
  if (mime === "application/pdf") return true;
  return /\.pdf$/i.test(file.name || "");
}