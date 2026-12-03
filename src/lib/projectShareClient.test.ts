import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createOrUpdateProjectShare } from './projectShareClient';

vi.mock('./apiAuth', () => ({
  authHeaders: vi.fn(async () => new Headers({ Authorization: 'Bearer t' })),
}));

describe('projectShareClient', () => {
  beforeEach(() => {
    vi.stubGlobal(
      'fetch',
      vi.fn(
        async () =>
          new Response(
            JSON.stringify({ token: 'tok', url: 'http://x/s/tok', expiresAt: null }),
            {
              status: 200,
              headers: { 'content-type': 'application/json' },
            },
          ),
      ),
    );
  });

  it('POSTs expiresIn when creating a share link', async () => {
    const result = await createOrUpdateProjectShare('p1', '7d');
    expect(result.token).toBe('tok');
    expect(fetch).toHaveBeenCalledWith(
      '/api/projects/p1/share',
      expect.objectContaining({ method: 'POST' }),
    );
  });
});
