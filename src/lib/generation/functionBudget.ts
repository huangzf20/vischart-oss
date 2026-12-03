/**
 * Serverless time budget for the AI routes.
 *
 * Credits are reserved before the model call and only refunded by the catch
 * block in `withCredits`. If the platform kills the function first that code
 * never runs and the user is charged for nothing, so every model timeout must
 * expire strictly before the function does.
 *
 * `AI_FUNCTION_MAX_DURATION_SEC` is mirrored into `vercel.functionRules` in
 * vite.config.ts — change both together.
 *
 * Author: Mike
 */

export const AI_FUNCTION_MAX_DURATION_SEC = 300;

/** Headroom kept after the model returns: asset upload, DB writes, response. */
export const AI_FUNCTION_RESERVE_MS = 45_000;

export const AI_MODEL_TIMEOUT_CEILING_MS =
  AI_FUNCTION_MAX_DURATION_SEC * 1000 - AI_FUNCTION_RESERVE_MS;

/** Clamps a requested model timeout into the function budget. */
export function clampModelTimeoutMs(requestedMs: number): number {
  if (!Number.isFinite(requestedMs) || requestedMs <= 0) {
    return AI_MODEL_TIMEOUT_CEILING_MS;
  }
  return Math.min(Math.round(requestedMs), AI_MODEL_TIMEOUT_CEILING_MS);
}
