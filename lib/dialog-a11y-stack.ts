/**
 * Vienots Esc stack: aizver tikai augšējo dialogu.
 */

export type DialogA11yStackEntry = {
  id: symbol;
  tryEscape: () => boolean;
};

let stack: DialogA11yStackEntry[] = [];

export function dialogA11yStackDepth(): number {
  return stack.length;
}

export function dialogA11yStackTopId(): symbol | null {
  return stack[stack.length - 1]?.id ?? null;
}

export function pushDialogA11yStack(id: symbol, tryEscape: () => boolean): void {
  stack.push({ id, tryEscape });
}

export function popDialogA11yStack(id: symbol): void {
  const i = stack.findIndex((e) => e.id === id);
  if (i >= 0) stack.splice(i, 1);
}

/** `true`, ja kāds dialogs apstrādāja Esc. */
export function handleDialogA11yEscapeKey(): boolean {
  const top = stack[stack.length - 1];
  if (!top) return false;
  return top.tryEscape();
}

export function resetDialogA11yStackForTests(): void {
  stack = [];
}