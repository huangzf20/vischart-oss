import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const authHeaders = vi.fn();

vi.mock('./apiAuth', () => ({
  authHeaders: (...args: unknown[]) => authHeaders(...args),
}));

describe('submitFeedback', () => {
  beforeEach(() => {
    vi.resetModules();
    authHeaders.mockReset();
    authHeaders.mockResolvedValue(new Headers({ Authorization: 'Bearer token-1' }));
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('posts multipart form data to /api/feedback', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ ok: true }),
    });
    vi.stubGlobal('fetch', fetchMock);

    const file = new File(['hello'], 'note.txt', { type: 'text/plain' });
    const { submitFeedback } = await import('./submitFeedback');
    await submitFeedback({
      email: 'mike@example.com',
      content: 'Map looks wrong',
      attachment: file,
    });

    expect(authHeaders).toHaveBeenCalledWith();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('/api/feedback');
    expect(init.method).toBe('POST');
    expect(init.body).toBeInstanceOf(FormData);
    const form = init.body as FormData;
    expect(form.get('email')).toBe('mike@example.com');
    expect(form.get('content')).toBe('Map looks wrong');
    expect(form.get('attachment')).toBeInstanceOf(File);
  });

  it('rejects oversized attachments before calling the API', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    const { submitFeedback, FEEDBACK_ATTACHMENT_MAX_BYTES } = await import('./submitFeedback');
    const big = new File([new Uint8Array(FEEDBACK_ATTACHMENT_MAX_BYTES + 1)], 'big.bin');
    await expect(
      submitFeedback({
        email: 'mike@example.com',
        content: 'Hello',
        attachment: big,
      }),
    ).rejects.toThrow(/10\s*MB/i);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('surfaces the server error message', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: false,
      json: async () => ({
        code: 'FEEDBACK_DAILY_LIMIT',
        message: 'You can send at most 5 feedback messages per day.',
      }),
    });
    vi.stubGlobal('fetch', fetchMock);

    const { submitFeedback } = await import('./submitFeedback');
    await expect(
      submitFeedback({ email: 'mike@example.com', content: 'Hello' }),
    ).rejects.toThrow(/at most 5/);
  });
});
