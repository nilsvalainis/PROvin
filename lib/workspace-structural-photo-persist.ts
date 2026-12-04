/**
 * Strukturālas foto secības izmaiņas workspace: vispirms optimistisks UI, tad persist;
 * pie kļūmes atjauno iepriekšējo stāvokli (DND-003).
 */

export async function persistStructuralChangeWithRollback(args: {
  persistenceEnabled: boolean;
  apply: () => void;
  rollback: () => void;
  persist: () => Promise<boolean>;
}): Promise<boolean> {
  args.apply();
  if (!args.persistenceEnabled) return true;
  const ok = await args.persist();
  if (!ok) args.rollback();
  return ok;
}

export const PHOTO_GROUPS_ORDER_PERSIST_ERROR =
  "Neizdevās saglabāt foto secību serverī. Rādītā secība atjaunota.";