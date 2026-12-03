// @vitest-environment happy-dom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clearCanvasDocument, saveCanvasDocument } from '../lib/canvasDocumentStore';
import {
  createDefaultCanvasDocument,
  createDefaultTextElement,
  type CanvasDocument,
} from '../lib/canvasModel';
import type { WorkspaceProject } from '../lib/projectCatalog';
import * as projectStore from '../lib/projectStore';
import { CanvasPage } from './CanvasPage';

vi.mock('../lib/supabase', () => ({ supabase: null }));

const project: WorkspaceProject = {
  id: 'saved-presentation',
  name: 'Quarterly report',
  type: 'presentation',
  status: 'draft',
  source: 'ai',
  accent: '#4285f4',
  editedAt: 'Edited just now',
  thumbnail: 'deck',
  pageCount: 1,
  documentPath: 'user/saved-presentation.json',
};

const savedContent = 'Saved quarterly results';
const savedDocument = createDefaultCanvasDocument([{
  id: 'saved-slide',
  name: 'Results',
  elements: [{ ...createDefaultTextElement('results'), content: savedContent }],
}]);

describe('CanvasPage document loading', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
    container = document.createElement('div');
    document.body.append(container);
    root = createRoot(container);
  });

  afterEach(async () => {
    await act(async () => root.unmount());
    container.remove();
    clearCanvasDocument(project.id);
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  async function openCanvas(currentProject = project) {
    await act(async () => {
      root.render(<CanvasPage onBack={() => {}} project={currentProject} userId="user" />);
    });
  }

  it('shows a loading state while an uncached saved presentation downloads', async () => {
    let resolveDownload!: (loaded: CanvasDocument) => void;
    const download = new Promise<CanvasDocument>((resolve) => {
      resolveDownload = resolve;
    });
    vi.spyOn(projectStore, 'loadRemoteCanvasDocument').mockReturnValue(download);

    await openCanvas();

    expect(container.textContent).not.toContain('Revenue grew 28%');
    expect(container.querySelector('[role="status"]')?.textContent ?? '').toContain('Loading');
    expect(container.querySelector('button[aria-label="Undo"]')).toBeNull();

    await act(async () => resolveDownload(savedDocument));

    expect(container.textContent).toContain(savedContent);
  });

  it('lets users retry a failed download without opening an editable placeholder', async () => {
    vi.spyOn(projectStore, 'loadRemoteCanvasDocument')
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(savedDocument);

    await openCanvas();

    expect(container.textContent).not.toContain('Revenue grew 28%');
    expect(container.querySelector('[role="alert"]')).not.toBeNull();
    expect(container.querySelector('button[aria-label="Undo"]')).toBeNull();
    const retry = [...container.querySelectorAll('button')].find(
      (button) => button.textContent === 'Retry',
    );
    expect(retry).toBeDefined();
    await act(async () => retry?.click());

    expect(container.textContent).toContain(savedContent);
  });

  it('opens a cached project directly', async () => {
    saveCanvasDocument(project.id, savedDocument);

    await openCanvas();

    expect(container.textContent).toContain(savedContent);
  });

  it('opens a project with no saved document as a blank canvas', async () => {
    await openCanvas({ ...project, documentPath: null });

    expect(container.textContent).not.toContain('Revenue grew 28%');
    expect(container.querySelector('button[aria-label="Undo"]')).not.toBeNull();
  });
});
