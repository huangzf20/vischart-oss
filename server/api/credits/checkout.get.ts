import { defineEventHandler } from 'nitro/h3';
import { getSupabaseAdmin } from '../../../api/_lib/supabaseAdmin';
import { getTopupCheckoutConfig } from '../../../api/_lib/waffoTopups';
import { isTopupId } from '../../../src/lib/creditPricing';
import { authenticateRequest, internalErrorResponse, json } from '../../lib/http';

const NO_CACHE = { 'cache-control': 'no-store' };

export default defineEventHandler(async ({ req }) => {
  const id = new URL(req.url).searchParams.get('id');
  if (id === null) {
    return json({ mode: getTopupCheckoutConfig()?.environment ?? null }, 200, NO_CACHE);
  }
  if (!isTopupId(id)) return json({ message: 'Invalid checkout reference.' }, 400, NO_CACHE);

  const auth = await authenticateRequest(req);
  if (auth.response) return auth.response;
  try {
    const { data, error } = await getSupabaseAdmin().from('credit_topups')
      .select('paid_at, credits, total_cents, refunded_cents')
      .eq('id', id)
      .eq('user_id', auth.user.id)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!data) return json({ message: 'This checkout was not found in your account.' }, 404, NO_CACHE);
    const refundStatus = data.refunded_cents === data.total_cents ? 'refunded' : 'partially_refunded';
    const status = data.paid_at === null ? 'pending' : data.refunded_cents === 0 ? 'paid' : refundStatus;
    return json({ status, credits: data.credits }, 200, NO_CACHE);
  } catch (error) {
    return internalErrorResponse('api/credits/checkout', error, {
      code: 'CHECKOUT_LOOKUP_FAILED',
      message: 'Could not check your payment yet.',
    });
  }
});
