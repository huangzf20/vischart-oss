/**
 * Shared validation helpers for user feedback submissions.
 * Author: Mike
 */

export const FEEDBACK_DAILY_LIMIT = 5;
export const FEEDBACK_CONTENT_MAX_CHARS = 5000;
export const FEEDBACK_ATTACHMENT_MAX_BYTES = 10 * 1024 * 1024;
export const FEEDBACK_ATTACHMENTS_BUCKET = 'feedback-attachments';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Marks the messages that are written for the submitter to read. */
export class FeedbackValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'FeedbackValidationError';
  }
}

export function isFeedbackValidationError(
  error: unknown,
): error is FeedbackValidationError {
  return error instanceof FeedbackValidationError;
}

export type FeedbackAttachmentInput = {
  name: string;
  type: string;
  size: number;
  arrayBuffer: () => Promise<ArrayBuffer>;
};

export type ParsedFeedbackFields = {
  email: string;
  content: string;
  attachment: FeedbackAttachmentInput | null;
};

export function startOfUtcDay(now: Date = new Date()): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
}

export function sanitizeAttachmentFilename(raw: string): string {
  const base = raw.split(/[/\\]/).pop()?.trim() ?? '';
  const cleaned = base.replace(/[^a-zA-Z0-9._-]+/g, '_').replace(/^\.+/, '');
  return cleaned.slice(0, 180) || 'attachment';
}

export function parseFeedbackFields(input: {
  email: unknown;
  content: unknown;
  attachment?: FeedbackAttachmentInput | null;
}): ParsedFeedbackFields {
  const email = typeof input.email === 'string' ? input.email.trim() : '';
  if (!email || !EMAIL_RE.test(email)) {
    throw new FeedbackValidationError('A valid email address is required.');
  }

  const content = typeof input.content === 'string' ? input.content.trim() : '';
  if (!content) {
    throw new FeedbackValidationError('Feedback content is required.');
  }
  if (content.length > FEEDBACK_CONTENT_MAX_CHARS) {
    throw new FeedbackValidationError(
      `Feedback content must be at most ${FEEDBACK_CONTENT_MAX_CHARS} characters.`,
    );
  }

  const attachment = input.attachment ?? null;
  if (attachment) {
    if (!Number.isFinite(attachment.size) || attachment.size <= 0) {
      throw new FeedbackValidationError('Attachment is empty.');
    }
    if (attachment.size > FEEDBACK_ATTACHMENT_MAX_BYTES) {
      throw new FeedbackValidationError('Attachment must be 10 MB or smaller.');
    }
  }

  return { email, content, attachment };
}
