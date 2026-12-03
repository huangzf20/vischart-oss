import { defineEventHandler } from 'nitro/h3';
import { CREDIT_COSTS, getCreditBalance } from '../../../api/_lib/credits';
import {
  authenticateRequest,
  creditsHeader,
  internalErrorResponse,
  json,
} from '../../lib/http';

/**
 * Current balance plus the server-owned pricing table, so the UI never hardcodes costs.
 * Author: Mike
 */
export default defineEventHandler(async (event) => {
  const auth = await authenticateRequest(event.req);
  if (auth.response) {
    return auth.response;
  }

  try {
    const balance = await getCreditBalance(auth.user.id);
    return json({ balance, costs: CREDIT_COSTS }, 200, creditsHeader(balance));
  } catch (error) {
    return internalErrorResponse(
      'api/credits/summary',
      error,
      { code: 'CREDITS_SUMMARY_FAILED', message: 'Could not load credits.' },
      { userId: auth.user.id },
    );
  }
});
