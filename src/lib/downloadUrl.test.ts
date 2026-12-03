/** @vitest-environment happy-dom */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { downloadUrl, filenameFromMediaType } from './downloadUrl';

describe('downloadUrl', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('fetches the url and triggers a file download', async () => {
    const blob = new Blob(['image-bytes'], { type: 'image/png' });
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      blob: async () => blob,
    });
    vi.stubGlobal('fetch', fetchMock);

    const click = vi.fn();
    const revokeObjectURL = vi.fn();
    const createObjectURL = vi.fn(() => 'blob:download');
    vi.stubGlobal('URL', {
      createObjectURL,
      revokeObjectURL,
    });

    const link = {
      href: '',
      download: '',
      rel: '',
      click,
    } as unknown as HTMLAnchorElement;
    const createElement = vi.spyOn(document, 'createElement').mockReturnValue(link);

    await downloadUrl('https://cdn.example.com/photo.png', 'photo.png');

    expect(fetchMock).toHaveBeenCalledWith('https://cdn.example.com/photo.png');
    expect(createObjectURL).toHaveBeenCalledWith(blob);
    expect(createElement).toHaveBeenCalledWith('a');
    expect(link.href).toBe('blob:download');
    expect(link.download).toBe('photo.png');
    expect(click).toHaveBeenCalledOnce();
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:download');
  });

  it('throws when fetch is not ok', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: false,
        status: 403,
      }),
    );

    await expect(downloadUrl('https://cdn.example.com/missing.png', 'x.png')).rejects.toThrow(
      /Download failed \(403\)/,
    );
  });
});

describe('filenameFromMediaType', () => {
  it('uses media type extension and a short id', () => {
    expect(filenameFromMediaType('ai-image', 'abcd1234efgh', 'image/jpeg')).toBe(
      'ai-image-abcd1234.jpg',
    );
    expect(filenameFromMediaType('upload', 'zzzz9999', 'image/webp')).toBe('upload-zzzz9999.webp');
  });
});
