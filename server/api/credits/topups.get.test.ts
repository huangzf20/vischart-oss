import { beforeEach, expect, it, vi } from 'vitest';
import { getAuthUserFromToken } from '../../../api/_lib/auth';
import topupsGet from './topups.get';

const db = vi.hoisted(() => ({ rows: [] as Record<string, unknown>[], error: null as null | { message: string }, reads: 0 }));
vi.mock('nitro/h3', () => ({ defineEventHandler: (handler: unknown) => handler }));
vi.mock('../../../api/_lib/auth', async (importOriginal) => ({
  ...await importOriginal<typeof import('../../../api/_lib/auth')>(),
  getAuthUserFromToken: vi.fn(),
}));
vi.mock('../../../api/_lib/waffoTopups', () => ({
  getTopupWebhookConfig: () => ({ environment: 'prod', storeId: 'STO_example' }),
}));
vi.mock('../../../api/_lib/supabaseAdmin', () => ({
  getSupabaseAdmin: () => ({ from: (table: string) => {
    if (table !== 'credit_topups') throw new Error('Unexpected table');
    db.reads++;
    let rows = db.rows;
    const query = {
      select: () => query,
      eq: (key: string, value: unknown) => { rows = rows.filter((row) => row[key] === value); return query; },
      not: (key: string, operator: string, value: unknown) => {
        if (operator !== 'is' || value !== null) throw new Error('Unexpected filter');
        rows = rows.filter((row) => row[key] !== null); return query;
      },
      order: () => query,
      range: async (from: number, to: number) => ({ data: rows.slice(from, to + 1), count: rows.length, error: db.error }),
    };
    return query;
  } }),
}));

const handler = topupsGet as unknown as (event: { req: Request }) => Promise<Response>;
const purchase = { id: 'purchase-1', user_id: 'buyer', environment: 'prod', credits: 1000, total_cents: 899, refunded_cents: 0, paid_at: '2026-11-12T02:00:00Z', product_id: 'private-product', waffo_payment_id: 'private-payment' };
function get(query = '', authorization = 'Bearer buyer-token') {
  return handler({ req: new Request('https://vischart.com/api/credits/topups' + query, { headers: { authorization } }) });
}

beforeEach(() => {
  db.rows = [purchase]; db.error = null; db.reads = 0;
  vi.mocked(getAuthUserFromToken).mockImplementation(async (token) => token === 'buyer-token'
    ? { id: 'buyer', app_metadata: {}, user_metadata: {}, aud: 'authenticated', created_at: '' } : null);
});

it('does not read payment records without authentication', async () => {
  expect((await get('', '')).status).toBe(401);
  expect(db.reads).toBe(0);
});

it('returns only the current account’s settled production purchases with no provider secrets', async () => {
  db.rows.push(
    { ...purchase, id: 'another-account', user_id: 'someone-else' },
    { ...purchase, id: 'unfinished', paid_at: null },
    { ...purchase, id: 'sandbox', environment: 'test' },
    { ...purchase, id: 'partial', refunded_cents: 100 },
    { ...purchase, id: 'refunded', refunded_cents: 899 },
  );
  const response = await get('?userId=someone-else');
  expect(response.headers.get('cache-control')).toBe('no-store');
  expect(await response.json()).toEqual({
    items: [
      { id: 'purchase-1', packName: 'Starter', credits: 1000, amountCents: 899, refundedCents: 0, paidAt: '2026-11-12T02:00:00Z', status: 'paid' },
      { id: 'partial', packName: 'Starter', credits: 1000, amountCents: 899, refundedCents: 100, paidAt: '2026-11-12T02:00:00Z', status: 'partially_refunded' },
      { id: 'refunded', packName: 'Starter', credits: 1000, amountCents: 899, refundedCents: 899, paidAt: '2026-11-12T02:00:00Z', status: 'refunded' },
    ], page: 1, pageSize: 10, total: 3,
  });
});

it('paginates the authenticated results and caps oversized page requests', async () => {
  db.rows = Array.from({ length: 62 }, (_, i) => ({ ...purchase, id: String(i) }));
  const page = await (await get('?page=2&pageSize=500')).json();
  expect(page.pageSize).toBe(50);
  expect(page.total).toBe(62);
  expect(page.items.map((item: { id: string }) => item.id)).toEqual(Array.from({ length: 12 }, (_, i) => String(i + 50)));
  const invalid = await (await get('?page=-2&pageSize=NaN')).json();
  expect(invalid.page).toBe(1);
  expect(invalid.pageSize).toBe(10);
});

it('does not expose database errors or cache an error response', async () => {
  db.error = { message: 'private database detail' };
  const log = vi.spyOn(console, 'error').mockImplementation(() => {});
  try {
    const response = await get();
    expect(response.status).toBe(500);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(await response.text()).not.toContain('private database detail');
  } finally { log.mockRestore(); }
});
