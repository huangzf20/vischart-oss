import { afterEach, describe, expect, it } from 'vitest';
import { AI_MODEL_TIMEOUT_CEILING_MS } from './functionBudget';
import { resolveImageTimeoutMs } from './imageGen';

describe('resolveImageTimeoutMs', () => {
  const original = process.env.IMAGE_GENERATION_TIMEOUT_MS;

  afterEach(() => {
    if (original === undefined) {
      delete process.env.IMAGE_GENERATION_TIMEOUT_MS;
    } else {
      process.env.IMAGE_GENERATION_TIMEOUT_MS = original;
    }
  });

  it('caps seedream at the function budget instead of its 5 minute default', () => {
    delete process.env.IMAGE_GENERATION_TIMEOUT_MS;
    expect(resolveImageTimeoutMs('bytedance/seedream-5.0-pro')).toBe(
      AI_MODEL_TIMEOUT_CEILING_MS,
    );
  });

  it('keeps 2 minutes for non-seedream models', () => {
    delete process.env.IMAGE_GENERATION_TIMEOUT_MS;
    expect(resolveImageTimeoutMs('openai/gpt-image-2')).toBe(120_000);
  });

  it('lets IMAGE_GENERATION_TIMEOUT_MS override any model', () => {
    process.env.IMAGE_GENERATION_TIMEOUT_MS = '180000';
    expect(resolveImageTimeoutMs('bytedance/seedream-5.0-pro')).toBe(180_000);
  });

  it('caps an oversized env override so the refund path can still run', () => {
    process.env.IMAGE_GENERATION_TIMEOUT_MS = '900000';
    expect(resolveImageTimeoutMs('openai/gpt-image-2')).toBe(AI_MODEL_TIMEOUT_CEILING_MS);
  });

  it('leaves headroom below the function limit', () => {
    expect(AI_MODEL_TIMEOUT_CEILING_MS).toBeLessThan(300 * 1000);
  });
});
