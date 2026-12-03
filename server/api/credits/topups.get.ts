import { defineEventHandler } from 'nitro/h3';
import { getSupabaseAdmin } from '../../../api/_lib/supabaseAdmin';
import { getTopupWebhookConfig } from '../../../api/_lib/waffoTopups';
import { CREDIT_PACKS } from '../../../src/lib/creditPricing';
import type { TopupHistoryPage } from '../../../src/lib/topupHistory';
import { authenticateRequest, internalErrorResponse, json } from '../../lib/http';

const NO_CACHE = { 'cache-control': 'no-store' };

function positiveInt(value: string | null, fallback: number, max: number) {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed >= 1 ? Math.min(Math.floor(parsed), max) : fallback;
}

export default defineEventHandler(async ({ req }) => {
  const auth = await authenticateRequest(req);
  if (auth.response) {
    auth.response.headers.set('cache-control', 'no-store');
    return auth.response;
  }

  try {
    const config = getTopupWebhookConfig();
    if (!config) return json({ message: 'Top-up history is temporarily unavailable.' }, 503, NO_CACHE);
    const url = new URL(req.url);
    const page = positiveInt(url.searchParams.get('page'), 1, 10_000);
    const pageSize = positiveInt(url.searchParams.get('pageSize'), 10, 50);
    const from = (page - 1) * pageSize;
    const { data, count, error } = await getSupabaseAdmin().from('credit_topups')
      .select('id, credits, total_cents, refunded_cents, paid_at', { count: 'exact' })
      .eq('user_id', auth.user.id)
      .eq('environment', config.environment)
      .not('paid_at', 'is', null)
      .order('paid_at', { ascending: false })
      .order('id', { ascending: false })
      .range(from, from + pageSize - 1);
    if (error) throw new Error(error.message);

    const result: TopupHistoryPage = {
      items: (data ?? []).map((row) => ({
        id: row.id,
        packName: CREDIT_PACKS.find((pack) => pack.credits === row.credits)?.name ?? 'Credit pack',
        credits: row.credits,
        amountCents: row.total_cents,
        refundedCents: row.refunded_cents,
        paidAt: row.paid_at,
        status: row.refunded_cents === row.total_cents ? 'refunded'
          : row.refunded_cents > 0 ? 'partially_refunded' : 'paid',
      })),
      page,
      pageSize,
      total: count ?? 0,
    };
    return json(result, 200, NO_CACHE);
  } catch (error) {
    const response = internalErrorResponse('api/credits/topups', error, {
      code: 'TOPUP_HISTORY_FAILED', message: 'Could not load top-up history.',
    });
    response.headers.set('cache-control', 'no-store');
    return response;
  }
});
