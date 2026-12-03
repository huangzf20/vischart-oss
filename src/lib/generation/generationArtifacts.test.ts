import { beforeEach, describe, expect, it, vi } from 'vitest';

const { list } = vi.hoisted(() => ({ list: vi.fn() }));

vi.mock('../../../api/_lib/supabaseAdmin', () => ({
  CANVAS_DOCUMENTS_BUCKET: 'canvas-documents',
  GENERATION_ARTIFACTS_BUCKET: 'generation-artifacts',
  getSupabaseAdmin: () => ({
    storage: {
      from: () => ({ list }),
    },
  }),
}));

const artifacts = await import('./generationArtifacts');
const { generationArtifactExists } = artifacts;
const { serializeGenerateInput } = await import('./workflowPayload');

const validInput = serializeGenerateInput({
  aspectRatio: '16:9',
  files: [],
  languageId: 'en',
  languageLabel: 'English',
  pageCount: 'auto',
  prompt: 'Build a quarterly review',
});

describe('generationArtifactExists', () => {
  beforeEach(() => {
    list.mockReset();
  });

  it('throws when Storage list fails', async () => {
    list.mockResolvedValue({
      data: null,
      error: { message: 'service unavailable', statusCode: '503' },
    });

    await expect(generationArtifactExists('user/job/blueprints/page-1.png')).rejects.toThrow(
      'Failed to check generation artifact: service unavailable',
    );
  });

  it('throws when Storage returns no list data without an error', async () => {
    list.mockResolvedValue({ data: null, error: null });

    await expect(generationArtifactExists('user/job/input.json')).rejects.toThrow(
      'Failed to check generation artifact: missing list response',
    );
  });

  it('returns false only when no exact object matches', async () => {
    list.mockResolvedValue({ data: [], error: null });
    await expect(generationArtifactExists('user/job/input.json')).resolves.toBe(false);

    list.mockResolvedValue({ data: [{ name: 'input.json.bak' }], error: null });
    await expect(generationArtifactExists('user/job/input.json')).resolves.toBe(false);
  });

  it('returns true for an exact object match', async () => {
    list.mockResolvedValue({ data: [{ name: 'input.json' }], error: null });

    await expect(generationArtifactExists('user/job/input.json')).resolves.toBe(true);
  });
});

describe('findFirstValidGenerationInput', () => {
  it('walks older jobs until it finds a downloadable strictly valid input', async () => {
    const download = vi.fn(async (bucket: string, path: string) => {
      if (path.includes('new-job')) {
        return { data: null, error: { statusCode: 404 } };
      }
      return bucket === 'generation-artifacts'
        ? { data: new Blob([validInput]), error: null }
        : { data: null, error: { statusCode: 404 } };
    });

    const result = await artifacts.findFirstValidGenerationInput({
      download,
      jobIds: ['new-job', 'old-job'],
      userId: 'user-1',
    });

    expect(result).toMatchObject({ jobId: 'old-job' });
    expect(result?.input.prompt).toBe('Build a quarterly review');
  });

  it('uses the legacy bucket only when the new bucket object is missing', async () => {
    const download = vi.fn(async (bucket: string) =>
      bucket === 'generation-artifacts'
        ? { data: null, error: { code: 'not_found' } }
        : { data: new Blob([validInput]), error: null },
    );

    await expect(
      artifacts.findFirstValidGenerationInput({
        download,
        jobIds: ['legacy-job'],
        userId: 'user-1',
      }),
    ).resolves.toMatchObject({ bucket: 'canvas-documents', jobId: 'legacy-job' });
    expect(download).toHaveBeenCalledTimes(2);
  });

  it('does not fall back to legacy content when a new-bucket object is invalid', async () => {
    const download = vi.fn(async (bucket: string, path: string) => {
      if (path.includes('newest-job')) {
        return bucket === 'generation-artifacts'
          ? { data: new Blob(['{"not":"valid input"}']), error: null }
          : { data: new Blob([validInput]), error: null };
      }
      return { data: new Blob([validInput]), error: null };
    });

    const result = await artifacts.findFirstValidGenerationInput({
      download,
      jobIds: ['newest-job', 'older-job'],
      userId: 'user-1',
    });

    expect(result).toMatchObject({ jobId: 'older-job' });
    expect(download).not.toHaveBeenCalledWith(
      'canvas-documents',
      expect.stringContaining('newest-job'),
    );
  });
});
