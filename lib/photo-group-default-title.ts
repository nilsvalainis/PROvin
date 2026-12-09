import { rigaYmd } from "@/lib/riga-datetime";

/** Jaunas foto grupas noklusējuma virsraksts (admin + PDF). */
export function defaultArchivePhotoGroupTitle(now: Date = new Date()): string {
  return `Arhīva fotogrāfijas ${rigaYmd(now)}`;
}
