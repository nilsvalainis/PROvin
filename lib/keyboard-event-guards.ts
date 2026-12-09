/**
 * Kopīgas pārbaudes globālajiem tastatūras handleriem (sk. docs/audits/keyboard-shortcuts.md).
 */

/** IME / dead-key secība: neaktivizēt globālo īsceļu. */
export function isKeyboardEventComposing(e: { isComposing?: boolean; keyCode?: number }): boolean {
  return Boolean(e.isComposing) || e.keyCode === 229;
}

/** Ilgi turēts taustiņš - izvairīties no dubultas saglabāšanas u.c. */
export function isKeyboardShortcutRepeat(e: { repeat?: boolean }): boolean {
  return Boolean(e.repeat);
}