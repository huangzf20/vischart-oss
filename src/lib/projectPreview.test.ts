import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { CanvasDocument, CanvasSlide } from './canvasModel';

const renderProjectPreviewBlob = vi.fn();
const upload = vi.fn();
const update = vi.fn();
const eq = vi.fn();

vi.mock('./canvasExport', () => ({
  renderProjectPreviewBlob: (...args: unknown[]) =>
    renderProjectPreviewBlob(...args),
}));

vi.mock('./supabase', () => ({
  supabase: {
    from: (table: string) => ({
      update: (...args: unknown[]) => {
        update(table, ...args);
        return {
          eq: (...eqArgs: unknown[]) => {
            eq(...eqArgs);
            return {
              eq: (...moreArgs: unknown[]) => {
                eq(...moreArgs);
                return Promise.resolve({ error: null });
              },
            };
          },
        };
      },
    }),
    storage: {
      from: () => ({
        upload: (...args: unknown[]) => upload(...args),
      }),
    },
  },
}));

function slide(id: string, text: string): CanvasSlide {
  return {
    elements: [
      {
        align: 'left',
        color: '#000',
        content: text,
        fontFamily: 'Arial',
        fontSize: 24,
        fontWeight: 400,
        height: 40,
        id: `${id}-text`,
        name: 'Title',
        rotation: 0,
        type: 'text',
        width: 100,
        x: 0,
        y: 0,
      },
    ],
    id,
    name: id,
  };
}

function documentWith(slides: CanvasSlide[]): CanvasDocument {
  return {
    activeSlideId: slides[0]?.id ?? 's1',
    selectedElementIds: [],
    slides,
  };
}

async function flushPreview() {
  await vi.waitFor(() => {
    expect(renderProjectPreviewBlob.mock.calls.length).toBeGreaterThan(0);
  });
  await new Promise((resolve) => setTimeout(resolve, 0));
}

describe('scheduleProjectPreviewUpload', () => {
  beforeEach(() => {
    vi.resetModules();
    renderProjectPreviewBlob.mockReset();
    upload.mockReset();
    update.mockReset();
    eq.mockReset();

    renderProjectPreviewBlob.mockResolvedValue(new Blob(['jpeg']));
    upload.mockResolvedValue({ error: null });
  });

  it('skips re-rendering when the first slide is unchanged', async () => {
    const { scheduleProjectPreviewUpload } = await import('./projectPreview');
    const document = documentWith([slide('s1', 'Hello')]);

    scheduleProjectPreviewUpload('user-1', 'project-1', document);
    await flushPreview();
    scheduleProjectPreviewUpload('user-1', 'project-1', documentWith([slide('s1', 'Hello')]));

    expect(renderProjectPreviewBlob).toHaveBeenCalledTimes(1);
    expect(upload).toHaveBeenCalledTimes(1);
  });

  it('skips re-rendering when only later slides changed', async () => {
    const { scheduleProjectPreviewUpload } = await import('./projectPreview');

    scheduleProjectPreviewUpload(
      'user-1',
      'project-1',
      documentWith([slide('s1', 'Cover'), slide('s2', 'Second')]),
    );
    await flushPreview();

    scheduleProjectPreviewUpload(
      'user-1',
      'project-1',
      documentWith([slide('s1', 'Cover'), slide('s2', 'Second edited')]),
    );

    expect(renderProjectPreviewBlob).toHaveBeenCalledTimes(1);
    expect(upload).toHaveBeenCalledTimes(1);
  });

  it('re-renders when the first slide changed', async () => {
    const { scheduleProjectPreviewUpload } = await import('./projectPreview');

    scheduleProjectPreviewUpload('user-1', 'project-1', documentWith([slide('s1', 'Cover')]));
    await flushPreview();

    scheduleProjectPreviewUpload(
      'user-1',
      'project-1',
      documentWith([slide('s1', 'Cover edited')]),
    );
    await vi.waitFor(() => {
      expect(renderProjectPreviewBlob).toHaveBeenCalledTimes(2);
    });

    expect(upload).toHaveBeenCalledTimes(2);
  });

  it('retries after a failed upload even if the document is unchanged', async () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
    upload.mockResolvedValueOnce({ error: { message: 'storage down' } });
    const { scheduleProjectPreviewUpload } = await import('./projectPreview');
    const document = documentWith([slide('s1', 'Cover')]);

    scheduleProjectPreviewUpload('user-1', 'project-1', document);
    await vi.waitFor(() => {
      expect(consoleError).toHaveBeenCalled();
    });

    scheduleProjectPreviewUpload('user-1', 'project-1', documentWith([slide('s1', 'Cover')]));
    await vi.waitFor(() => {
      expect(renderProjectPreviewBlob).toHaveBeenCalledTimes(2);
    });

    consoleError.mockRestore();
  });

  it('tracks signatures per project', async () => {
    const { scheduleProjectPreviewUpload } = await import('./projectPreview');
    const document = documentWith([slide('s1', 'Cover')]);

    scheduleProjectPreviewUpload('user-1', 'project-1', document);
    await flushPreview();

    scheduleProjectPreviewUpload('user-1', 'project-2', document);
    await vi.waitFor(() => {
      expect(renderProjectPreviewBlob).toHaveBeenCalledTimes(2);
    });
  });
});
