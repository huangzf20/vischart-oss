import { defineEventHandler } from 'nitro/h3';
import { getSupabaseAdmin } from '../../../api/_lib/supabaseAdmin';
import { createCreditCheckout, getTopupCheckoutConfig } from '../../../api/_lib/waffoTopups';
import { findCreditPack } from '../../../src/lib/creditPricing';
import { authenticateRequest, internalErrorResponse, json } from '../../lib/http';

const CHECKOUT_LIMIT = 6;
const CHECKOUT_WINDOW_SECONDS = 60;

export default defineEventHandler(async ({ req }) => {
  const auth = await authenticateRequest(req);
  if (auth.response) return auth.response;

  const body = await req.json().catch(() => null) as { packId?: unknown } | null;
  const pack = findCreditPack(body?.packId);
  if (!pack) return json({ message: 'Choose an available credit pack.' }, 400);

  const config = getTopupCheckoutConfig();
  if (!config) return json({ message: 'Credit top-ups are not available yet.' }, 503);

  try {
    const { data, error } = await getSupabaseAdmin().rpc('consume_ai_rate_limit', {
      p_user_id: auth.user.id,
      p_bucket: 'credit_checkout',
      p_limit: CHECKOUT_LIMIT,
      p_window_seconds: CHECKOUT_WINDOW_SECONDS,
    });
    if (error) throw new Error(error.message);
    if (data === false) {
      return json({ code: 'RATE_LIMITED', message: 'Too many checkout attempts. Try again in a minute.' }, 429, {
        'cache-control': 'no-store',
        'retry-after': String(CHECKOUT_WINDOW_SECONDS),
      });
    }
    if (data !== true) throw new Error('Unexpected checkout rate limit response.');
  } catch (error) {
    return internalErrorResponse('api/credits/checkout/rate-limit', error, {
      code: 'CHECKOUT_UNAVAILABLE',
      message: 'Checkout is temporarily unavailable. Please try again.',
      status: 503,
    });
  }

  try {
    const checkout = await createCreditCheckout(config, pack, auth.user.id);
    return json(checkout, 200, { 'cache-control': 'no-store' });
  } catch (error) {
    return internalErrorResponse('api/credits/checkout', error, {
      code: 'CHECKOUT_FAILED',
      message: 'Could not start checkout. Please try again.',
    });
  }
});
