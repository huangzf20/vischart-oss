import { assertAiRateLimit } from './rateLimit';
import { assertPromptAllowed } from './promptSift';
import { getSupabaseAdmin } from './supabaseAdmin';
import { safeGenerationFailureForCode } from '../../src/lib/generation/errors';
import { CREDIT_COSTS, type AiRequestType } from '../../src/lib/creditPricing';

/**
 * Credit pricing and balance operations for AI endpoints.
 * Author: Mike
 */

export { AI_REQUEST_TYPES, CREDIT_COSTS, type AiRequestType } from '../../src/lib/creditPricing';

/** One-time balance for newly created profiles (not a monthly refill). Keep in sync with profiles.credits default. */
export const NEW_USER_CREDIT_GRANT = 100;

export function creditCostFor(type: AiRequestType, quantity = 1): number {
  return CREDIT_COSTS[type] * Math.max(1, Math.round(quantity));
}

/**
 * Compose runs asynchronously and an "auto" page count is only known once the
 * model has planned the deck, so Auto reserves its maximum six pages.
 */
export const COMPOSE_AUTO_RESERVED_PAGES = 6;

export function composeReservedPages(pageCount: number | 'auto'): number {
  if (pageCount === 'auto') {
    return COMPOSE_AUTO_RESERVED_PAGES;
  }
  const pages = Math.round(Number(pageCount));
  return Number.isFinite(pages) && pages > 0 ? pages : COMPOSE_AUTO_RESERVED_PAGES;
}

/**
 * Balance delta applied at settlement. Compose may only refund an existing
 * reservation; charging beyond it would break the no-negative-balance invariant.
 */
export function composeSettlementDelta(reservedCredits: number, actualPages: number): number {
  const cost = creditCostFor('compose_pages', actualPages);
  if (cost > reservedCredits) {
    throw new Error('Compose cost exceeds its credit reservation.');
  }
  return reservedCredits - cost;
}

function firstRpcRow<T>(data: unknown, operation: string): T {
  const row = Array.isArray(data) ? data[0] : data;
  if (!row || typeof row !== 'object') {
    throw new Error(`${operation} returned no result.`);
  }
  return row as T;
}

export type SettleComposeResult = {
  balance: number;
  settled: boolean;
  status: 'queued' | 'running' | 'failed' | 'succeeded';
};

/**
 * Atomically adjusts the reserved balance, writes the ledger row, and moves
 * the job/project to their terminal state. The unique ledger job id makes
 * workflow retries harmless.
 */
export async function settleComposeCredits(params: {
  actualPages: number | null;
  errorCode: string | null;
  failureStage: 'before_start' | 'workflow';
  jobId: string;
  success: boolean;
  userId: string;
  warnings: string[];
}): Promise<SettleComposeResult> {
  const safeFailure = params.success
    ? null
    : safeGenerationFailureForCode(params.errorCode);
  const { data, error } = await getSupabaseAdmin().rpc('settle_compose_credits', {
    p_actual_pages: params.actualPages,
    p_error_code: safeFailure?.code ?? null,
    p_error_message: safeFailure?.message ?? null,
    p_failure_stage: params.failureStage,
    p_job_id: params.jobId,
    p_success: params.success,
    p_user_id: params.userId,
    p_warnings: params.warnings,
  });
  if (error) {
    throw new Error(`Could not settle Compose credits: ${error.message}`);
  }
  const row = firstRpcRow<{
    balance: number | string;
    settled: boolean;
    job_status: SettleComposeResult['status'];
  }>(data, 'Compose settlement');
  return {
    balance: Number(row.balance),
    settled: row.settled,
    status: row.job_status,
  };
}

export async function claimComposeJob(params: {
  jobId: string;
  userId: string;
}): Promise<boolean> {
  const { data, error } = await getSupabaseAdmin().rpc('claim_compose_job', {
    p_job_id: params.jobId,
    p_user_id: params.userId,
  });
  if (error) {
    throw new Error(`Could not claim Compose job: ${error.message}`);
  }
  return firstRpcRow<{ claimed: boolean }>(data, 'Compose claim').claimed === true;
}

export class InsufficientCreditsError extends Error {
  readonly code = 'INSUFFICIENT_CREDITS';
  readonly status = 402;
  readonly required: number;
  readonly balance: number;

  constructor(required: number, balance: number) {
    super(
      `Not enough credits. This action needs ${required} credit${
        required === 1 ? '' : 's'
      }, and you have ${balance}. Contact your workspace administrator for more credits.`,
    );
    this.name = 'InsufficientCreditsError';
    this.required = required;
    this.balance = balance;
  }
}

export function isInsufficientCreditsError(
  error: unknown,
): error is InsufficientCreditsError {
  return error instanceof InsufficientCreditsError;
}

export async function getCreditBalance(userId: string): Promise<number> {
  const { data, error } = await getSupabaseAdmin()
    .from('profiles')
    .select('credits')
    .eq('id', userId)
    .single();
  if (error) {
    throw new Error(`Could not read credit balance: ${error.message}`);
  }
  return Number(data?.credits ?? 0);
}

/**
 * Atomically checks and debits the balance.
 * Throws InsufficientCreditsError when the balance cannot cover the amount.
 */
export async function spendCredits(userId: string, amount: number): Promise<number> {
  if (amount <= 0) {
    return getCreditBalance(userId);
  }

  const { data, error } = await getSupabaseAdmin().rpc('spend_user_credits', {
    p_amount: amount,
    p_user_id: userId,
  });
  if (error) {
    throw new Error(`Could not reserve credits: ${error.message}`);
  }
  if (data === null || data === undefined) {
    throw new InsufficientCreditsError(amount, await getCreditBalance(userId));
  }
  return Number(data);
}

/** Unconditional balance adjustment. A negative delta may overdraw the balance. */
export async function adjustCredits(userId: string, delta: number): Promise<number> {
  if (delta === 0) {
    return getCreditBalance(userId);
  }

  const { data, error } = await getSupabaseAdmin().rpc('adjust_user_credits', {
    p_delta: delta,
    p_user_id: userId,
  });
  if (error) {
    throw new Error(`Could not adjust credits: ${error.message}`);
  }
  return Number(data ?? 0);
}

export async function refundCredits(userId: string, amount: number): Promise<number> {
  return adjustCredits(userId, Math.abs(amount));
}

export type AiRequestLogEntry = {
  creditsSpent: number;
  errorCode?: string | null;
  errorMessage?: string | null;
  jobId?: string | null;
  quantity?: number;
  status: 'succeeded' | 'failed';
  type: AiRequestType;
  userId: string;
};

/**
 * Writes the request history row.
 *
 * For entries carrying a job id the insert doubles as the idempotency lock for
 * a retryable workflow step, so any failure returns false and the caller must
 * leave the balance alone. Without a job id the history is best-effort: a write
 * failure is logged and reported as success so it cannot fail a paid request.
 */
export async function logAiRequest(entry: AiRequestLogEntry): Promise<boolean> {
  const { error } = await getSupabaseAdmin().from('ai_request_logs').insert({
    credits_spent: entry.creditsSpent,
    error_code: entry.errorCode ?? null,
    error_message: entry.errorMessage ?? null,
    job_id: entry.jobId ?? null,
    quantity: entry.quantity ?? 1,
    request_type: entry.type,
    status: entry.status,
    user_id: entry.userId,
  });

  if (!error) {
    return true;
  }

  // 23505 = unique_violation on job_id, meaning this job was already settled.
  if (error.code !== '23505') {
    console.error('[credits] Failed to write ai request log', {
      error: error.message,
      type: entry.type,
      userId: entry.userId,
    });
  }

  return entry.jobId ? false : true;
}

export type WithCreditsResult<T> = {
  balance: number;
  value: T;
};

/**
 * Checks the rate limit, reserves credits, runs the AI work, then either
 * records the spend or refunds it. Any error thrown by `run` refunds the
 * reservation and is re-thrown.
 */
export async function withCredits<T>(params: {
  quantity?: number;
  run: () => Promise<T>;
  safetyPrompt?: string;
  type: AiRequestType;
  userId: string;
}): Promise<WithCreditsResult<T>> {
  const { quantity = 1, run, safetyPrompt, type, userId } = params;
  // Before the debit so a throttled request never touches the balance.
  await assertAiRateLimit(userId, type);
  if (safetyPrompt !== undefined) {
    await assertPromptAllowed(safetyPrompt);
  }
  const cost = creditCostFor(type, quantity);
  const balance = await spendCredits(userId, cost);

  try {
    const value = await run();
    await logAiRequest({
      creditsSpent: cost,
      quantity,
      status: 'succeeded',
      type,
      userId,
    });
    return { balance, value };
  } catch (error) {
    await refundCredits(userId, cost);
    await logAiRequest({
      creditsSpent: 0,
      errorCode: readErrorCode(error),
      errorMessage: error instanceof Error ? error.message : String(error),
      quantity,
      status: 'failed',
      type,
      userId,
    });
    throw error;
  }
}

export function readErrorCode(error: unknown): string | null {
  if (error && typeof error === 'object' && 'code' in error) {
    const code = (error as { code?: unknown }).code;
    return typeof code === 'string' ? code : null;
  }
  return null;
}
