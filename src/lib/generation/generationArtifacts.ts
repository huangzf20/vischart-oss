/**
 * Persist / load temporary generation artifacts (blueprints, drafts) under
 * generation-artifacts. Steps pass storage paths, never base64.
 * Author: Mike
 */
import {
  CANVAS_DOCUMENTS_BUCKET,
  GENERATION_ARTIFACTS_BUCKET,
  getSupabaseAdmin,
} from '../../../api/_lib/supabaseAdmin';
import {
  buildGenerationBlueprintPath,
  buildGenerationDraftPath,
  buildGenerationInputPath,
  buildGenerationJobPrefix,
  deserializeGenerateInput,
} from './workflowPayload';
import type { GenerateInput } from './types';

export function generationInputReadBuckets(allowLegacyFallback = false): string[] {
  return allowLegacyFallback
    ? [GENERATION_ARTIFACTS_BUCKET, CANVAS_DOCUMENTS_BUCKET]
    : [GENERATION_ARTIFACTS_BUCKET];
}

export function isStorageObjectMissing(error: unknown): boolean {
  if (!error) {
    return true;
  }
  if (typeof error !== 'object') {
    return false;
  }
  const details = error as Record<string, unknown>;
  const status = Number(details.statusCode ?? details.status);
  const code = String(details.code ?? details.error ?? '').toLowerCase();
  return (
    status === 404 ||
    code === '404' ||
    code === 'not_found' ||
    code === 'nosuchkey' ||
    code === 'objectnotfound'
  );
}

export async function findFirstValidGenerationInput(params: {
  download: (
    bucket: string,
    path: string,
  ) => Promise<{ data: Blob | null; error: unknown }>;
  jobIds: string[];
  userId: string;
}): Promise<{
  bucket: string;
  input: GenerateInput;
  jobId: string;
  payload: string;
} | null> {
  for (const jobId of params.jobIds) {
    const path = buildGenerationInputPath(params.userId, jobId);
    const current = await params.download(GENERATION_ARTIFACTS_BUCKET, path);
    if (current.data && !current.error) {
      const payload = await current.data.text();
      try {
        return {
          bucket: GENERATION_ARTIFACTS_BUCKET,
          input: deserializeGenerateInput(payload),
          jobId,
          payload,
        };
      } catch {
        continue;
      }
    }
    if (!isStorageObjectMissing(current.error)) {
      throw new Error('Could not load original compose input.');
    }

    const legacy = await params.download(CANVAS_DOCUMENTS_BUCKET, path);
    if (legacy.data && !legacy.error) {
      const payload = await legacy.data.text();
      try {
        return {
          bucket: CANVAS_DOCUMENTS_BUCKET,
          input: deserializeGenerateInput(payload),
          jobId,
          payload,
        };
      } catch {
        continue;
      }
    }
    if (!isStorageObjectMissing(legacy.error)) {
      throw new Error('Could not load original compose input.');
    }
  }
  return null;
}

export async function uploadGenerationBytes(params: {
  bytes: Buffer;
  contentType: string;
  path: string;
}): Promise<void> {
  const admin = getSupabaseAdmin();
  const { error } = await admin.storage
    .from(GENERATION_ARTIFACTS_BUCKET)
    .upload(params.path, params.bytes, {
      contentType: params.contentType,
      upsert: true,
    });
  if (error) {
    throw new Error(`Failed to upload generation artifact: ${error.message}`);
  }
}

export async function downloadGenerationBytes(path: string): Promise<{
  bytes: Buffer;
  contentType: string;
}> {
  const admin = getSupabaseAdmin();
  const { data, error } = await admin.storage.from(GENERATION_ARTIFACTS_BUCKET).download(path);
  if (error || !data) {
    throw new Error(`Failed to download generation artifact: ${error?.message ?? 'missing'}`);
  }
  return {
    bytes: Buffer.from(await data.arrayBuffer()),
    contentType: data.type || 'application/octet-stream',
  };
}

export async function generationArtifactExists(path: string): Promise<boolean> {
  const admin = getSupabaseAdmin();
  const parent = path.includes('/') ? path.slice(0, path.lastIndexOf('/')) : '';
  const name = path.includes('/') ? path.slice(path.lastIndexOf('/') + 1) : path;
  const { data, error } = await admin.storage.from(GENERATION_ARTIFACTS_BUCKET).list(parent, {
    search: name,
    limit: 20,
  });
  if (error) {
    throw new Error(`Failed to check generation artifact: ${error.message}`);
  }
  if (!data) {
    throw new Error('Failed to check generation artifact: missing list response');
  }
  return data.some((entry) => entry.name === name);
}

export async function removeGenerationJobArtifacts(
  userId: string,
  jobId: string,
  options?: { keepInput?: boolean },
): Promise<void> {
  const admin = getSupabaseAdmin();
  const prefix = buildGenerationJobPrefix(userId, jobId);
  const { data: root, error } = await admin.storage
    .from(GENERATION_ARTIFACTS_BUCKET)
    .list(prefix.slice(0, -1), {
      limit: 100,
    });
  if (error || !root) {
    return;
  }

  const paths: string[] = [];
  for (const entry of root) {
    if (entry.id === null) {
      // folder — list children
      const folder = `${prefix}${entry.name}`;
      const { data: children } = await admin.storage
        .from(GENERATION_ARTIFACTS_BUCKET)
        .list(folder, {
          limit: 100,
        });
      for (const child of children ?? []) {
        if (child.name) {
          paths.push(`${folder}/${child.name}`);
        }
      }
    } else if (entry.name) {
      if (options?.keepInput && entry.name === 'input.json') {
        continue;
      }
      paths.push(`${prefix}${entry.name}`);
    }
  }

  if (paths.length > 0) {
    await admin.storage.from(GENERATION_ARTIFACTS_BUCKET).remove(paths);
  }
}

export { buildGenerationBlueprintPath, buildGenerationDraftPath };
