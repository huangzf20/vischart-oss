import { generateKeyPairSync } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { assertPromptAllowed } from './promptSift';

const { privateKey } = generateKeyPairSync('rsa', {
  modulusLength: 2048,
  privateKeyEncoding: { format: 'pem', type: 'pkcs8' },
  publicKeyEncoding: { format: 'pem', type: 'spki' },
});
const fetchWaffo = vi.fn<typeof fetch>();
const merchantId = 'MER_' + 'A'.repeat(22);

beforeEach(() => {
  vi.stubEnv('WAFFO_PROMPT_SIFT_ENABLED', 'true');
  vi.stubEnv('WAFFO_MERCHANT_ID', merchantId);
  vi.stubEnv('WAFFO_PRIVATE_KEY', privateKey);
  vi.stubGlobal('fetch', fetchWaffo.mockReset());
  vi.spyOn(console, 'info').mockImplementation(() => {});
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('Prompt Sift', () => {
  it('sends only the prompt and enables semantic enforcement on the signed request', async () => {
    fetchWaffo.mockResolvedValue(Response.json({ data: { action: 'allow', requestId: 'REQ_123' } }));

    await expect(assertPromptAllowed('  Illustrate a mountain range.  ')).resolves.toBeUndefined();

    const [url, init] = fetchWaffo.mock.calls[0];
    const headers = new Headers(init?.headers);
    expect(url).toBe('https://api.waffo.ai/v1/actions/verification/scan-prompt');
    expect(headers.get('x-merchant-id')).toBe(merchantId);
    expect(headers.get('x-signature')).toBeTruthy();
    expect(JSON.parse(String(init?.body))).toEqual({
      prompt: 'Illustrate a mountain range.',
      semantic: 'enforce',
    });
  });

  it.each([
    ['block', 'restricted_content', 'AI_PROMPT_BLOCKED', 422],
    ['review', 'review_required', 'AI_PROMPT_REVIEW', 409],
    ['review', 'service_degraded', 'AI_PROMPT_CHECK_UNAVAILABLE', 503],
    ['unexpected', 'allowed', 'AI_PROMPT_CHECK_UNAVAILABLE', 503],
  ])('stops generation for %s / %s', async (action, reasonCode, code, status) => {
    fetchWaffo.mockResolvedValue(Response.json({ data: { action, reasonCode, requestId: 'REQ_123' } }));

    await expect(assertPromptAllowed('A text prompt')).rejects.toMatchObject({ code, status });
  });

  it('preserves the upstream retry delay on rate limits', async () => {
    fetchWaffo.mockResolvedValue(Response.json(
      { errors: [{ message: 'Too many requests' }] },
      { status: 429, headers: { 'retry-after': '19' } },
    ));

    await expect(assertPromptAllowed('A text prompt')).rejects.toMatchObject({
      code: 'AI_PROMPT_CHECK_RATE_LIMITED', status: 429, retryAfter: '19',
    });
  });

  it('returns a safe failure for a network error and omits the upstream message', async () => {
    fetchWaffo.mockRejectedValue(new Error('internal request details'));

    await expect(assertPromptAllowed('A text prompt')).rejects.toMatchObject({
      code: 'AI_PROMPT_CHECK_UNAVAILABLE', status: 503,
    });
    expect(JSON.stringify(vi.mocked(console.warn).mock.calls)).not.toContain('internal request details');
  });

  it('disregards an allow verdict in an unsuccessful HTTP response', async () => {
    fetchWaffo.mockResolvedValue(Response.json({ data: { action: 'allow' } }, { status: 503 }));

    await expect(assertPromptAllowed('A text prompt')).rejects.toMatchObject({ status: 503 });
  });

  it('returns a safe failure for an invalid merchant ID', async () => {
    vi.stubEnv('WAFFO_MERCHANT_ID', 'bad-id');

    await expect(assertPromptAllowed('A text prompt')).rejects.toMatchObject({ status: 503 });
    expect(fetchWaffo).not.toHaveBeenCalled();
  });

  it('fails closed when enabled without credentials', async () => {
    vi.stubEnv('WAFFO_PRIVATE_KEY', '');

    await expect(assertPromptAllowed('A text prompt')).rejects.toMatchObject({ status: 503 });
    expect(fetchWaffo).not.toHaveBeenCalled();
  });

  it('rejects overlong prompts without sending an unchecked remainder', async () => {
    await expect(assertPromptAllowed('a'.repeat(10_001))).rejects.toMatchObject({
      code: 'PROMPT_TOO_LONG', status: 400,
    });
    expect(fetchWaffo).not.toHaveBeenCalled();
  });

  it('skips textless actions and disabled environments', async () => {
    await assertPromptAllowed('  ');
    vi.stubEnv('WAFFO_PROMPT_SIFT_ENABLED', 'false');
    await assertPromptAllowed('A text prompt');
    expect(fetchWaffo).not.toHaveBeenCalled();
  });
});
