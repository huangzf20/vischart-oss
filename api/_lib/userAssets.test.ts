import { beforeEach, describe, expect, it, vi } from 'vitest';

const upload = vi.fn();
const remove = vi.fn();
const insert = vi.fn();
const getPublicUrl = vi.fn();
const download = vi.fn();

vi.mock('./supabaseAdmin', () => ({
  getSupabaseAdmin: () => ({
    storage: {
      from: () => ({
        upload: (...args: unknown[]) => upload(...args),
        remove: (...args: unknown[]) => remove(...args),
        getPublicUrl: (...args: unknown[]) => getPublicUrl(...args),
        download: (...args: unknown[]) => download(...args),
      }),
    },
    from: () => ({
      insert: (...args: unknown[]) => insert(...args),
    }),
  }),
}));

describe('uploadUserAsset', () => {
  beforeEach(() => {
    upload.mockReset();
    remove.mockReset();
    insert.mockReset();
    getPublicUrl.mockReset();
    download.mockReset();
    upload.mockResolvedValue({ error: null });
    insert.mockResolvedValue({ error: null });
  });

  it('uploads bytes, inserts user_assets, and returns asset: src', async () => {
    const { uploadUserAsset } = await import('./userAssets');
    const bytes = Buffer.from('png-bytes');

    const src = await uploadUserAsset({
      bytes,
      userId: 'user-1',
      jobId: 'job-1',
      kind: 'background',
      mediaType: 'image/png',
      prompt: 'ocean backdrop',
      source: 'ai',
    });

    expect(src).toMatch(/^asset:user-assets\/user-1\/.+\.png$/);
    expect(upload).toHaveBeenCalledTimes(1);
    const [storagePath, body, options] = upload.mock.calls[0] ?? [];
    expect(storagePath).toMatch(/^user-1\/.+\.png$/);
    expect(body).toBe(bytes);
    expect(options).toEqual({ contentType: 'image/png', upsert: false });

    expect(insert).toHaveBeenCalledTimes(1);
    expect(insert.mock.calls[0]?.[0]).toMatchObject({
      user_id: 'user-1',
      project_id: null,
      job_id: 'job-1',
      bucket: 'user-assets',
      media_type: 'image/png',
      kind: 'background',
      prompt: 'ocean backdrop',
      byte_size: bytes.byteLength,
      source: 'ai',
    });
  });

  it('persists upload source when provided', async () => {
    const { uploadUserAsset } = await import('./userAssets');
    await uploadUserAsset({
      bytes: Buffer.from('png'),
      userId: 'user-1',
      kind: 'other',
      mediaType: 'image/png',
      source: 'upload',
    });
    expect(insert.mock.calls[0]?.[0]).toMatchObject({ source: 'upload', kind: 'other' });
  });

  it('rolls back storage object when insert fails', async () => {
    insert.mockResolvedValue({ error: { message: 'db down' } });
    remove.mockResolvedValue({ error: null });

    const { uploadUserAsset } = await import('./userAssets');

    await expect(
      uploadUserAsset({
        bytes: Buffer.from('x'),
        userId: 'user-1',
        kind: 'hero',
        mediaType: 'image/webp',
        source: 'ai',
      }),
    ).rejects.toThrow(/Failed to record user asset/);

    expect(remove).toHaveBeenCalledTimes(1);
  });

  it('builds public URLs only for user-assets refs', async () => {
    getPublicUrl.mockImplementation((path: string) => ({
      data: {
        publicUrl: `https://project.supabase.co/storage/v1/object/public/user-assets/${path}`,
      },
    }));
    const { createAdminPublicUserAssetUrlMap } = await import('./userAssets');

    expect(
      createAdminPublicUserAssetUrlMap([
        { bucket: 'user-assets', storagePath: 'u1/a.png' },
        { bucket: 'canvas-documents', storagePath: 'u1/project.json' },
      ]),
    ).toEqual({
      'user-assets/u1/a.png':
        'https://project.supabase.co/storage/v1/object/public/user-assets/u1/a.png',
    });
    expect(getPublicUrl).toHaveBeenCalledTimes(1);
  });
});

describe('storagePathFromUserAssetUrl', () => {
  it('extracts user-assets paths from this Supabase project without requiring a user prefix', async () => {
    const { storagePathFromUserAssetUrl } = await import('./userAssets');

    expect(
      storagePathFromUserAssetUrl(
        'http://127.0.0.1:54321/storage/v1/object/public/user-assets/another-user/a%20b.png',
        'http://127.0.0.1:54321',
      ),
    ).toBe('another-user/a b.png');
    expect(
      storagePathFromUserAssetUrl(
        'https://project.supabase.co/storage/v1/object/sign/user-assets/u1/signed.png?token=x',
        'https://project.supabase.co',
      ),
    ).toBe('u1/signed.png');
  });

  it('rejects other origins and storage buckets', async () => {
    const { storagePathFromUserAssetUrl } = await import('./userAssets');

    expect(
      storagePathFromUserAssetUrl(
        'https://cdn.example/storage/v1/object/public/user-assets/u1/a.png',
        'https://project.supabase.co',
      ),
    ).toBeNull();
    expect(
      storagePathFromUserAssetUrl(
        'https://project.supabase.co/storage/v1/object/public/other-bucket/u1/a.png',
        'https://project.supabase.co',
      ),
    ).toBeNull();
  });

  it('downloads matching objects through the admin storage client', async () => {
    const bytes = Buffer.from('stored image');
    download.mockResolvedValue({
      data: new Blob([bytes], { type: 'image/png' }),
      error: null,
    });
    const { downloadUserAssetUrl } = await import('./userAssets');

    const result = await downloadUserAssetUrl(
      'http://127.0.0.1:54321/storage/v1/object/public/user-assets/another-user/a.png',
      'http://127.0.0.1:54321',
    );

    expect(download).toHaveBeenCalledWith('another-user/a.png');
    expect(result).toEqual({ bytes, contentType: 'image/png' });
  });
});
