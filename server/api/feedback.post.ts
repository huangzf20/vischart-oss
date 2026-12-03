import { Buffer } from 'node:buffer';
import { defineEventHandler } from 'nitro/h3';
import {
  FEEDBACK_ATTACHMENTS_BUCKET,
  FEEDBACK_DAILY_LIMIT,
  isFeedbackValidationError,
  parseFeedbackFields,
  sanitizeAttachmentFilename,
  startOfUtcDay,
  type FeedbackAttachmentInput,
} from '../../api/_lib/feedback';
import { getSupabaseAdmin } from '../../api/_lib/supabaseAdmin';
import { authenticateRequest, internalErrorResponse, json } from '../lib/http';

/**
 * Accept a signed-in user's feedback (optional single attachment).
 * Author: Mike
 */

function asAttachment(value: FormDataEntryValue | null): FeedbackAttachmentInput | null {
  if (!value || typeof value === 'string') {
    return null;
  }
  // File in undici / Node FormData
  const file = value as File;
  if (typeof file.size !== 'number' || typeof file.arrayBuffer !== 'function') {
    return null;
  }
  return {
    name: typeof file.name === 'string' && file.name ? file.name : 'attachment',
    type: typeof file.type === 'string' && file.type ? file.type : 'application/octet-stream',
    size: file.size,
    arrayBuffer: () => file.arrayBuffer(),
  };
}

export default defineEventHandler(async (event) => {
  const auth = await authenticateRequest(event.req);
  if (auth.response) {
    return auth.response;
  }

  let feedbackId: string | null = null;
  let uploadedPath: string | null = null;

  try {
    const form = await event.req.formData();
    const parsed = parseFeedbackFields({
      email: form.get('email'),
      content: form.get('content'),
      attachment: asAttachment(form.get('attachment')),
    });

    const admin = getSupabaseAdmin();
    const dayStart = startOfUtcDay().toISOString();

    const { count, error: countError } = await admin
      .from('user_feedback')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', auth.user.id)
      .gte('created_at', dayStart);
    if (countError) {
      throw new Error(countError.message);
    }
    if ((count ?? 0) >= FEEDBACK_DAILY_LIMIT) {
      return json(
        {
          code: 'FEEDBACK_DAILY_LIMIT',
          message: `You can send at most ${FEEDBACK_DAILY_LIMIT} feedback messages per day.`,
        },
        429,
      );
    }

    const { data: inserted, error: insertError } = await admin
      .from('user_feedback')
      .insert({
        user_id: auth.user.id,
        email: parsed.email,
        content: parsed.content,
      })
      .select('id')
      .single();
    if (insertError || !inserted?.id) {
      throw new Error(insertError?.message ?? 'Failed to save feedback.');
    }
    feedbackId = inserted.id as string;

    if (parsed.attachment) {
      const filename = sanitizeAttachmentFilename(parsed.attachment.name);
      const storagePath = `${auth.user.id}/${feedbackId}/${filename}`;
      const bytes = Buffer.from(await parsed.attachment.arrayBuffer());

      const { error: uploadError } = await admin.storage
        .from(FEEDBACK_ATTACHMENTS_BUCKET)
        .upload(storagePath, bytes, {
          contentType: parsed.attachment.type,
          upsert: false,
        });
      if (uploadError) {
        throw new Error(`Failed to upload attachment: ${uploadError.message}`);
      }
      uploadedPath = storagePath;

      const { error: updateError } = await admin
        .from('user_feedback')
        .update({
          attachment_bucket: FEEDBACK_ATTACHMENTS_BUCKET,
          attachment_path: storagePath,
          attachment_media_type: parsed.attachment.type,
          attachment_byte_size: parsed.attachment.size,
          attachment_filename: filename,
        })
        .eq('id', feedbackId)
        .eq('user_id', auth.user.id);
      if (updateError) {
        throw new Error(updateError.message);
      }
    }

    return json({ ok: true });
  } catch (error) {
    if (isFeedbackValidationError(error)) {
      return json({ code: 'VALIDATION_ERROR', message: error.message }, 400);
    }

    const admin = getSupabaseAdmin();
    if (uploadedPath) {
      await admin.storage.from(FEEDBACK_ATTACHMENTS_BUCKET).remove([uploadedPath]).catch(() => {});
    }
    if (feedbackId) {
      // The query builder is a thenable without `.catch`, so it is awaited
      // inside a Promise before the rejection is swallowed.
      await Promise.resolve(
        admin.from('user_feedback').delete().eq('id', feedbackId),
      ).catch(() => {});
    }

    return internalErrorResponse(
      'api/feedback',
      error,
      { code: 'FEEDBACK_FAILED', message: 'Could not submit feedback.' },
      { feedbackId, userId: auth.user.id },
    );
  }
});
