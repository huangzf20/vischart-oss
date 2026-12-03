import { beforeEach, describe, expect, it, vi } from 'vitest';
import { USER_ASSETS_BUCKET, toAssetSrc } from './userAssets';

const select = vi.fn();
const eq = vi.fn();
const is = vi.fn();
const order = vi.fn();
const range = vi.fn();
const insert = vi.fn();
const update = vi.fn();
const upload = vi.fn();
const remove = vi.fn();
const getUser = vi.fn();
const getPublicUrl = vi.fn((path: string) => ({
  data: { publicUrl: `https://public.example/${path}` },
}));

let listResolve: { data: unknown[]; error: null; count: number } = {
  data: [],
  error: null,
  count: 0,
};

let updateResolve: { data: unknown[] | null; error: { message: string } | null } = {
  data: [{ id: 'asset-1' }],
  error: null,
};
let awaitingUpdateSelect = false;

const queryChain = {
  select: (...args: unknown[]) => {
    select(...args);
    if (awaitingUpdateSelect) {
      awaitingUpdateSelect = false;
      return Promise.resolve(updateResolve);
    }
    return queryChain;
  },
  eq: (...args: unknown[]) => {
    eq(...args);
    return queryChain;
  },
  is: (...args: unknown[]) => {
    is(...args);
    return queryChain;
  },
  order: (...args: unknown[]) => {
    order(...args);
    return queryChain;
  },
  range: (...args: unknown[]) => {
    range(...args);
    return Promise.resolve(listResolve);
  },
  insert: (...args: unknown[]) => insert(...args),
  update: (...args: unknown[]) => {
    update(...args);
    awaitingUpdateSelect = true;
    return queryChain;
  },
};

vi.mock('./supabase', () => ({
  supabase: {
    auth: {
      getUser: (...args: unknown[]) => getUser(...args),
    },
    from: (table: string) => {
      if (table !== 'user_assets') {
        throw new Error(`unexpected table: ${table}`);
      }
      return queryChain;
    },
    storage: {
      from: () => ({
        upload: (...args: unknown[]) => upload(...args),
        remove: (...args: unknown[]) => remove(...args),
        getPublicUrl: (...args: unknown[]) => getPublicUrl(...args as [string]),
      }),
    },
  },
}));

describe('userAssetStore', () => {
  beforeEach(() => {
    vi.resetModules();
    select.mockClear();
    eq.mockClear();
    is.mockClear();
    order.mockClear();
    range.mockClear();
    insert.mockClear();
    update.mockClear();
    upload.mockClear();
    remove.mockClear();
    getUser.mockClear();
    getPublicUrl.mockClear();
    awaitingUpdateSelect = false;
    updateResolve = {
      data: [{ id: 'asset-1' }],
      error: null,
    };

    getUser.mockResolvedValue({
      data: { user: { id: 'user-1' } },
      error: null,
    });
    upload.mockResolvedValue({ error: null });
    insert.mockResolvedValue({ error: null });
    remove.mockResolvedValue({ error: null });
    getPublicUrl.mockImplementation((path: string) => ({
      data: { publicUrl: `https://public.example/${path}` },
    }));

    listResolve = {
      data: [
        {
          id: 'asset-1',
          user_id: 'user-1',
          project_id: null,
          bucket: USER_ASSETS_BUCKET,
          storage_path: 'user-1/asset-1.png',
          media_type: 'image/png',
          kind: 'other',
          source: 'upload',
          prompt: null,
          byte_size: 1024,
          created_at: '2026-07-21T00:00:00.000Z',
        },
      ],
      error: null,
      count: 21,
    };

    vi.stubGlobal('crypto', {
      ...globalThis.crypto,
      randomUUID: () => 'asset-uuid-1',
    });
  });

  it('validateUserAssetFile rejects gif and oversized files; accepts png', async () => {
    const {
      validateUserAssetFile,
      USER_ASSET_MAX_BYTES,
    } = await import('./userAssetStore');

    expect(validateUserAssetFile(new File(['gif'], 'anim.gif', { type: 'image/gif' }))).toMatch(
      /unsupported|type/i,
    );
    expect(
      validateUserAssetFile(
        new File([new Uint8Array(USER_ASSET_MAX_BYTES + 1)], 'big.png', {
          type: 'image/png',
        }),
      ),
    ).toMatch(/10\s*mb|size|limit/i);
    expect(
      validateUserAssetFile(new File(['png'], 'ok.png', { type: 'image/png' })),
    ).toBeNull();
  });

  it('listUserAssets pages with range/count and maps rows to asset: src', async () => {
    const {
      listUserAssets,
      resolveUserAssetDisplayUrls,
      DEFAULT_USER_ASSETS_PAGE_SIZE,
    } = await import('./userAssetStore');

    const result = await listUserAssets({ source: 'upload', page: 2, pageSize: 10 });

    expect(select).toHaveBeenCalledWith(expect.any(String), { count: 'exact' });
    expect(eq).toHaveBeenCalledWith('user_id', 'user-1');
    expect(eq).toHaveBeenCalledWith('source', 'upload');
    expect(is).toHaveBeenCalledWith('deleted_at', null);
    expect(order).toHaveBeenCalledWith('created_at', { ascending: false });
    expect(range).toHaveBeenCalledWith(10, 19);
    expect(result.page).toBe(2);
    expect(result.pageSize).toBe(10);
    expect(result.total).toBe(21);
    expect(result.items).toHaveLength(1);
    expect(result.items[0]?.src).toBe(
      toAssetSrc(USER_ASSETS_BUCKET, 'user-1/asset-1.png'),
    );
    expect(result.items[0]?.source).toBe('upload');

    const items = resolveUserAssetDisplayUrls(result.items);
    expect(items[0]?.displayUrl).toBe(
      'https://public.example/user-1/asset-1.png',
    );

    range.mockClear();
    await listUserAssets();
    expect(range).toHaveBeenCalledWith(0, DEFAULT_USER_ASSETS_PAGE_SIZE - 1);
  });

  it('uploadUserImage uploads to storage and inserts upload/other row', async () => {
    const { uploadUserImage } = await import('./userAssetStore');
    const file = new File(['png-bytes'], 'photo.png', { type: 'image/png' });

    const asset = await uploadUserImage(file);

    expect(upload).toHaveBeenCalledTimes(1);
    const [storagePath, body, options] = upload.mock.calls[0] ?? [];
    expect(storagePath).toBe('user-1/asset-uuid-1.png');
    expect(body).toBe(file);
    expect(options).toEqual({ contentType: 'image/png', upsert: false });

    expect(insert).toHaveBeenCalledTimes(1);
    expect(insert.mock.calls[0]?.[0]).toMatchObject({
      id: 'asset-uuid-1',
      user_id: 'user-1',
      project_id: null,
      bucket: USER_ASSETS_BUCKET,
      storage_path: 'user-1/asset-uuid-1.png',
      media_type: 'image/png',
      kind: 'other',
      source: 'upload',
      byte_size: file.size,
    });

    expect(asset.src).toBe(toAssetSrc(USER_ASSETS_BUCKET, 'user-1/asset-uuid-1.png'));
    expect(asset.kind).toBe('other');
    expect(asset.source).toBe('upload');
  });

  it('uploadUserImage removes storage object when insert fails', async () => {
    insert.mockResolvedValue({ error: { message: 'db down' } });
    const { uploadUserImage } = await import('./userAssetStore');
    const file = new File(['png'], 'photo.png', { type: 'image/png' });

    await expect(uploadUserImage(file)).rejects.toThrow(/record|insert|db/i);
    expect(remove).toHaveBeenCalledWith(['user-1/asset-uuid-1.png']);
  });

  it('softDeleteUserAsset sets deleted_at for the current user only and keeps storage', async () => {
    const { softDeleteUserAsset } = await import('./userAssetStore');

    await softDeleteUserAsset('asset-1');

    expect(update).toHaveBeenCalledTimes(1);
    const payload = update.mock.calls[0]?.[0] as { deleted_at: string };
    expect(payload.deleted_at).toEqual(expect.any(String));
    expect(Number.isNaN(Date.parse(payload.deleted_at))).toBe(false);
    expect(eq).toHaveBeenCalledWith('id', 'asset-1');
    expect(eq).toHaveBeenCalledWith('user_id', 'user-1');
    expect(remove).not.toHaveBeenCalled();
  });

  it('softDeleteUserAsset fails when the asset is missing or owned by someone else', async () => {
    updateResolve = { data: [], error: null };
    const { softDeleteUserAsset } = await import('./userAssetStore');

    await expect(softDeleteUserAsset('other-asset')).rejects.toThrow(
      /not found|permission|own/i,
    );
    expect(remove).not.toHaveBeenCalled();
  });
});
