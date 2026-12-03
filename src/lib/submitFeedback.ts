import { authHeaders } from './apiAuth';

/**
 * Client for POST /api/feedback.
 * Author: Mike
 */

export const FEEDBACK_ATTACHMENT_MAX_BYTES = 10 * 1024 * 1024;

export type SubmitFeedbackInput = {
  email: string;
  content: string;
  attachment?: File | null;
};

export async function submitFeedback(input: SubmitFeedbackInput): Promise<void> {
  const email = input.email.trim();
  const content = input.content.trim();
  if (!email) {
    throw new Error('A valid email address is required.');
  }
  if (!content) {
    throw new Error('Feedback content is required.');
  }

  const attachment = input.attachment ?? null;
  if (attachment && attachment.size > FEEDBACK_ATTACHMENT_MAX_BYTES) {
    throw new Error('Attachment must be 10 MB or smaller.');
  }

  const form = new FormData();
  form.set('email', email);
  form.set('content', content);
  if (attachment) {
    form.set('attachment', attachment, attachment.name);
  }

  const response = await fetch('/api/feedback', {
    method: 'POST',
    headers: await authHeaders(),
    body: form,
  });

  const payload = (await response.json().catch(() => ({}))) as { message?: string };
  if (!response.ok) {
    throw new Error(payload.message ?? 'Could not submit feedback.');
  }
}
