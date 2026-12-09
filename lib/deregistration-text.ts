/**
 * 09.12: avota (AutoDNA / carVertical) laikposma notikums «noņemšana no uzskaites» - teksts LV / EN / RU / DE.
 * Bez importiem (lieto arī `admin-source-blocks`, lai nebūtu ciklu).
 * «Noņemts no uzskaites» NAV eksports (Nila likums 09.12) - eksports tikai, ja avots to tieši saka.
 */
export const VENDOR_DEREGISTRATION_EVENT_RE =
  /noņem\p{L}*\s+no\s+(?:uzskaites|reģistra|satiksmes)|izslēg\p{L}*\s+no\s+reģistr|\bderegist|\bde-regist|remov\p{L}*\s+from\s+(?:the\s+)?(?:register|registry|registration|traffic)|снят\p{L}*\s+с\s+(?:учёт|учет|регистрац)|abmeld|außerbetrieb|\beksport|\bexport|\bizvest/iu;
