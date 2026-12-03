import { describe, expect, it } from 'vitest';
import {
  FEEDBACK_ATTACHMENT_MAX_BYTES,
  FEEDBACK_CONTENT_MAX_CHARS,
  FEEDBACK_DAILY_LIMIT,
  FeedbackValidationError,
  parseFeedbackFields,
  sanitizeAttachmentFilename,
  startOfUtcDay,
} from './feedback';

describe('parseFeedbackFields', () => {
  it('accepts a valid email and content without attachment', () => {
    expect(
      parseFeedbackFields({
        email: '  mike@example.com ',
        content: '  Map boundary looks wrong  ',
      }),
    ).toEqual({
      email: 'mike@example.com',
      content: 'Map boundary looks wrong',
      attachment: null,
    });
  });

  it('rejects empty content', () => {
    expect(() =>
      parseFeedbackFields({ email: 'mike@example.com', content: '   ' }),
    ).toThrow(FeedbackValidationError);
  });

  it('rejects content over the max length', () => {
    expect(() =>
      parseFeedbackFields({
        email: 'mike@example.com',
        content: 'x'.repeat(FEEDBACK_CONTENT_MAX_CHARS + 1),
      }),
    ).toThrow(String(FEEDBACK_CONTENT_MAX_CHARS));
  });

  it('rejects a bad email', () => {
    expect(() =>
      parseFeedbackFields({ email: 'not-an-email', content: 'Hello' }),
    ).toThrow(/email/i);
  });

  it('rejects attachments larger than 10MB', () => {
    const oversized = {
      name: 'dump.bin',
      type: 'application/octet-stream',
      size: FEEDBACK_ATTACHMENT_MAX_BYTES + 1,
      arrayBuffer: async () => new ArrayBuffer(0),
    };
    expect(() =>
      parseFeedbackFields({
        email: 'mike@example.com',
        content: 'Hello',
        attachment: oversized,
      }),
    ).toThrow(/10\s*MB/i);
  });

  it('keeps a valid attachment descriptor', () => {
    const file = {
      name: 'shot.png',
      type: 'image/png',
      size: 1024,
      arrayBuffer: async () => new ArrayBuffer(1024),
    };
    const parsed = parseFeedbackFields({
      email: 'mike@example.com',
      content: 'Hello',
      attachment: file,
    });
    expect(parsed.attachment).toEqual(file);
  });
});

describe('sanitizeAttachmentFilename', () => {
  it('strips path segments and unsafe characters', () => {
    expect(sanitizeAttachmentFilename('../../weird name?.pdf')).toBe('weird_name_.pdf');
  });

  it('falls back when the name is empty after sanitizing', () => {
    expect(sanitizeAttachmentFilename('///')).toBe('attachment');
  });
});

describe('startOfUtcDay', () => {
  it('returns midnight UTC for the given instant', () => {
    expect(startOfUtcDay(new Date('2026-08-02T15:30:00.000Z')).toISOString()).toBe(
      '2026-08-02T00:00:00.000Z',
    );
  });
});

describe('FEEDBACK_DAILY_LIMIT', () => {
  it('is five submissions per UTC day', () => {
    expect(FEEDBACK_DAILY_LIMIT).toBe(5);
  });
});
