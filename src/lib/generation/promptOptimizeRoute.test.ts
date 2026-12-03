import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AiRequestType } from '../../../api/_lib/credits';

const charged: AiRequestType[] = [];
const optimizePrompt = vi.fn();

vi.mock('nitro/h3', () => ({
  defineEventHandler: (handler: (event: unknown) => unknown) => handler,
}));

vi.mock('../../../api/_lib/credits', () => ({
  withCredits: async <T>(options: { run: () => Promise<T>; type: AiRequestType }) => {
    charged.push(options.type);
    return { balance: 98, value: await options.run() };
  },
}));

vi.mock('./promptOptimize', () => ({
  optimizePrompt: (...args: unknown[]) => optimizePrompt(...args),
}));

vi.mock('../../../server/lib/http', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../server/lib/http')>();
  return {
    ...actual,
    authenticateRequest: async () => ({ user: { id: 'user-1' } }),
  };
});

const handler = (
  await import('../../../server/api/assets/optimize-prompt.post')
).default as unknown as (event: { req: Request }) => Promise<Response>;

function call(body: unknown): Promise<Response> {
  return handler({
    req: new Request('https://app.example/api/assets/optimize-prompt', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  });
}

describe('POST /api/assets/optimize-prompt', () => {
  beforeEach(() => {
    charged.length = 0;
    optimizePrompt.mockReset();
    optimizePrompt.mockResolvedValue('A polished prompt');
  });

  it('charges prompt optimization and returns the optimized prompt', async () => {
    const response = await call({ kind: 'image', prompt: '  draw a fox  ' });

    expect(response.status).toBe(200);
    expect(response.headers.get('x-credits-balance')).toBe('98');
    expect(charged).toEqual(['prompt_optimize']);
    expect(optimizePrompt).toHaveBeenCalledWith({ kind: 'image', prompt: 'draw a fox' });
    await expect(response.json()).resolves.toEqual({ prompt: 'A polished prompt' });
  });

  it('rejects invalid input before reserving credits', async () => {
    const response = await call({ kind: 'svg', prompt: 'ab' });

    expect(response.status).toBe(400);
    expect(charged).toEqual([]);
    expect(optimizePrompt).not.toHaveBeenCalled();
  });
});
