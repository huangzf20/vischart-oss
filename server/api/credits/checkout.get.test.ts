import { createClient } from '@supabase/supabase-js';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getAuthUserFromToken } from '../../../api/_lib/auth';
import { getSupabaseAdmin } from '../../../api/_lib/supabaseAdmin';
import { getTopupCheckoutConfig } from '../../../api/_lib/waffoTopups';
import checkoutGet from './checkout.get';

vi.mock('nitro/h3', () => ({ defineEventHandler: (handler: unknown) => handler }));
vi.mock('../../../api/_lib/auth', async (importOriginal) => ({
  ...await importOriginal<typeof import('../../../api/_lib/auth')>(),
  getAuthUserFromToken: vi.fn(),
}));
vi.mock('../../../api/_lib/supabaseAdmin', () => ({ getSupabaseAdmin: vi.fn() }));
vi.mock('../../../api/_lib/waffoTopups', () => ({ getTopupCheckoutConfig: vi.fn() }));

const handler = checkoutGet as unknown as (event: { req: Request }) => Promise<Response>;
const userId = '3d9ebf15-e3cf-4d5a-8196-0ac2ec3b94d5';
const otherUserId = '247b044a-d067-4d4b-aece-c49025878c7f';
const intentId = 'fe9b539b-b273-4217-b25f-eef138a303fb';
const unknownId = '5bddb609-0520-4a8e-80c8-67d6c1f667ce';
const paidAt = '2026-11-12T02:05:21.514Z';
const dbFetch = vi.fn<typeof fetch>();
const config = {
  environment: 'prod' as const,
  storeId: 'STO_example',
  merchantId: 'MER_example',
  privateKey: 'unused',
  products: { starter: 'PROD_starter', standard: 'PROD_standard', value: 'PROD_value' },
  returnOrigin: new URL('https://vischart.com'),
};

function get(id: string | null, token?: string): Promise<Response> {
  const url = new URL('https://vischart.com/api/credits/checkout');
  if (id !== null) url.searchParams.set('id', id);
  const headers = token ? { authorization: `Bearer ${token}` } : undefined;
  return handler({ req: new Request(url, { headers }) });
}

function mockTopup(row: { paid_at: string | null; total_cents: number | null; refunded_cents: number }) {
  dbFetch.mockImplementation(async (input) => {
    const url = new URL(String(input));
    if (url.searchParams.get('id') !== `eq.${intentId}` ||
      url.searchParams.get('user_id') !== `eq.${userId}`) return Response.json([]);
    return Response.json([{ ...row, credits: 1000 }]);
  });
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(getTopupCheckoutConfig).mockReturnValue(config);
  vi.mocked(getAuthUserFromToken).mockImplementation(async (token) => {
    const id = token === 'owner' ? userId : token === 'other-user' ? otherUserId : null;
    return id ? { id, app_metadata: {}, user_metadata: {}, aud: 'authenticated', created_at: '' } : null;
  });
  vi.mocked(getSupabaseAdmin).mockReturnValue(createClient('https://supabase.example', 'test-key', {
    auth: { autoRefreshToken: false, persistSession: false },
    global: { fetch: dbFetch },
  }));
});

describe('GET /api/credits/checkout', () => {
  it('reports checkout availability publicly without looking up orders', async () => {
    const response = await get(null);

    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(await response.json()).toEqual({ mode: 'prod' });
    expect(dbFetch).not.toHaveBeenCalled();
  });

  it('rejects malformed checkout IDs before authentication or database lookup', async () => {
    const response = await get('bad-id', 'owner');

    expect(response.status).toBe(400);
    expect(getAuthUserFromToken).not.toHaveBeenCalled();
    expect(dbFetch).not.toHaveBeenCalled();
  });

  it('requires authentication to query a valid checkout ID', async () => {
    const response = await get(intentId);

    expect(response.status).toBe(401);
    expect(dbFetch).not.toHaveBeenCalled();
  });

  it('gives the same response for another account’s checkout and a missing checkout', async () => {
    mockTopup({ paid_at: paidAt, total_cents: 899, refunded_cents: 0 });

    const foreign = await get(intentId, 'other-user');
    const missing = await get(unknownId, 'owner');

    expect(foreign.status).toBe(404);
    expect(missing.status).toBe(404);
    expect(foreign.headers.get('cache-control')).toBe('no-store');
    expect(await foreign.json()).toEqual(await missing.json());
  });

  it.each([
    ['pending', { paid_at: null, total_cents: null, refunded_cents: 0 }],
    ['pending', { paid_at: null, total_cents: null, refunded_cents: 125 }],
    ['paid', { paid_at: paidAt, total_cents: 899, refunded_cents: 0 }],
    ['partially_refunded', { paid_at: paidAt, total_cents: 899, refunded_cents: 125 }],
    ['refunded', { paid_at: paidAt, total_cents: 899, refunded_cents: 899 }],
  ] as const)('reports %s to the owner while preserving the purchased credits', async (status, row) => {
    mockTopup(row);

    const response = await get(intentId, 'owner');

    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(await response.json()).toEqual({ status, credits: 1000 });
  });
});
