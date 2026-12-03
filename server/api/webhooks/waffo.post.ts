import { defineEventHandler } from 'nitro/h3';
import {
  applyTopupEvent,
  getTopupWebhookConfig,
  parseTopupEvent,
} from '../../../api/_lib/waffoTopups';
import { internalErrorResponse, json } from '../../lib/http';

export default defineEventHandler(async ({ req }) => {
  const config = getTopupWebhookConfig();
  if (!config) return json({ message: 'Waffo webhook is not configured.' }, 503);
  const signature = req.headers.get('x-waffo-signature');
  if (!signature) return json({ message: 'Missing Waffo signature.' }, 400);
  const body = await req.text();
  if (body.length > 64 * 1024) return json({ message: 'Webhook body is too large.' }, 413);

  let event: ReturnType<typeof parseTopupEvent>;
  try {
    event = parseTopupEvent(body, signature, config);
  } catch {
    return json({ message: 'Invalid Waffo webhook.' }, 400);
  }

  try {
    if (event) await applyTopupEvent(event, config.environment);
    return json({ received: true });
  } catch (error) {
    return internalErrorResponse('api/webhooks/waffo', error, {
      code: 'WAFFO_SETTLEMENT_FAILED',
      message: 'Could not settle the Waffo event.',
    });
  }
});
