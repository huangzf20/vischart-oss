import { authHeaders } from './apiAuth';
import type { CanvasDocument } from './canvasModel';
import type { ProjectType } from './projectCatalog';

/**
 * Client helpers for project share / plaza APIs.
 * Author: Mike
 */

export type ShareExpiresIn = '1d' | '7d' | '30d' | 'forever';

export type ProjectShareStatus = {
  enabled: boolean;
  token: string | null;
  url: string | null;
  expiresAt: string | null;
  expiresIn: ShareExpiresIn | null;
  sharedToPlaza: boolean;
  sharedToPlazaAt: string | null;
};

export type PublicSharePayload = {
  name: string;
  type: ProjectType;
  document: CanvasDocument;
  assetUrlMap: Record<string, string>;
};

async function readError(response: Response): Promise<string> {
  const payload = (await response.json().catch(() => ({}))) as { message?: string };
  return payload.message ?? 'Request failed.';
}

export async function fetchProjectShareStatus(
  projectId: string,
): Promise<ProjectShareStatus> {
  const response = await fetch(`/api/projects/${encodeURIComponent(projectId)}/share`, {
    headers: await authHeaders(),
  });
  if (!response.ok) {
    throw new Error(await readError(response));
  }
  return (await response.json()) as ProjectShareStatus;
}

export async function createOrUpdateProjectShare(
  projectId: string,
  expiresIn: ShareExpiresIn,
): Promise<{ token: string; url: string; expiresAt: string | null }> {
  const response = await fetch(`/api/projects/${encodeURIComponent(projectId)}/share`, {
    method: 'POST',
    headers: await authHeaders({ 'content-type': 'application/json' }),
    body: JSON.stringify({ expiresIn }),
  });
  if (!response.ok) {
    throw new Error(await readError(response));
  }
  return (await response.json()) as {
    token: string;
    url: string;
    expiresAt: string | null;
  };
}

export async function clearProjectShareClient(projectId: string): Promise<void> {
  const response = await fetch(`/api/projects/${encodeURIComponent(projectId)}/share`, {
    method: 'DELETE',
    headers: await authHeaders(),
  });
  if (!response.ok) {
    throw new Error(await readError(response));
  }
}

export async function setProjectPlazaShared(
  projectId: string,
  shared: boolean,
): Promise<{ sharedToPlaza: boolean; sharedToPlazaAt: string | null }> {
  const response = await fetch(`/api/projects/${encodeURIComponent(projectId)}/plaza`, {
    method: 'POST',
    headers: await authHeaders({ 'content-type': 'application/json' }),
    body: JSON.stringify({ shared }),
  });
  if (!response.ok) {
    throw new Error(await readError(response));
  }
  return (await response.json()) as {
    sharedToPlaza: boolean;
    sharedToPlazaAt: string | null;
  };
}

export async function fetchPublicShare(token: string): Promise<PublicSharePayload> {
  const response = await fetch(`/api/share/${encodeURIComponent(token)}`);
  if (!response.ok) {
    throw new Error(await readError(response));
  }
  return (await response.json()) as PublicSharePayload;
}
