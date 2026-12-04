/** Vai nomests fails ir workspace konteinera iekšpusē (bez atvērt pārlūka failu). */
export function shouldBlockWorkspaceFileDrop(
  root: { contains(child: unknown): boolean },
  target: unknown,
): boolean {
  if (target == null || typeof target !== "object") return false;
  return root.contains(target);
}

/**
 * Novērš pārlūka noklusējumu — atvērt nomesto failu jaunā cilnē (DND-011),
 * kamēr notikums notiek pasūtījuma workspace saknē.
 */
export function attachWorkspaceFileDropGuard(root: HTMLElement): () => void {
  const blockWindowDrop = (e: DragEvent) => {
    if (!shouldBlockWorkspaceFileDrop(root, e.target)) return;
    e.preventDefault();
  };
  window.addEventListener("dragover", blockWindowDrop);
  window.addEventListener("drop", blockWindowDrop);
  return () => {
    window.removeEventListener("dragover", blockWindowDrop);
    window.removeEventListener("drop", blockWindowDrop);
  };
}