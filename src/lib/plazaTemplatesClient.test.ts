import { describe, expect, it } from 'vitest';
import {
  formatPlazaEditedAt,
  toPlazaSearchQuery,
  toPlazaTemplateCard,
} from './plazaTemplatesClient';

describe('plazaTemplatesClient', () => {
  it('maps plaza list items into gallery cards', () => {
    const card = toPlazaTemplateCard({
      id: 'p1',
      name: 'Cash Flow Deck',
      type: 'presentation',
      accent: '#4285f4',
      thumbnail: 'finance',
      pageCount: 4,
      previewUrl: 'https://example.com/p.jpg',
      sharedToPlazaAt: '2026-08-03T00:00:00.000Z',
      editedAt: '2026-08-03T00:00:00.000Z',
      authorName: 'Mike',
      aspectRatio: 16 / 9,
      likeCount: 3,
      likedByMe: true,
    });

    expect(card.title).toBe('Cash Flow Deck');
    expect(card.tag).toBe('PPT');
    expect(card.authorName).toBe('Mike');
    expect(card.aspectRatio).toBeCloseTo(16 / 9);
    expect(card.likeCount).toBe(3);
    expect(card.likedByMe).toBe(true);
  });

  it('toPlazaSearchQuery ignores fewer than two characters', () => {
    expect(toPlazaSearchQuery('')).toBe('');
    expect(toPlazaSearchQuery('a')).toBe('');
    expect(toPlazaSearchQuery('  a  ')).toBe('');
    expect(toPlazaSearchQuery('ab')).toBe('ab');
    expect(toPlazaSearchQuery('  chart  ')).toBe('chart');
  });

  it('formatPlazaEditedAt returns a relative label', () => {
    expect(formatPlazaEditedAt('not-a-date')).toBe('Updated recently');
    expect(formatPlazaEditedAt(new Date().toISOString())).toBe('Updated just now');
  });
});
