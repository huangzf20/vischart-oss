import { beforeEach, describe, expect, it, vi } from 'vitest';

const createAdminPublicUserAssetUrlMap = vi.fn();

const state = vi.hoisted(() => ({
  eqCalls: [] as Array<[string, unknown]>,
}));

function createProjectsQuery() {
  const query: Record<string, unknown> = {};
  const chain = {
    select: () => chain,
    eq: (column: string, value: unknown) => {
      state.eqCalls.push([column, value]);
      return chain;
    },
    neq: () => chain,
    not: () => chain,
    order: () => chain,
    range: () => chain,
    or: () => chain,
    ilike: () => chain,
    then(
      resolve: (value: { count: number; data: unknown[]; error: null }) => unknown,
    ) {
      return Promise.resolve(
        resolve({ count: 0, data: [], error: null }),
      );
    },
  };
  Object.assign(query, chain);
  return chain;
}

vi.mock('./userAssets', () => ({
  createAdminPublicUserAssetUrlMap: (...args: unknown[]) =>
    createAdminPublicUserAssetUrlMap(...args),
}));

vi.mock('./supabaseAdmin', () => ({
  CANVAS_DOCUMENTS_BUCKET: 'canvas-documents',
  getSupabaseAdmin: () => ({
    from(table: string) {
      if (table === 'projects') {
        return createProjectsQuery();
      }
      return {
        select: () => ({
          eq: () => ({
            in: () => Promise.resolve({ data: [], error: null }),
          }),
        }),
      };
    },
    storage: {
      from: () => ({
        createSignedUrls: () => Promise.resolve({ data: [], error: null }),
      }),
    },
  }),
}));

const {
  clampPlazaPageSize,
  createPlazaAssetUrlMap,
  listPlazaTemplates,
  parsePlazaTypeFilter,
  sanitizePlazaSearchQuery,
} = await import('./plazaTemplates');

describe('plazaTemplates helpers', () => {
  beforeEach(() => {
    createAdminPublicUserAssetUrlMap.mockReset();
    state.eqCalls = [];
  });

  it('sanitizePlazaSearchQuery strips ILIKE wildcards', () => {
    expect(sanitizePlazaSearchQuery('  cash%flow_  ')).toBe('cashflow');
    expect(sanitizePlazaSearchQuery('%')).toBe('');
    expect(sanitizePlazaSearchQuery(null)).toBe('');
  });

  it('sanitizePlazaSearchQuery ignores fewer than two characters', () => {
    expect(sanitizePlazaSearchQuery('a')).toBe('');
    expect(sanitizePlazaSearchQuery('  a  ')).toBe('');
    expect(sanitizePlazaSearchQuery('ab')).toBe('ab');
  });

  it('clampPlazaPageSize bounds page size', () => {
    expect(clampPlazaPageSize(undefined)).toBe(24);
    expect(clampPlazaPageSize(0)).toBe(24);
    expect(clampPlazaPageSize(12)).toBe(12);
    expect(clampPlazaPageSize(999)).toBe(100);
  });

  it('parsePlazaTypeFilter accepts project.type values', () => {
    expect(parsePlazaTypeFilter('poster')).toBe('poster');
    expect(parsePlazaTypeFilter('presentation')).toBe('presentation');
    expect(parsePlazaTypeFilter('deck')).toBe('presentation');
    expect(parsePlazaTypeFilter('instagram')).toBe('instagram');
    expect(parsePlazaTypeFilter('others')).toBe('others');
    expect(parsePlazaTypeFilter('all')).toBe('all');
    expect(parsePlazaTypeFilter('nope')).toBe('all');
  });

  it('creates the plaza asset map through the bucket-scoped public resolver', () => {
    const expected = {
      'user-assets/u1/photo.png': 'https://public.example/u1/photo.png',
    };
    createAdminPublicUserAssetUrlMap.mockReturnValue(expected);

    expect(
      createPlazaAssetUrlMap({
        activeSlideId: 's1',
        selectedElementIds: [],
        slides: [
          {
            id: 's1',
            name: 'One',
            elements: [
              { id: 'e1', type: 'image', src: 'asset:user-assets/u1/photo.png' },
            ],
          },
        ],
      } as never),
    ).toEqual(expected);
  });

  it('listPlazaTemplates excludes projects with is_block_share', async () => {
    await listPlazaTemplates({ viewerUserId: 'viewer-1' });
    expect(state.eqCalls).toContainEqual(['shared_to_plaza', true]);
    expect(state.eqCalls).toContainEqual(['is_block_share', false]);
  });
});
