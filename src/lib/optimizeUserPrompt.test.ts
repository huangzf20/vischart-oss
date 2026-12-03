import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const authHeaders = vi.fn();
const applyCreditsHeader = vi.fn();

vi.mock('./apiAuth', () => ({
  authHeaders: (...args: unknown[]) => authHeaders(...args),
}));

vi.mock('./creditsStore', () => ({
  applyCreditsHeader: (...args: unknown[]) => applyCreditsHeader(...args),
}));

describe('optimizeUserPrompt', () => {
  beforeEach(() => {
    vi.resetModules();
    authHeaders.mockReset();
    applyCreditsHeader.mockReset();
    authHeaders.mockResolvedValue(new Headers({ Authorization: 'Bearer token-1' }));
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('posts a trimmed prompt and applies the returned credit balance', async () => {
    const response = {
      headers: new Headers({ 'x-credits-balance': '98' }),
      ok: true,
      json: async () => ({ prompt: 'A polished fox illustration' }),
    };
    const fetchMock = vi.fn().mockResolvedValue(response);
    vi.stubGlobal('fetch', fetchMock);

    const { optimizeUserPrompt } = await import('./optimizeUserPrompt');
    await expect(
      optimizeUserPrompt({ kind: 'svg', prompt: '  draw a fox  ' }),
    ).resolves.toBe('A polished fox illustration');

    expect(fetchMock).toHaveBeenCalledWith('/api/assets/optimize-prompt', {
      method: 'POST',
      headers: expect.any(Headers),
      body: JSON.stringify({ kind: 'svg', prompt: 'draw a fox' }),
    });
    expect(applyCreditsHeader).toHaveBeenCalledWith(response);
  });

  it('rejects invalid input before calling the API', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const { optimizeUserPrompt } = await import('./optimizeUserPrompt');

    await expect(optimizeUserPrompt({ kind: 'image', prompt: 'ab' })).rejects.toThrow(
      'at least 3',
    );
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('throws the API error and preserves a complete response contract', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        headers: new Headers(),
        ok: false,
        json: async () => ({ message: 'Not enough credits.' }),
      }),
    );
    const { optimizeUserPrompt } = await import('./optimizeUserPrompt');

    await expect(
      optimizeUserPrompt({ kind: 'image', prompt: 'draw a fox' }),
    ).rejects.toThrow('Not enough credits.');
  });
});
