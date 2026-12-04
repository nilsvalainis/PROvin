/**
 * Modāļu/paneļu augstumi: vispirms vh, tad dvh kur pārlūks atbalsta (iOS adresejosla).
 * Izmanto Tailwind `supports-[height:100dvh]` variantu.
 */

export const ADMIN_MODAL_MAX_H_90 =
  "max-h-[90vh] supports-[height:100dvh]:max-h-[min(90dvh,90vh)]";

export const ADMIN_MODAL_MAX_H_85_720 =
  "max-h-[min(85vh,720px)] supports-[height:100dvh]:max-h-[min(85dvh,720px)]";

export const ADMIN_MODAL_MAX_H_92_720 =
  "max-h-[min(92vh,720px)] supports-[height:100dvh]:max-h-[min(92dvh,720px)]";

export const ADMIN_PANEL_MAX_H_88_960 =
  "max-h-[min(88vh,960px)] supports-[height:100dvh]:max-h-[min(88dvh,960px)]";

export const ADMIN_COPILOT_PANEL_H =
  "h-[min(38.75rem,calc(100vh-5rem))] supports-[height:100dvh]:h-[min(38.75rem,calc(100dvh-5rem))]";

export const ADMIN_DRAWER_MAX_H_88_44 =
  "max-h-[min(88vh,44rem)] supports-[height:100dvh]:max-h-[min(88dvh,44rem)]";