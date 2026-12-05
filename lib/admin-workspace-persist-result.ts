/** Workspace persist API rezultāts (kopīgs klienta rindai un serializācijas rindai). */

export type PersistWorkspaceStateResult =
  | {
      ok: true;
      workspaceSavedAt: string;
      generation: number;
      durable: boolean;
      storageBackend: string;
      workspaceRevision: number;
      workspaceChecksum: string;
      writeLatencyMs?: number;
      verifyLatencyMs?: number;
    }
  | { ok: false; error: string; generation: number; currentRevision?: number };