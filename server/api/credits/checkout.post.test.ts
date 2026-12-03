import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getAuthUserFromToken } from '../../../api/_lib/auth';
import { createCreditCheckout, getTopupCheckoutConfig } from '../../../api/_lib/waffoTopups';
import checkoutPost from './checkout.post';

const { rpc } = vi.hoisted(() => ({ rpc: vi.fn() }));

vi.mock('nitro/h3', () => ({ defineEventHandler: (handler: unknown) => handler }));
vi.mock('../../../api/_lib/auth', async (importOriginal) => ({
  ...await importOriginal<typeof import('../../../api/_lib/auth')>(),
  getAuthUserFromToken: vi.fn(),
}));
vi.mock('../../../api/_lib/supabaseAdmin', () => ({ getSupabaseAdmin: () => ({ rpc }) }));
vi.mock('../../../api/_lib/waffoTopups', () => ({
  createCreditCheckout: vi.fn(),
  getTopupCheckoutConfig: vi.fn(),
}));

const handler = checkoutPost as unknown as (event: { req: Request }) => Promise<Response>;
const userId = '3d9ebf15-e3cf-4d5a-8196-0ac2ec3b94d5';
const checkoutUrl = 'https://pancake.waffo.ai/store/vischart/checkout/cs_example';
const config = {
  environment: 'prod' as const,
  storeId: 'STO_example',
  merchantId: 'MER_example',
  privateKey: 'unused',
  products: { starter: 'PROD_starter', standard: 'PROD_standard', value: 'PROD_value' },
  returnOrigin: new URL('https://vischart.com'),
};

function post(body: unknown, authorization = 'Bearer test-token'): Promise<Response> {
  return handler({
    req: new Request('https://vischart.com/api/credits/checkout', {
      method: 'POST',
      headers: { authorization, 'content-type': 'application/json' },
      body: JSON.stringify(body),
    }),
  });
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(getAuthUserFromToken).mockImplementation(async (token) => token === 'test-token'
    ? { id: userId, app_metadata: {}, user_metadata: {}, aud: 'authenticated', created_at: '' }
    : null);
  vi.mocked(getTopupCheckoutConfig).mockReturnValue(config);
  vi.mocked(createCreditCheckout).mockResolvedValue({ checkoutUrl });
  rpc.mockResolvedValue({ data: true, error: null });
});

describe('POST /api/credits/checkout', () => {
  it('rejects a malformed Authorization header before consuming a request or starting checkout', async () => {
    const response = await post({ packId: 'starter' }, 'Basic test-token');

    expect(response.status).toBe(401);
    expect(rpc).not.toHaveBeenCalled();
    expect(createCreditCheckout).not.toHaveBeenCalled();
  });

  it('rejects an unknown pack before consuming a request', async () => {
    const response = await post({ packId: 'unknown' });

    expect(response.status).toBe(400);
    expect(rpc).not.toHaveBeenCalled();
    expect(createCreditCheckout).not.toHaveBeenCalled();
  });

  it('returns a retry time without starting checkout when the account is over the limit', async () => {
    rpc.mockResolvedValue({ data: false, error: null });

    const response = await post({ packId: 'starter' });

    expect(response.status).toBe(429);
    expect(response.headers.get('retry-after')).toBe('60');
    expect(createCreditCheckout).not.toHaveBeenCalled();
  });

  it.each([
    { data: null, error: { message: 'database offline' } },
    { data: null, error: null },
  ])('does not start checkout when the limiter cannot authorize it', async (result) => {
    rpc.mockResolvedValue(result);
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      const response = await post({ packId: 'starter' });

      expect(response.status).toBe(503);
      expect(createCreditCheckout).not.toHaveBeenCalled();
    } finally {
      log.mockRestore();
    }
  });

  it('charges the request to the authenticated account before starting checkout at the server price', async () => {
    const response = await post({ packId: 'standard', priceCents: 1, credits: 1_000_000, userId: 'other-user' });

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ checkoutUrl });
    expect(rpc).toHaveBeenCalledWith('consume_ai_rate_limit', {
      p_bucket: 'credit_checkout',
      p_limit: 6,
      p_user_id: userId,
      p_window_seconds: 60,
    });
    expect(createCreditCheckout).toHaveBeenCalledWith(config, {
      id: 'standard', name: 'Standard', priceCents: 2099, credits: 2500,
    }, userId);
    expect(rpc.mock.invocationCallOrder[0]).toBeLessThan(vi.mocked(createCreditCheckout).mock.invocationCallOrder[0]);
  });
});
