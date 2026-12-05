/**
 * Vairāku foto id dzēšana ar Promise.allSettled - atgriež faktisko iznākumu.
 */
export type AdminPhotoBatchDeleteResult = {
  requested: number;
  deleted: number;
  failedIds: string[];
};

export async function deleteAdminPhotosBatch(
  ids: readonly string[],
  deleteOne: (id: string) => Promise<void>,
): Promise<AdminPhotoBatchDeleteResult> {
  const unique = [...new Set(ids.map((id) => id.trim()).filter(Boolean))];
  if (unique.length === 0) {
    return { requested: 0, deleted: 0, failedIds: [] };
  }
  const settled = await Promise.allSettled(unique.map((id) => deleteOne(id)));
  const failedIds: string[] = [];
  let deleted = 0;
  for (let i = 0; i < settled.length; i++) {
    if (settled[i]!.status === "fulfilled") deleted += 1;
    else failedIds.push(unique[i]!);
  }
  return { requested: unique.length, deleted, failedIds };
}