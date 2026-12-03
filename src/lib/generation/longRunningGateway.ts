import { createGateway } from 'ai';
import { Agent, fetch as undiciFetch } from 'undici';
import { AI_MODEL_TIMEOUT_CEILING_MS } from './functionBudget';

/**
 * Node's default fetch aborts a request that has not received response headers
 * yet. `generateObject` is non-streaming, so Gateway holds the HTTP response
 * until the whole skeleton is ready — a 60s headers timeout shows up on the
 * Gateway dashboard as 499 / "other side closed".
 *
 * Author: Mike
 */

const longRunningAgent = new Agent({
  bodyTimeout: AI_MODEL_TIMEOUT_CEILING_MS,
  headersTimeout: AI_MODEL_TIMEOUT_CEILING_MS,
});

export const longRunningGateway = createGateway({
  fetch: (input, init) =>
    undiciFetch(input as never, {
      ...init,
      dispatcher: longRunningAgent,
    } as never) as unknown as Promise<Response>,
});

/** Pin marketplace routing to OpenAI so `*-fast` is not remapped onto Bedrock. */
export const OPENAI_GATEWAY_ROUTING: { only: string[]; order: string[] } = {
  only: ['openai'],
  order: ['openai'],
};
