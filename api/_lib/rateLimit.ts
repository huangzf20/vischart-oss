import type { AiRequestType } from './credits';
import { getSupabaseAdmin } from './supabaseAdmin';

/**
 * Per-user rate limits for the AI endpoints.
 *
 * The credit balance already caps total spend, but it does not stop a client
 * from firing many requests at once — which multiplies Gateway cost and
 * function concurrency for a single user. Limits are sized well above what a
 * person can trigger by hand, so hitting one means something is looping.
 *
 * Author: Mike
 */

export type AiRateLimitRule = {
  bucket: string;
  limit: number;
  windowSeconds: number;
};

const IMAGE_RULE: AiRateLimitRule = { bucket: 'image', limit: 10, windowSeconds: 60 };
const TEXT_RULE: AiRateLimitRule = { bucket: 'text', limit: 20, windowSeconds: 60 };

export const AI_RATE_LIMITS: Record<AiRequestType, AiRateLimitRule> = {
  chart_assistant: TEXT_RULE,
  compose_pages: { bucket: 'compose', limit: 5, windowSeconds: 60 },
  image_edit: IMAGE_RULE,
  image_generate: IMAGE_RULE,
  image_utility: IMAGE_RULE,
  prompt_optimize: TEXT_RULE,
  svg_generate: IMAGE_RULE,
  text_rewrite: TEXT_RULE,
};

export class RateLimitedError extends Error {
  readonly code = 'RATE_LIMITED';
  readonly status = 429;
  readonly retryAfterSeconds: number;

  constructor(retryAfterSeconds: number) {
    super('Too many AI requests. Wait a moment and try again.');
    this.name = 'RateLimitedError';
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

export function isRateLimitedError(error: unknown): error is RateLimitedError {
  return error instanceof RateLimitedError;
}

/**
 * Counts one request against the user's budget.
 *
 * Fails open: if the limiter itself errors we let the request through rather
 * than taking the product down, and log it so the outage is visible.
 */
export async function consumeAiRateLimit(
  userId: string,
  type: AiRequestType,
): Promise<{ allowed: boolean; rule: AiRateLimitRule }> {
  const rule = AI_RATE_LIMITS[type];

  const { data, error } = await getSupabaseAdmin().rpc('consume_ai_rate_limit', {
    p_bucket: rule.bucket,
    p_limit: rule.limit,
    p_user_id: userId,
    p_window_seconds: rule.windowSeconds,
  });

  if (error) {
    console.error('[rateLimit] check failed, allowing request', {
      bucket: rule.bucket,
      error: error.message,
      userId,
    });
    return { allowed: true, rule };
  }

  return { allowed: data !== false, rule };
}

/** Throws `RateLimitedError` when the user is over budget. */
export async function assertAiRateLimit(userId: string, type: AiRequestType): Promise<void> {
  const { allowed, rule } = await consumeAiRateLimit(userId, type);
  if (!allowed) {
    throw new RateLimitedError(rule.windowSeconds);
  }
}
