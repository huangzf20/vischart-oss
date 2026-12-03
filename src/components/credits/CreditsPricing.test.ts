import { describe, expect, it } from 'vitest';
import { AI_REQUEST_TYPES } from '../../../api/_lib/credits';
import { CREDIT_COST_LABELS, CREDIT_COST_ORDER, CREDIT_LOG_LABELS } from './creditLabels';

/**
 * The credits UI enumerates request types by hand, so it silently drops any new
 * AI action. These contracts keep the labels and ordering in sync with pricing.
 * Author: Mike
 */
describe('credit cost presentation', () => {
  it('labels every priced AI request type', () => {
    expect(Object.keys(CREDIT_COST_LABELS).sort()).toEqual([...AI_REQUEST_TYPES].sort());
  });

  it('orders every priced AI request type exactly once', () => {
    expect([...CREDIT_COST_ORDER].sort()).toEqual([...AI_REQUEST_TYPES].sort());
  });

  it('labels every priced AI request type in the history modal', () => {
    expect(Object.keys(CREDIT_LOG_LABELS).sort()).toEqual([...AI_REQUEST_TYPES].sort());
    expect(CREDIT_LOG_LABELS.image_utility).toBe('AI image utility');
  });

  it('lists the Recraft utility actions with their short label', () => {
    expect(CREDIT_COST_LABELS.image_utility).toBe('AI image utility');
    expect(CREDIT_COST_ORDER.indexOf('image_utility')).toBe(
      CREDIT_COST_ORDER.indexOf('image_edit') + 1,
    );
  });
});
