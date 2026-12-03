import { NoObjectGeneratedError, TypeValidationError } from 'ai';

/**
 * OpenAI structured outputs require every `properties` key in `required`.
 * Our Zod schemas use `.optional()` on purpose (compiler-filled fields).
 * Disable strict JSON Schema; Zod still validates the result on this side.
 */
export const OPENAI_OBJECT_PROVIDER_OPTIONS = {
  openai: { strictJsonSchema: false },
};

type PathSegment = string | number;
type JsonLike = null | boolean | number | string | JsonLike[] | { [key: string]: JsonLike };

interface TooBigStringIssue {
  path: PathSegment[];
  maximum: number;
}

const LOG_STRING_PREVIEW_LIMIT = 280;
const SCHEMA_ISSUE_LOG_LIMIT = 8;
const RAW_OUTPUT_LOG_LIMIT = 600;
const LARGE_MEDIA_KEYS = new Set([
  'backgroundSrc',
  'base64',
  'image',
  'src',
]);

function shouldSummarizeString(key: string | undefined, value: string): boolean {
  if (key && LARGE_MEDIA_KEYS.has(key)) {
    return value.length > LOG_STRING_PREVIEW_LIMIT;
  }

  return value.startsWith('data:image/') && value.length > LOG_STRING_PREVIEW_LIMIT;
}

function summarizeForLog(value: unknown, key?: string): JsonLike {
  if (typeof value === 'string') {
    if (!shouldSummarizeString(key, value)) {
      return value;
    }

    return {
      kind: 'string',
      length: value.length,
      preview: `${value.slice(0, LOG_STRING_PREVIEW_LIMIT)}...`,
    };
  }

  if (
    value === null ||
    typeof value === 'boolean' ||
    typeof value === 'number' ||
    typeof value === 'undefined'
  ) {
    return value ?? null;
  }

  if (Buffer.isBuffer(value)) {
    return { kind: 'buffer', bytes: value.byteLength };
  }

  if (value instanceof Uint8Array) {
    return { kind: 'uint8Array', bytes: value.byteLength };
  }

  if (Array.isArray(value)) {
    return value.map((item) => summarizeForLog(item, key));
  }

  if (typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>).map(([key, item]) => [
        key,
        summarizeForLog(item, key),
      ]),
    );
  }

  return String(value);
}

function productionAiLogMetadata(kind: 'input' | 'output', payload: unknown): JsonLike {
  if (!payload || typeof payload !== 'object') {
    return { kind: typeof payload };
  }
  const record = payload as Record<string, unknown>;
  const response =
    record.response && typeof record.response === 'object'
      ? (record.response as Record<string, unknown>)
      : null;
  const metadata: Record<string, JsonLike> = { kind };

  const model = record.model ?? response?.modelId;
  if (typeof model === 'string') {
    metadata.model = model;
  }
  if (typeof record.schema === 'string') {
    metadata.schema = record.schema;
  }
  if (typeof record.finishReason === 'string') {
    metadata.finishReason = record.finishReason;
  }
  if (record.usage && typeof record.usage === 'object') {
    metadata.usage = summarizeForLog(record.usage);
  }
  if (typeof response?.id === 'string') {
    metadata.responseId = response.id;
  }
  if (Array.isArray(record.images)) {
    metadata.imageCount = record.images.length;
  }
  if (Array.isArray(record.warnings)) {
    metadata.warningCount = record.warnings.length;
  }
  return metadata;
}

function logAiCall(prefix: string, kind: 'input' | 'output', label: string, payload: unknown): void {
  const loggedPayload =
    process.env.NODE_ENV === 'production'
      ? productionAiLogMetadata(kind, payload)
      : summarizeForLog(payload);
  // Node's console truncates nested objects as `[Object]` at default depth;
  // stringify so protocol/result trees print in full (media strings still summarized).
  console.info(
    `${prefix} AI call ${kind}\n${JSON.stringify(
      { label, payload: loggedPayload },
      null,
      2,
    )}`,
  );
}

export function logAiCallInput(prefix: string, label: string, payload: unknown): void {
  logAiCall(prefix, 'input', label, payload);
}

export function logAiCallOutput(prefix: string, label: string, payload: unknown): void {
  logAiCall(prefix, 'output', label, payload);
}

export function hasGatewayCredentials(): boolean {
  return Boolean(process.env.AI_GATEWAY_API_KEY || process.env.VERCEL_OIDC_TOKEN);
}

export function formatGatewayError(error: unknown): string {
  if (!(error instanceof Error)) {
    return String(error);
  }
  if (process.env.NODE_ENV === 'production') {
    return `${error.name}: ${error.message.split('\n')[0]}`;
  }

  const parts = [error.stack ?? error.message];

  let cause = (error as { cause?: unknown }).cause;
  let depth = 0;
  while (cause && depth < 5) {
    if (cause instanceof Error) {
      parts.push(`Caused by: ${cause.stack ?? cause.message}`);
      cause = (cause as { cause?: unknown }).cause;
    } else {
      parts.push(`Caused by: ${JSON.stringify(cause)}`);
      cause = undefined;
    }
    depth += 1;
  }

  const rawText = (error as { text?: unknown }).text;
  if (typeof rawText === 'string' && rawText.length > 0) {
    parts.push(`Raw model output (truncated): ${rawText.slice(0, 4000)}`);
  }

  return parts.join('\n');
}

interface SchemaIssue {
  path: PathSegment[];
  message: string;
}

function extractSchemaIssues(error: unknown, depth = 0): SchemaIssue[] {
  if (!error || typeof error !== 'object' || depth > 5) {
    return [];
  }

  const issues = (error as { issues?: unknown }).issues;
  if (Array.isArray(issues)) {
    return issues.flatMap((issue) => {
      if (!issue || typeof issue !== 'object') {
        return [];
      }
      const path = (issue as { path?: unknown }).path;
      const message = (issue as { message?: unknown }).message;
      return [
        {
          path: Array.isArray(path) ? (path as PathSegment[]) : [],
          message: typeof message === 'string' ? message : 'invalid',
        },
      ];
    });
  }

  return extractSchemaIssues((error as { cause?: unknown }).cause, depth + 1);
}

/**
 * `NoObjectGeneratedError` carries the whole rejected value in its message, so
 * logging the error object hides the part that matters: `util.inspect` truncates
 * the string at ~10k characters and the schema issues sit at the far end. Lead
 * with why it was rejected, and keep the raw output to a readable sample.
 */
export function describeObjectGenerationFailure(error: unknown): string {
  if (!NoObjectGeneratedError.isInstance(error)) {
    return formatGatewayError(error);
  }

  const usage = error.usage;
  const parts = [
    `${error.name}: ${error.message.split('\n')[0]}`,
    `finishReason=${error.finishReason ?? 'unknown'} inputTokens=${usage?.inputTokens ?? '?'} outputTokens=${usage?.outputTokens ?? '?'} textChars=${error.text?.length ?? 0}`,
  ];

  const issues = extractSchemaIssues(error.cause);
  if (issues.length > 0) {
    parts.push(
      `schema issues (${Math.min(issues.length, SCHEMA_ISSUE_LOG_LIMIT)} of ${issues.length}):`,
      ...issues
        .slice(0, SCHEMA_ISSUE_LOG_LIMIT)
        .map((issue) => `  ${issue.path.join('.') || '<root>'}: ${issue.message}`),
    );
  }

  if (error.text && process.env.NODE_ENV !== 'production') {
    parts.push(`raw output head: ${error.text.slice(0, RAW_OUTPUT_LOG_LIMIT)}`);
  }

  return parts.join('\n');
}

function extractTooBigStringIssues(cause: unknown): TooBigStringIssue[] {
  if (!cause || typeof cause !== 'object' || !('issues' in cause)) {
    return [];
  }

  const issues = (cause as { issues?: unknown }).issues;
  if (!Array.isArray(issues)) {
    return [];
  }

  return issues.filter(
    (issue): issue is TooBigStringIssue =>
      Boolean(issue) &&
      typeof issue === 'object' &&
      (issue as { code?: unknown }).code === 'too_big' &&
      (issue as { type?: unknown }).type === 'string' &&
      typeof (issue as { maximum?: unknown }).maximum === 'number' &&
      Array.isArray((issue as { path?: unknown }).path),
  );
}

function getAtPath(root: unknown, path: PathSegment[]): unknown {
  let current: unknown = root;
  for (const segment of path) {
    if (current == null) return undefined;
    current = (current as Record<PathSegment, unknown>)[segment];
  }
  return current;
}

function setAtPath(root: unknown, path: PathSegment[], value: unknown): void {
  let current: unknown = root;
  for (let i = 0; i < path.length - 1; i += 1) {
    if (current == null) return;
    current = (current as Record<PathSegment, unknown>)[path[i]];
  }
  const lastKey = path[path.length - 1];
  if (current != null && lastKey !== undefined) {
    (current as Record<PathSegment, unknown>)[lastKey] = value;
  }
}

/**
 * Safety net: if the model overshoots a schema string limit despite the prompt
 * guidance, truncate the offending string(s) in place and retry validation
 * instead of failing the whole generation.
 */
export async function repairOverlongStrings({
  text,
  error,
}: {
  text: string;
  error: Error;
}): Promise<string | null> {
  if (!TypeValidationError.isInstance(error)) {
    return null;
  }

  const issues = extractTooBigStringIssues((error as { cause?: unknown }).cause);
  if (issues.length === 0) {
    return null;
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return null;
  }

  let repairedAny = false;
  for (const issue of issues) {
    const current = getAtPath(parsed, issue.path);
    if (typeof current !== 'string' || current.length <= issue.maximum) {
      continue;
    }
    setAtPath(parsed, issue.path, current.slice(0, issue.maximum).trimEnd());
    repairedAny = true;
  }

  if (!repairedAny) {
    return null;
  }

  console.warn(`[gateway] Repaired ${issues.length} over-length string(s) before retry.`);
  return JSON.stringify(parsed);
}

/** Keys whose value is free text by design, so a JSON-looking one is content. */
const TEXT_VALUE_KEYS = new Set([
  'alt',
  'content',
  'description',
  'hint',
  'name',
  'prompt',
  'src',
  'styleName',
  'title',
  'value',
]);

function unwrapStringifiedSubtrees(
  node: unknown,
  key: string | undefined,
  state: { count: number },
): unknown {
  if (typeof node === 'string') {
    if (key !== undefined && TEXT_VALUE_KEYS.has(key)) {
      return node;
    }
    const trimmed = node.trim();
    const looksLikeJson =
      (trimmed.startsWith('{') && trimmed.endsWith('}')) ||
      (trimmed.startsWith('[') && trimmed.endsWith(']'));
    if (!looksLikeJson) {
      return node;
    }
    try {
      const parsed: unknown = JSON.parse(trimmed);
      if (parsed === null || typeof parsed !== 'object') {
        return node;
      }
      state.count += 1;
      return unwrapStringifiedSubtrees(parsed, key, state);
    } catch {
      return node;
    }
  }

  if (Array.isArray(node)) {
    return node.map((item) => unwrapStringifiedSubtrees(item, key, state));
  }

  if (node !== null && typeof node === 'object') {
    return Object.fromEntries(
      Object.entries(node as Record<string, unknown>).map(([entryKey, value]) => [
        entryKey,
        unwrapStringifiedSubtrees(value, entryKey, state),
      ]),
    );
  }

  return node;
}

/**
 * Large nested schemas tempt some models to serialise a whole subtree instead of
 * emitting it inline — `"slide": "{\"elements\":[…]}"`. Parse those back into real
 * objects so one packaging slip does not throw away an otherwise good answer.
 *
 * Only well-formed inner JSON can be recovered: a model that hand-escapes a
 * 12KB string usually also mis-escapes it somewhere, which is why the prompt
 * asks for nested JSON instead of relying on this.
 */
export async function repairStringifiedSubtrees({
  text,
  error,
}: {
  text: string;
  error: Error;
}): Promise<string | null> {
  if (!TypeValidationError.isInstance(error)) {
    return null;
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return null;
  }

  const state = { count: 0 };
  const repaired = unwrapStringifiedSubtrees(parsed, undefined, state);
  if (state.count === 0) {
    return null;
  }

  console.warn(`[gateway] Unwrapped ${state.count} stringified JSON subtree(s) before retry.`);
  return JSON.stringify(repaired);
}

type RepairText = (options: { text: string; error: Error }) => Promise<string | null>;

/** Runs repairs in order, feeding each one the previous result. */
export function composeRepairText(...repairs: RepairText[]): RepairText {
  return async ({ text, error }) => {
    let current = text;
    let repaired = false;
    for (const repair of repairs) {
      const next = await repair({ text: current, error });
      if (next !== null) {
        current = next;
        repaired = true;
      }
    }
    return repaired ? current : null;
  };
}

/** Default `repairText` for object generation: unwrap first, then trim. */
export const repairModelJson = composeRepairText(
  repairStringifiedSubtrees,
  repairOverlongStrings,
);
