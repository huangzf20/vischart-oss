import { beforeEach, describe, expect, it, vi } from 'vitest';

type LogRow = {
  credits_spent: number;
  error_code: string | null;
  job_id: string | null;
  quantity: number;
  request_type: string;
  status: string;
  user_id: string;
};

const state = vi.hoisted(() => ({
  balance: 100,
  insertError: null as { code?: string; message: string } | null,
  logs: [] as LogRow[],
  rateLimitAllowed: true,
  rateLimitCalls: [] as Array<Record<string, unknown>>,
}));

vi.mock('./supabaseAdmin', () => ({
  getSupabaseAdmin: () => ({
    from(table: string) {
      if (table === 'ai_request_logs') {
        return {
          insert(row: LogRow) {
            if (state.insertError) {
              return Promise.resolve({ error: state.insertError });
            }
            state.logs.push(row);
            return Promise.resolve({ error: null });
          },
        };
      }
      return {
        select: () => ({
          eq: () => ({
            single: () =>
              Promise.resolve({ data: { credits: state.balance }, error: null }),
          }),
        }),
      };
    },
    rpc(name: string, args: Record<string, unknown>) {
      if (name === 'consume_ai_rate_limit') {
        state.rateLimitCalls.push(args);
        return Promise.resolve({ data: state.rateLimitAllowed, error: null });
      }
      if (name === 'spend_user_credits') {
        const amount = Number(args.p_amount);
        if (state.balance < amount) {
          return Promise.resolve({ data: null, error: null });
        }
        state.balance -= amount;
        return Promise.resolve({ data: state.balance, error: null });
      }
      state.balance += Number(args.p_delta);
      return Promise.resolve({ data: state.balance, error: null });
    },
  }),
}));

const {
  CREDIT_COSTS,
  composeReservedPages,
  composeSettlementDelta,
  creditCostFor,
  isInsufficientCreditsError,
  logAiRequest,
  withCredits,
} = await import('./credits');
const { AI_RATE_LIMITS, isRateLimitedError } = await import('./rateLimit');

const USER = 'user-1';

beforeEach(() => {
  state.balance = 100;
  state.insertError = null;
  state.logs = [];
  state.rateLimitAllowed = true;
  state.rateLimitCalls = [];
});

describe('credit pricing', () => {
  it('matches the agreed cost per AI action', () => {
    expect(CREDIT_COSTS).toEqual({
      chart_assistant: 5,
      compose_pages: 50,
      image_edit: 40,
      image_generate: 40,
      image_utility: 5,
      prompt_optimize: 2,
      svg_generate: 55,
      text_rewrite: 1,
    });
  });

  it('multiplies compose pages by the per-page cost', () => {
    expect(creditCostFor('compose_pages', 6)).toBe(300);
    expect(creditCostFor('prompt_optimize')).toBe(2);
    expect(creditCostFor('text_rewrite')).toBe(1);
  });

  it('treats a missing or invalid quantity as one unit', () => {
    expect(creditCostFor('image_edit', 0)).toBe(40);
    expect(creditCostFor('image_edit', -3)).toBe(40);
  });
});

describe('compose reservation', () => {
  it('reserves the requested page count', () => {
    expect(composeReservedPages(6)).toBe(6);
    expect(composeReservedPages(1)).toBe(1);
  });

  it('reserves six pages when the count is decided by the model', () => {
    expect(composeReservedPages('auto')).toBe(6);
    expect(creditCostFor('compose_pages', composeReservedPages('auto'))).toBe(300);
  });

  it('refunds the unused auto reservation for one, two, or six pages', () => {
    expect(composeSettlementDelta(300, 1)).toBe(250);
    expect(composeSettlementDelta(300, 2)).toBe(200);
    expect(composeSettlementDelta(300, 6)).toBe(0);
  });

  it('rejects a settlement whose cost exceeds the reservation', () => {
    expect(() => composeSettlementDelta(50, 6)).toThrow(/reservation/i);
  });
});

describe('withCredits', () => {
  it('debits the balance and records a succeeded request', async () => {
    const result = await withCredits({
      run: async () => 'ok',
      type: 'image_generate',
      userId: USER,
    });

    expect(result).toEqual({ balance: 60, value: 'ok' });
    expect(state.balance).toBe(60);
    expect(state.logs).toHaveLength(1);
    expect(state.logs[0]).toMatchObject({
      credits_spent: 40,
      request_type: 'image_generate',
      status: 'succeeded',
    });
  });

  it('refunds and records a failed request when the AI call throws', async () => {
    await expect(
      withCredits({
        run: async () => {
          throw new Error('gateway exploded');
        },
        type: 'image_edit',
        userId: USER,
      }),
    ).rejects.toThrow('gateway exploded');

    expect(state.balance).toBe(100);
    expect(state.logs).toHaveLength(1);
    expect(state.logs[0]).toMatchObject({
      credits_spent: 0,
      request_type: 'image_edit',
      status: 'failed',
    });
  });

  it('rejects before running the AI call when the balance is too low', async () => {
    state.balance = 12;
    const run = vi.fn();

    const error = await withCredits({ run, type: 'image_generate', userId: USER }).catch(
      (thrown: unknown) => thrown,
    );

    expect(isInsufficientCreditsError(error)).toBe(true);
    expect(run).not.toHaveBeenCalled();
    expect(state.balance).toBe(12);
    expect(state.logs).toHaveLength(0);
  });

  it('reports the shortfall so the UI can prompt a top-up', async () => {
    state.balance = 12;

    const error = await withCredits({
      run: async () => 'unused',
      type: 'image_generate',
      userId: USER,
    }).catch((thrown: unknown) => thrown);

    expect(isInsufficientCreditsError(error) && error.required).toBe(40);
    expect(isInsufficientCreditsError(error) && error.balance).toBe(12);
    expect(isInsufficientCreditsError(error) && error.status).toBe(402);
  });

  it('rejects a throttled request without touching the balance', async () => {
    state.rateLimitAllowed = false;
    const run = vi.fn();

    const error = await withCredits({ run, type: 'image_generate', userId: USER }).catch(
      (thrown: unknown) => thrown,
    );

    expect(isRateLimitedError(error)).toBe(true);
    expect(isRateLimitedError(error) && error.status).toBe(429);
    expect(run).not.toHaveBeenCalled();
    expect(state.balance).toBe(100);
    expect(state.logs).toHaveLength(0);
  });

  it('counts the request against the bucket for its request type', async () => {
    await withCredits({ run: async () => 'ok', type: 'text_rewrite', userId: USER });

    expect(state.rateLimitCalls).toHaveLength(1);
    expect(state.rateLimitCalls[0]).toMatchObject({
      p_bucket: AI_RATE_LIMITS.text_rewrite.bucket,
      p_limit: AI_RATE_LIMITS.text_rewrite.limit,
      p_user_id: USER,
      p_window_seconds: AI_RATE_LIMITS.text_rewrite.windowSeconds,
    });
  });

  it('holds the balance and skips generation when an enabled safety check is unavailable', async () => {
    vi.stubEnv('WAFFO_PROMPT_SIFT_ENABLED', 'true');
    vi.stubEnv('WAFFO_PRIVATE_KEY', '');
    const run = vi.fn(async () => 'unused');
    try {
      await expect(withCredits({
        run,
        safetyPrompt: 'A landscape illustration',
        type: 'image_generate',
        userId: USER,
      })).rejects.toMatchObject({ code: 'AI_PROMPT_CHECK_UNAVAILABLE' });
      expect(run).not.toHaveBeenCalled();
      expect(state.balance).toBe(100);
      expect(state.logs).toHaveLength(0);
    } finally {
      vi.unstubAllEnvs();
    }
  });
});

describe('logAiRequest idempotency', () => {
  it('reports a duplicate job id so settlement runs only once', async () => {
    state.insertError = { code: '23505', message: 'duplicate key value' };

    await expect(
      logAiRequest({
        creditsSpent: 300,
        jobId: 'job-1',
        quantity: 6,
        status: 'succeeded',
        type: 'compose_pages',
        userId: USER,
      }),
    ).resolves.toBe(false);
  });

  it('holds back settlement when the lock row could not be written at all', async () => {
    state.insertError = { code: '08006', message: 'connection failure' };

    await expect(
      logAiRequest({
        creditsSpent: 300,
        jobId: 'job-2',
        quantity: 6,
        status: 'succeeded',
        type: 'compose_pages',
        userId: USER,
      }),
    ).resolves.toBe(false);
  });

  it('does not block a synchronous request when history cannot be written', async () => {
    state.insertError = { code: '08006', message: 'connection failure' };

    await expect(
      logAiRequest({
        creditsSpent: 1,
        status: 'succeeded',
        type: 'text_rewrite',
        userId: USER,
      }),
    ).resolves.toBe(true);
  });
});
