/** What the FTP and SFTP targets have in common, and the upload loop both use. */
import { fileBytes, safeRemotePath, type DeployPlan, type Manifest } from './plan';

export interface RemoteFiles {
  /** Writes the file under a temporary name and renames it, so visitors never see half a file. */
  put(path: string, content: Buffer): Promise<void>;
  /** Removes a file; a file that is already gone is fine. */
  remove(path: string): Promise<void>;
  close(): Promise<void>;
}

export type DeployErrorCode =
  | 'unreachable'
  | 'timeout'
  | 'auth'
  | 'tls'
  | 'hostkey'
  | 'folder'
  | 'permission'
  | 'quota'
  | 'vercel'
  | 'private-host'
  | 'failed';

/** A deploy failure with a code the platform turns into a message in the user's language. */
export class DeployError extends Error {
  constructor(
    readonly code: DeployErrorCode,
    message: string,
  ) {
    super(message);
  }
}

export interface SyncProgress {
  phase: 'upload' | 'remove';
  done: number;
  total: number;
  path: string;
}

export interface SyncOptions {
  onProgress?: (progress: SyncProgress) => void | Promise<void>;
  /**
   * Called after files are uploaded with the manifest of what is on the server now, so an interrupted deploy
   * resumes where it stopped instead of starting over.
   */
  onCheckpoint?: (manifest: Manifest) => void | Promise<void>;
  /** Stop (without error) once this time (ms since epoch) has passed; `complete` is then false. */
  deadline?: number;
  /** Starting manifest for checkpoints: what was on the server before. */
  previous?: Manifest | null;
}

export interface SyncResult {
  complete: boolean;
  uploaded: number;
  removed: number;
  manifest: Manifest;
}

const CHECKPOINT_EVERY = 25;

export async function syncFiles(remote: RemoteFiles, plan: DeployPlan, options: SyncOptions = {}): Promise<SyncResult> {
  const current: Manifest = { ...(options.previous ?? {}) };
  let uploaded = 0;
  const total = plan.upload.length;
  for (const file of plan.upload) {
    if (options.deadline && Date.now() > options.deadline) {
      await options.onCheckpoint?.(current);
      return { complete: false, uploaded, removed: 0, manifest: current };
    }
    await remote.put(safeRemotePath(file.path), fileBytes(file));
    current[file.path] = plan.manifest[file.path]!;
    uploaded += 1;
    await options.onProgress?.({ phase: 'upload', done: uploaded, total, path: file.path });
    if (uploaded % CHECKPOINT_EVERY === 0) await options.onCheckpoint?.(current);
  }
  let removed = 0;
  for (const path of plan.remove) {
    await remote.remove(safeRemotePath(path));
    delete current[path];
    removed += 1;
    await options.onProgress?.({ phase: 'remove', done: removed, total: plan.remove.length, path });
  }
  await options.onCheckpoint?.(plan.manifest);
  return { complete: true, uploaded, removed, manifest: plan.manifest };
}

export const joinRemote = (root: string, path: string) => `${root.replace(/\/+$/, '')}/${path}`.replace(/^\/\//, '/');

/** Network errors shared by both protocols. */
export function networkError(error: unknown): DeployError | null {
  const code = (error as { code?: string })?.code ?? '';
  const message = error instanceof Error ? error.message : String(error);
  if (['ECONNREFUSED', 'ENOTFOUND', 'EAI_AGAIN', 'EHOSTUNREACH', 'ENETUNREACH', 'ECONNRESET'].includes(code))
    return new DeployError('unreachable', message);
  if (code === 'ETIMEDOUT' || /timed? ?out/i.test(message)) return new DeployError('timeout', message);
  return null;
}
