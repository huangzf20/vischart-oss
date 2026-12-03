import { describe, expect, it } from 'vitest';
import { buildDataProfile } from './profile';
import type { Dataset } from './types';

describe('buildDataProfile row fidelity', () => {
  it('keeps complete source rows together for the planning prompt', () => {
    const dataset: Dataset = {
      columns: [
        { name: 'Region', nullRate: 0, sampleValues: ['East', 'West'], type: 'string' },
        { name: 'Revenue', nullRate: 0, sampleValues: [120, 80], type: 'number' },
      ],
      id: 'dataset-revenue',
      kind: 'spreadsheet',
      rowCount: 2,
      rows: [
        { Region: 'East', Revenue: 120 },
        { Region: 'West', Revenue: 80 },
      ],
      sourceName: 'revenue.csv',
    };

    const profile = buildDataProfile([dataset], []);

    expect(profile.datasets[0]?.rows).toEqual(dataset.rows);
    expect(profile.datasets[0]?.rowsTruncated).toBe(false);
  });
});
