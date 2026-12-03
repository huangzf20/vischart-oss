import {
  ScanAction,
  ScanReasonCode,
  ScanSemanticMode,
  WaffoPancake,
  WaffoPancakeError,
  type ScanResult,
} from '@waffo/pancake-ts';
import { getEnv } from './localEnv';

const MAX_PROMPT_CHARS = 10_000;
const SCAN_TIMEOUT_MS = 8_000;

type PromptSiftErrorCode =
  | 'PROMPT_TOO_LONG'
  | 'AI_PROMPT_BLOCKED'
  | 'AI_PROMPT_REVIEW'
  | 'AI_PROMPT_CHECK_RATE_LIMITED'
  | 'AI_PROMPT_CHECK_UNAVAILABLE';

export class PromptSiftError extends Error {
  constructor(
    readonly code: PromptSiftErrorCode,
    message: string,
    readonly status: number,
    readonly retryAfter?: string,
    readonly requestId?: string,
  ) {
    super(message);
    this.name = 'PromptSiftError';
  }
}

function unavailable(requestId?: string): PromptSiftError {
  return new PromptSiftError(
    'AI_PROMPT_CHECK_UNAVAILABLE',
    'The prompt safety check is temporarily unavailable. Try again shortly.',
    503,
    '5',
    requestId,
  );
}

export async function assertPromptAllowed(prompt: string): Promise<void> {
  const text = prompt.trim();
  if (!text || getEnv('WAFFO_PROMPT_SIFT_ENABLED') !== 'true') {
    return;
  }
  if (text.length > MAX_PROMPT_CHARS) {
    throw new PromptSiftError('PROMPT_TOO_LONG', 'Use a prompt of 10,000 characters or fewer.', 400);
  }

  const merchantId = getEnv('WAFFO_MERCHANT_ID')?.trim();
  const privateKey = getEnv('WAFFO_PRIVATE_KEY')?.trim();
  if (!merchantId || !privateKey) {
    console.warn('[prompt-sift] Merchant credentials are missing');
    throw unavailable();
  }

  let retryAfter: string | null = null;
  let verdict: ScanResult;
  try {
    const client = new WaffoPancake({
      merchantId,
      privateKey,
      fetch: async (input, init) => {
        const response = await fetch(input, {
          ...init,
          redirect: 'error',
          signal: AbortSignal.timeout(SCAN_TIMEOUT_MS),
        });
        if (response.status === 429) {
          retryAfter = response.headers.get('retry-after');
        }
        if (!response.ok) {
          throw new WaffoPancakeError(response.status, []);
        }
        return response;
      },
    });
    verdict = await client.contentSafety.scanPrompt({
      prompt: text,
      semantic: ScanSemanticMode.Enforce,
    });
  } catch (error) {
    const status = error instanceof WaffoPancakeError ? error.status : undefined;
    console.warn('[prompt-sift] Check failed', { status });
    if (status === 429) {
      throw new PromptSiftError(
        'AI_PROMPT_CHECK_RATE_LIMITED',
        'The prompt safety check is busy. Try again shortly.',
        429,
        retryAfter && /^[1-9]\d*$/.test(retryAfter) ? retryAfter : '60',
      );
    }
    throw unavailable();
  }

  const requestId = typeof verdict.requestId === 'string' && /^REQ_[a-z0-9]{1,64}$/i.test(verdict.requestId)
    ? verdict.requestId
    : undefined;
  switch (verdict.action) {
    case ScanAction.Allow:
      console.info('[prompt-sift] Allowed', { requestId });
      return;
    case ScanAction.Block:
      console.info('[prompt-sift] Blocked', { requestId });
      throw new PromptSiftError(
        'AI_PROMPT_BLOCKED', 'This prompt does not meet our usage guidelines.', 422, undefined, requestId,
      );
    case ScanAction.Review:
      console.info('[prompt-sift] Needs review', { requestId });
      if (verdict.reasonCode === ScanReasonCode.ServiceDegraded) {
        throw unavailable(requestId);
      }
      throw new PromptSiftError(
        'AI_PROMPT_REVIEW', 'This prompt needs a safety review. Try again later.', 409, undefined, requestId,
      );
    default:
      console.warn('[prompt-sift] Unrecognized verdict', { requestId });
      throw unavailable(requestId);
  }
}
