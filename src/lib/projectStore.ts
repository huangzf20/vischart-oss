import type { BrandSelection } from './brandModel';
import { brandSelectionColumns, parseBrandSelection } from './brandSelection';
import type { CanvasDocument, LegacyCanvasDocument } from './canvasModel';
import { normalizeCanvasDocument } from './canvasModel';
import {
  DEFAULT_PROJECT_ACCENT,
  isProjectType,
  type ProjectSource,
  type ProjectStatus,
  type ProjectThumbnail,
  type ProjectType,
  type WorkspaceProject,
} from './projectCatalog';
import { projectTypeFromDocument } from './projectTypeFromArtboard';
import { supabase } from './supabase';

export const CANVAS_DOCUMENTS_BUCKET = 'canvas-documents';
export const DEFAULT_PROJECTS_PAGE_SIZE = 12;

type ProjectRow = {
  accent: string;
  brand_id: string | null;
  brand_kind: 'custom' | 'preset' | null;
  created_at: string;
  document_path: string | null;
  edited_at: string;
  id: string;
  name: string;
  page_count: number | null;
  preview_path: string | null;
  source: ProjectSource;
  status: ProjectStatus;
  thumbnail: ProjectThumbnail;
  type: ProjectType;
  user_id: string;
};

const PROJECT_SELECT =
  'id, user_id, name, type, status, source, accent, thumbnail, document_path, preview_path, page_count, brand_kind, brand_id, created_at, edited_at';

const PREVIEW_SIGNED_URL_TTL_SEC = 60 * 60;

function formatEditedAt(iso: string): string {
  const time = Date.parse(iso);
  if (Number.isNaN(time)) {
    return 'Edited recently';
  }

  const deltaMs = Date.now() - time;
  const minutes = Math.floor(deltaMs / 60_000);
  if (minutes < 1) {
    return 'Edited just now';
  }
  if (minutes < 60) {
    return `Edited ${minutes} minute${minutes === 1 ? '' : 's'} ago`;
  }
  const hours = Math.floor(minutes / 60);
  if (hours < 24) {
    return `Edited ${hours} hour${hours === 1 ? '' : 's'} ago`;
  }
  const days = Math.floor(hours / 24);
  if (days === 1) {
    return 'Edited yesterday';
  }
  if (days < 7) {
    return `Edited ${days} days ago`;
  }
  return `Edited ${new Date(time).toLocaleDateString()}`;
}

export function pageCountFromDocument(document: CanvasDocument): number {
  return Math.max(1, document.slides.length);
}

export function duplicateProjectName(name: string): string {
  return `${name.trim() || 'Untitled'} (Copy)`;
}

export function clampListPage(input: {
  page: number;
  pageSize: number;
  totalAfter: number;
}): number {
  const { page, pageSize, totalAfter } = input;
  if (totalAfter <= 0) {
    return 1;
  }
  const maxPage = Math.max(1, Math.ceil(totalAfter / pageSize));
  return Math.min(Math.max(1, page), maxPage);
}

export function mapProjectRow(row: ProjectRow): WorkspaceProject {
  const rawType = String(row.type) === 'deck' ? 'presentation' : row.type;
  return {
    accent: row.accent || DEFAULT_PROJECT_ACCENT,
    brandSelection: parseBrandSelection(row.brand_kind, row.brand_id),
    documentPath: row.document_path,
    editedAt: formatEditedAt(row.edited_at),
    editedAtIso: row.edited_at,
    id: row.id,
    name: row.name,
    pageCount: Math.max(1, Number(row.page_count ?? 1) || 1),
    previewPath: row.preview_path,
    source: row.source,
    status: row.status,
    thumbnail: row.thumbnail,
    type: isProjectType(rawType) ? rawType : 'others',
  };
}

export function canvasDocumentPath(userId: string, projectId: string): string {
  return `${userId}/${projectId}.json`;
}

export function canvasPreviewPath(userId: string, projectId: string): string {
  return `${userId}/${projectId}.preview.jpg`;
}

async function attachPreviewUrls(
  items: WorkspaceProject[],
): Promise<WorkspaceProject[]> {
  if (!supabase || items.length === 0) {
    return items;
  }

  const paths = [
    ...new Set(
      items
        .map((item) => item.previewPath)
        .filter((path): path is string => Boolean(path)),
    ),
  ];
  if (paths.length === 0) {
    return items;
  }

  const { data, error } = await supabase.storage
    .from(CANVAS_DOCUMENTS_BUCKET)
    .createSignedUrls(paths, PREVIEW_SIGNED_URL_TTL_SEC);

  if (error || !data) {
    console.error('[projectStore] Failed to sign preview URLs', { error });
    return items;
  }

  const urlByPath = new Map<string, string>();
  for (const entry of data) {
    if (entry.path && entry.signedUrl) {
      urlByPath.set(entry.path, entry.signedUrl);
    }
  }

  return items.map((item) => {
    if (!item.previewPath) {
      return item;
    }
    const previewUrl = urlByPath.get(item.previewPath);
    return previewUrl ? { ...item, previewUrl } : item;
  });
}

export type ListProjectsParams = {
  page?: number;
  pageSize?: number;
  query?: string;
};

export type ListProjectsResult = {
  items: WorkspaceProject[];
  page: number;
  pageSize: number;
  total: number;
};

export async function listProjects(
  params: ListProjectsParams = {},
): Promise<ListProjectsResult> {
  const page = Math.max(1, params.page ?? 1);
  const pageSize = Math.max(1, params.pageSize ?? DEFAULT_PROJECTS_PAGE_SIZE);
  const query = params.query?.trim() ?? '';

  if (!supabase) {
    return { items: [], page, pageSize, total: 0 };
  }

  const from = (page - 1) * pageSize;
  const to = from + pageSize - 1;

  let request = supabase
    .from('projects')
    .select(PROJECT_SELECT, { count: 'exact' })
    .neq('status', 'trashed')
    .order('edited_at', { ascending: false })
    .range(from, to);

  if (query) {
    request = request.ilike('name', `%${query}%`);
  }

  const { count, data, error } = await request;

  if (error) {
    console.error('[projectStore] Failed to list projects', { error, query, page });
    throw error;
  }

  return {
    items: await attachPreviewUrls(
      ((data as ProjectRow[] | null) ?? []).map(mapProjectRow),
    ),
    page,
    pageSize,
    total: count ?? 0,
  };
}

export async function getProject(projectId: string): Promise<WorkspaceProject | null> {
  if (!supabase) {
    return null;
  }

  const { data, error } = await supabase
    .from('projects')
    .select(PROJECT_SELECT)
    .eq('id', projectId)
    .maybeSingle();

  if (error) {
    console.error('[projectStore] Failed to get project', { projectId, error });
    return null;
  }

  return data ? mapProjectRow(data as ProjectRow) : null;
}

export type PersistProjectInput = {
  accent?: string;
  /** Omit to leave the bound brand unchanged; pass null to clear. */
  brandSelection?: BrandSelection | null;
  document?: CanvasDocument;
  name: string;
  pageCount?: number;
  source: ProjectSource;
  status?: ProjectStatus;
  thumbnail?: ProjectThumbnail;
  type: ProjectType;
  /** When set, update an existing row instead of inserting. */
  id?: string;
};

export async function persistProject(
  userId: string,
  input: PersistProjectInput,
): Promise<WorkspaceProject> {
  if (!supabase) {
    throw new Error('Supabase is not configured.');
  }

  const projectId = input.id ?? crypto.randomUUID();
  let documentPath: string | null = null;
  const pageCount =
    input.pageCount ??
    (input.document ? pageCountFromDocument(input.document) : 1);

  if (input.document) {
    documentPath = canvasDocumentPath(userId, projectId);
    const { error: uploadError } = await supabase.storage
      .from(CANVAS_DOCUMENTS_BUCKET)
      .upload(documentPath, JSON.stringify(input.document), {
        contentType: 'application/json',
        upsert: true,
      });

    if (uploadError) {
      console.error('[projectStore] Failed to upload canvas document', {
        projectId,
        uploadError,
      });
      throw uploadError;
    }
  }

  const derivedType = input.document
    ? projectTypeFromDocument(input.document)
    : input.type;
  const type = isProjectType(derivedType) ? derivedType : input.type;

  const row = {
    id: projectId,
    user_id: userId,
    name: input.name,
    type,
    status: input.status ?? 'draft',
    source: input.source,
    accent: input.accent ?? DEFAULT_PROJECT_ACCENT,
    thumbnail: input.thumbnail ?? (type === 'presentation' ? 'deck' : 'market'),
    page_count: pageCount,
    ...(documentPath ? { document_path: documentPath } : {}),
    ...(input.brandSelection !== undefined
      ? brandSelectionColumns(input.brandSelection)
      : {}),
  };

  const { data, error } = await supabase
    .from('projects')
    .upsert(row, { onConflict: 'id' })
    .select(PROJECT_SELECT)
    .single();

  if (error || !data) {
    console.error('[projectStore] Failed to persist project', { projectId, error });
    throw error ?? new Error('Failed to persist project.');
  }

  return mapProjectRow(data as ProjectRow);
}

export async function trashProject(projectId: string): Promise<void> {
  if (!supabase) {
    throw new Error('Supabase is not configured.');
  }

  const { error } = await supabase
    .from('projects')
    .update({ status: 'trashed' })
    .eq('id', projectId);

  if (error) {
    console.error('[projectStore] Failed to trash project', { projectId, error });
    throw error;
  }
}

/**
 * Duplicate a project by copying storage server-side (no download/re-upload)
 * and inserting a new projects row.
 */
export async function duplicateProject(
  userId: string,
  source: WorkspaceProject,
): Promise<WorkspaceProject> {
  if (!supabase) {
    throw new Error('Supabase is not configured.');
  }

  if (source.status === 'failed' || source.status === 'generating') {
    throw new Error('This project cannot be copied until generation finishes.');
  }

  const projectId = crypto.randomUUID();
  let documentPath: string | null = null;
  let previewPath: string | null = null;

  if (source.documentPath) {
    documentPath = canvasDocumentPath(userId, projectId);
    const { error: copyError } = await supabase.storage
      .from(CANVAS_DOCUMENTS_BUCKET)
      .copy(source.documentPath, documentPath);

    if (copyError) {
      console.error('[projectStore] Failed to copy canvas document', {
        from: source.documentPath,
        to: documentPath,
        copyError,
      });
      throw copyError;
    }
  }

  if (source.previewPath) {
    previewPath = canvasPreviewPath(userId, projectId);
    const { error: previewCopyError } = await supabase.storage
      .from(CANVAS_DOCUMENTS_BUCKET)
      .copy(source.previewPath, previewPath);

    if (previewCopyError) {
      console.error('[projectStore] Failed to copy project preview', {
        from: source.previewPath,
        to: previewPath,
        previewCopyError,
      });
      // Preview is optional; keep going without it.
      previewPath = null;
    }
  }

  const { data, error } = await supabase
    .from('projects')
    .insert({
      id: projectId,
      user_id: userId,
      name: duplicateProjectName(source.name),
      type: source.type,
      status: source.status,
      source: source.source,
      accent: source.accent,
      thumbnail: source.thumbnail,
      page_count: source.pageCount,
      document_path: documentPath,
      preview_path: previewPath,
      ...brandSelectionColumns(source.brandSelection ?? null),
    })
    .select(PROJECT_SELECT)
    .single();

  if (error || !data) {
    console.error('[projectStore] Failed to insert duplicated project', {
      projectId,
      error,
    });
    throw error ?? new Error('Failed to duplicate project.');
  }

  const [withUrl] = await attachPreviewUrls([mapProjectRow(data as ProjectRow)]);
  return withUrl;
}

export async function updateProjectBrand(
  projectId: string,
  selection: BrandSelection | null,
): Promise<WorkspaceProject> {
  if (!supabase) {
    throw new Error('Supabase is not configured.');
  }

  const { data, error } = await supabase
    .from('projects')
    .update(brandSelectionColumns(selection))
    .eq('id', projectId)
    .select(PROJECT_SELECT)
    .single();

  if (error || !data) {
    console.error('[projectStore] Failed to update project brand', {
      projectId,
      error,
    });
    throw error ?? new Error('Failed to update project brand.');
  }

  return mapProjectRow(data as ProjectRow);
}

export async function loadRemoteCanvasDocument(
  documentPath: string,
): Promise<CanvasDocument | null> {
  if (!supabase) {
    return null;
  }

  const { data, error } = await supabase.storage
    .from(CANVAS_DOCUMENTS_BUCKET)
    .download(documentPath);

  if (error || !data) {
    console.error('[projectStore] Failed to download canvas document', {
      documentPath,
      error,
    });
    return null;
  }

  try {
    const text = await data.text();
    return normalizeCanvasDocument(JSON.parse(text) as LegacyCanvasDocument);
  } catch (parseError) {
    console.error('[projectStore] Failed to parse canvas document', {
      documentPath,
      parseError,
    });
    return null;
  }
}
