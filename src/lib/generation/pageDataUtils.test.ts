import { describe, expect, it } from 'vitest';
import { describePageDataNeeds } from './pageDataUtils';
import type { CreationPagePlan } from './types';

const page: CreationPagePlan = {
  page: 1,
  prompt: 'growth',
  data: [
    { name: 'Revenue', value: 120 },
    { xAxis: ['a', 'b'], series: [[1, 2]] },
    { name: 'Churn', value: '3%' },
    { xAxis: ['a', 'b'], series: [{ name: 'cn', data: [1, 2] }] },
  ],
};

describe('describePageDataNeeds', () => {
  it('counts chart blocks and scalar blocks', () => {
    expect(describePageDataNeeds(page)).toEqual({ chartNeed: 2, scalarNeed: 2 });
  });

  it('returns zeros for an empty page', () => {
    expect(describePageDataNeeds({ page: 1, prompt: '', data: [] })).toEqual({
      chartNeed: 0,
      scalarNeed: 0,
    });
  });
});
