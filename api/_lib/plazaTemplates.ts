import {
  normalizeCanvasDocument,
  type CanvasDocument,
} from '../../src/lib/canvasModel';
import {
  isProjectType,
  type ProjectThumbnail,
  type ProjectType,
} from '../../src/lib/projectCatalog';
import { collectDocumentAssetRefs } from './projectShare';
import { CANVAS_DOCUMENTS_BUCKET, getSupabaseAdmin } from './supabaseAdmin';
import { createAdminPublicUserAssetUrlMap } from './userAssets';

/**
 * Template plaza: list / load projects flagged shared_to_plaza.
 * Every read path also excludes is_block_share=true (admin hide).
 * Author: Mike
 */

const PREVIEW_SIGNED_URL_TTL_SEC = 60 * 60;
const DEFAULT_PAGE_SIZE = 24;
const MAX_PAGE_SIZE = 100;

const PLAZA_LIST_SELECT =
  'id, user_id, name, type, status, accent, thumbnail, document_path, preview_path, page_count, shared_to_plaza, shared_to_plaza_at, edited_at, likes_num';

type PlazaRow = {
  id: string;
  user_id: string;
  name: string;
  type: ProjectType;
  status: string;
  accent: string;
  thumbnail: ProjectThumbnail;
  document_path: string | null;
  preview_path: string | null;
  page_count: number | null;
  shared_to_plaza: boolean;
  shared_to_plaza_at: string | null;
  edited_at: string;
  likes_num: number | null;
};

export type PlazaTemplateItem = {
  id: string;
  name: string;
  type: ProjectType;
  accent: string;
  thumbnail: ProjectThumbnail;
  pageCount: number;
  previewUrl: string | null;
  sharedToPlazaAt: string | null;
  editedAt: string;
  authorName: string;
  /** Fallback aspect when preview image is missing. */
  aspectRatio: number;
  likeCount: number;
  likedByMe: boolean;
};

export type ListPlazaTemplatesResult = {
  items: PlazaTemplateItem[];
  page: number;
  pageSize: number;
  total: number;
  hasMore: boolean;
};

export type PlazaTypeFilter = 'all' | ProjectType;

/** Strip ILIKE wildcards so search cannot broaden beyond plaza rows. */
const PLAZA_SEARCH_MIN_LENGTH = 2;

export function sanitizePlazaSearchQuery(query: string | null | undefined): string {
  const sanitized = (query ?? '').trim().replace(/[%_\\]/g, '');
  return sanitized.length >= PLAZA_SEARCH_MIN_LENGTH ? sanitized : '';
}

export function parsePlazaTypeFilter(value: unknown): PlazaTypeFilter {
  if (value === 'deck') {
    return 'presentation';
  }
  if (isProjectType(value)) {
    return value;
  }
  return 'all';
}

export function clampPlazaPageSize(value: unknown): number {
  const n = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(n) || n < 1) {
    return DEFAULT_PAGE_SIZE;
  }
  return Math.min(MAX_PAGE_SIZE, Math.floor(n));
}

function fallbackAspectRatio(type: ProjectType): number {
  return type === 'presentation' ? 16 / 9 : 3 / 4;
}

function authorLabel(profile: { display_name: string | null; email: string | null } | null): string {
  const name = profile?.display_name?.trim();
  if (name) {
    return name;
  }
  const email = profile?.email?.trim();
  if (email) {
    return email.split('@')[0] || email;
  }
  return 'Unknown';
}

/** Junction lookup only — counts come from projects.likes_num. */
async function loadLikedProjectIds(
  projectIds: string[],
  viewerUserId: string,
): Promise<Set<string>> {
  const likedIds = new Set<string>();
  if (projectIds.length === 0) {
    return likedIds;
  }

  const { data, error } = await getSupabaseAdmin()
    .from('plaza_template_likes')
    .select('project_id')
    .eq('user_id', viewerUserId)
    .in('project_id', projectIds);
  if (error) {
    throw new Error(error.message);
  }

  for (const row of data ?? []) {
    likedIds.add(row.project_id as string);
  }
  return likedIds;
}

export async function listPlazaTemplates(input: {
  query?: string | null;
  type?: PlazaTypeFilter | null;
  page?: number;
  pageSize?: number;
  viewerUserId: string;
}): Promise<ListPlazaTemplatesResult> {
  const page = Math.max(1, Math.floor(input.page ?? 1));
  const pageSize = clampPlazaPageSize(input.pageSize);
  const query = sanitizePlazaSearchQuery(input.query);
  const typeFilter = parsePlazaTypeFilter(input.type);
  const from = (page - 1) * pageSize;
  const to = from + pageSize - 1;
  const admin = getSupabaseAdmin();

  let request = admin
    .from('projects')
    .select(PLAZA_LIST_SELECT, { count: 'exact' })
    .eq('shared_to_plaza', true)
    .eq('is_block_share', false)
    .neq('status', 'trashed')
    .not('document_path', 'is', null)
    .order('likes_num', { ascending: false })
    .order('shared_to_plaza_at', { ascending: false, nullsFirst: false })
    .range(from, to);

  if (typeFilter !== 'all') {
    request = request.eq('type', typeFilter);
  }

  if (query) {
    const { data: authors, error: authorError } = await admin
      .from('profiles')
      .select('id')
      .or(`display_name.ilike.%${query}%,email.ilike.%${query}%`);
    if (authorError) {
      throw new Error(authorError.message);
    }
    const authorIds = (authors ?? []).map((row) => row.id as string);
    if (authorIds.length > 0) {
      request = request.or(`name.ilike.%${query}%,user_id.in.(${authorIds.join(',')})`);
    } else {
      request = request.ilike('name', `%${query}%`);
    }
  }

  const { count, data, error } = await request;
  if (error) {
    throw new Error(error.message);
  }

  const rows = (data as PlazaRow[] | null) ?? [];
  const userIds = [...new Set(rows.map((row) => row.user_id))];
  const profileById = new Map<string, { display_name: string | null; email: string | null }>();

  if (userIds.length > 0) {
    const { data: profiles, error: profileError } = await admin
      .from('profiles')
      .select('id, display_name, email')
      .in('id', userIds);
    if (profileError) {
      throw new Error(profileError.message);
    }
    for (const profile of profiles ?? []) {
      profileById.set(profile.id as string, {
        display_name: (profile.display_name as string | null) ?? null,
        email: (profile.email as string | null) ?? null,
      });
    }
  }

  const previewPaths = [
    ...new Set(rows.map((row) => row.preview_path).filter((path): path is string => Boolean(path))),
  ];

  const urlByPath = new Map<string, string>();
  if (previewPaths.length > 0) {
    const { data: signed, error: signError } = await admin.storage
      .from(CANVAS_DOCUMENTS_BUCKET)
      .createSignedUrls(previewPaths, PREVIEW_SIGNED_URL_TTL_SEC);
    if (!signError && signed) {
      for (const entry of signed) {
        if (entry.path && entry.signedUrl) {
          urlByPath.set(entry.path, entry.signedUrl);
        }
      }
    }
  }

  const projectIds = rows.map((row) => row.id);
  const likedIds = await loadLikedProjectIds(projectIds, input.viewerUserId);

  const total = count ?? 0;
  return {
    items: rows.map((row) => ({
      id: row.id,
      name: row.name,
      type: row.type,
      accent: row.accent || '#4285f4',
      thumbnail: row.thumbnail,
      pageCount: Math.max(1, Number(row.page_count ?? 1) || 1),
      previewUrl: row.preview_path ? (urlByPath.get(row.preview_path) ?? null) : null,
      sharedToPlazaAt: row.shared_to_plaza_at,
      editedAt: row.edited_at,
      authorName: authorLabel(profileById.get(row.user_id) ?? null),
      aspectRatio: fallbackAspectRatio(row.type),
      likeCount: Math.max(0, Number(row.likes_num) || 0),
      likedByMe: likedIds.has(row.id),
    })),
    page,
    pageSize,
    total,
    hasMore: from + rows.length < total,
  };
}

async function loadPlazaProjectForLike(
  projectId: string,
): Promise<{ id: string; likes_num: number } | null> {
  const { data, error } = await getSupabaseAdmin()
    .from('projects')
    .select('id, likes_num')
    .eq('id', projectId)
    .eq('shared_to_plaza', true)
    .eq('is_block_share', false)
    .neq('status', 'trashed')
    .maybeSingle();
  if (error) {
    throw new Error(error.message);
  }
  if (!data) {
    return null;
  }
  return {
    id: data.id as string,
    likes_num: Math.max(0, Number(data.likes_num) || 0),
  };
}

/** Denormalized counter bump — junction is only for duplicate detection. Author: Mike */
async function bumpProjectLikesNum(
  projectId: string,
  likesNum: number,
): Promise<number> {
  const next = Math.max(0, likesNum);
  const { error } = await getSupabaseAdmin()
    .from('projects')
    .update({ likes_num: next })
    .eq('id', projectId);
  if (error) {
    throw new Error(error.message);
  }
  return next;
}

export async function togglePlazaTemplateLike(input: {
  projectId: string;
  userId: string;
}): Promise<{ likeCount: number; likedByMe: boolean } | null> {
  const project = await loadPlazaProjectForLike(input.projectId);
  if (!project) {
    return null;
  }

  const admin = getSupabaseAdmin();
  const { data: existing, error: existingError } = await admin
    .from('plaza_template_likes')
    .select('project_id')
    .eq('project_id', input.projectId)
    .eq('user_id', input.userId)
    .maybeSingle();
  if (existingError) {
    throw new Error(existingError.message);
  }

  if (existing) {
    const { error: deleteError } = await admin
      .from('plaza_template_likes')
      .delete()
      .eq('project_id', input.projectId)
      .eq('user_id', input.userId);
    if (deleteError) {
      throw new Error(deleteError.message);
    }
    const likeCount = await bumpProjectLikesNum(
      input.projectId,
      project.likes_num - 1,
    );
    return { likeCount, likedByMe: false };
  }

  const { error: insertError } = await admin.from('plaza_template_likes').insert({
    project_id: input.projectId,
    user_id: input.userId,
  });
  if (insertError) {
    throw new Error(insertError.message);
  }
  const likeCount = await bumpProjectLikesNum(
    input.projectId,
    project.likes_num + 1,
  );
  return { likeCount, likedByMe: true };
}

export type PlazaTemplateDocumentPayload = {
  id: string;
  name: string;
  type: ProjectType;
  accent: string;
  thumbnail: ProjectThumbnail;
  pageCount: number;
  document: CanvasDocument;
  assetUrlMap: Record<string, string>;
};

/** Resolve user-assets in a plaza document to public URLs. Author: Mike */
export function createPlazaAssetUrlMap(
  document: CanvasDocument,
): Record<string, string> {
  return createAdminPublicUserAssetUrlMap(collectDocumentAssetRefs(document));
}

export async function loadPlazaTemplateDocument(
  projectId: string,
): Promise<PlazaTemplateDocumentPayload | null> {
  const { data, error } = await getSupabaseAdmin()
    .from('projects')
    .select(PLAZA_LIST_SELECT)
    .eq('id', projectId)
    .eq('shared_to_plaza', true)
    // Same admin hide the listing honors — otherwise a blocked template stays
    // openable and clonable by anyone who kept the id.
    .eq('is_block_share', false)
    .neq('status', 'trashed')
    .maybeSingle();

  if (error) {
    throw new Error(error.message);
  }

  const row = data as PlazaRow | null;
  if (!row || !row.document_path) {
    return null;
  }

  const { data: file, error: downloadError } = await getSupabaseAdmin()
    .storage
    .from(CANVAS_DOCUMENTS_BUCKET)
    .download(row.document_path);

  if (downloadError || !file) {
    return null;
  }

  const raw = JSON.parse(await file.text()) as unknown;
  const document = normalizeCanvasDocument(raw as CanvasDocument);

  return {
    id: row.id,
    name: row.name,
    type: row.type,
    accent: row.accent || '#4285f4',
    thumbnail: row.thumbnail,
    pageCount: Math.max(1, document.slides.length),
    document,
    assetUrlMap: createPlazaAssetUrlMap(document),
  };
}
