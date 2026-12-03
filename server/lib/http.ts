import type { User } from '@supabase/supabase-js';
import {
  getAuthUserFromToken,
  getBearerTokenFromHeader,
} from '../../api/_lib/auth';
import { isInsufficientCreditsError } from '../../api/_lib/credits';
import { PromptSiftError } from '../../api/_lib/promptSift';
import { isRateLimitedError } from '../../api/_lib/rateLimit';
import { isGenerationError } from '../../src/lib/generation/errors';

/**
 * Endpoints report the post-request balance through this header so response
 * bodies stay unchanged for existing clients.
 */
export const CREDITS_BALANCE_HEADER = 'x-credits-balance';

export function json(body: unknown, status = 200, headers?: HeadersInit): Response {
  const responseHeaders = new Headers(headers);
  responseHeaders.set('content-type', 'application/json');
  return new Response(JSON.stringify(body), {
    headers: responseHeaders,
    status,
  });
}

export function creditsHeader(balance: number | null | undefined): HeadersInit | undefined {
  return typeof balance === 'number' ? { [CREDITS_BALANCE_HEADER]: String(balance) } : undefined;
}

/**
 * Maps failures from the balance, rate limit, and safety checks to responses.
 */
export function aiGuardResponse(error: unknown): Response | null {
  if (isInsufficientCreditsError(error)) {
    return json(
      {
        code: error.code,
        message: error.message,
        required: error.required,
        balance: error.balance,
      },
      error.status,
      creditsHeader(error.balance),
    );
  }

  if (isRateLimitedError(error)) {
    return json({ code: error.code, message: error.message }, error.status, {
      'retry-after': String(error.retryAfterSeconds),
    });
  }

  if (error instanceof PromptSiftError) {
    return json(
      { code: error.code, message: error.message, requestId: error.requestId },
      error.status,
      error.retryAfter ? { 'retry-after': error.retryAfter } : undefined,
    );
  }

  return null;
}

/**
 * Thrown text is never safe to echo: Supabase messages carry table and
 * constraint names, and Gateway messages carry model ids and quota detail. Only
 * the curated error types below are written by us for the user to read.
 */
export function isPublicError(error: unknown): boolean {
  return (
    isGenerationError(error) || isInsufficientCreditsError(error) || isRateLimitedError(error)
  );
}

export function publicErrorMessage(error: unknown, fallback: string): string {
  return isPublicError(error) && error instanceof Error ? error.message : fallback;
}

/**
 * Terminal handler for an unexpected failure: the detail goes to the function
 * log, the client gets a fixed sentence and a stable code.
 */
export function internalErrorResponse(
  scope: string,
  error: unknown,
  fallback: { code: string; message: string; status?: number },
  context?: Record<string, unknown>,
): Response {
  console.error(`[${scope}] failed`, { error, ...context });
  return json(
    { code: fallback.code, message: fallback.message },
    fallback.status ?? 500,
  );
}

export async function authenticateRequest(
  request: Request,
): Promise<{ response: Response; user?: never } | { response?: never; user: User }> {
  try {
    const token = getBearerTokenFromHeader(request.headers.get('authorization'));
    const user = await getAuthUserFromToken(token);
    if (!user) {
      return {
        response: json({ code: 'UNAUTHORIZED', message: 'Sign in required.' }, 401),
      };
    }
    return { user };
  } catch (error) {
    return {
      response: internalErrorResponse('api/auth', error, {
        code: 'AUTH_NOT_CONFIGURED',
        message: 'Auth is not configured.',
        status: 503,
      }),
    };
  }
}
