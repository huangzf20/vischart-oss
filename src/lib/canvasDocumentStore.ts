import type { CanvasDocument, LegacyCanvasDocument } from './canvasModel';
import { normalizeCanvasDocument } from './canvasModel';

const STORAGE_PREFIX = 'chart:canvas:';

// AI-generated documents embed base64 image data (backgrounds, vector assets) that
// can easily reach several MB per slide, so sessionStorage (capped around 5-10MB per
// origin) can throw QuotaExceededError. Keep the authoritative copy in memory for the
// life of the tab, and treat sessionStorage as a best-effort mirror only.
const memoryStore = new Map<string, CanvasDocument>();

export function saveCanvasDocument(projectId: string, document: CanvasDocument): void {
  memoryStore.set(projectId, document);

  try {
    sessionStorage.setItem(`${STORAGE_PREFIX}${projectId}`, JSON.stringify(document));
  } catch (error) {
    console.warn(
      `[canvasDocumentStore] sessionStorage persistence skipped for "${projectId}" (likely quota exceeded); the document remains available in memory for this session.`,
      error,
    );
  }
}

export function loadCanvasDocument(projectId: string): CanvasDocument | null {
  const cached = memoryStore.get(projectId);
  if (cached) {
    return cached;
  }

  const raw = sessionStorage.getItem(`${STORAGE_PREFIX}${projectId}`);
  if (!raw) {
    return null;
  }

  try {
    return normalizeCanvasDocument(JSON.parse(raw) as LegacyCanvasDocument);
  } catch {
    return null;
  }
}

export function clearCanvasDocument(projectId: string): void {
  memoryStore.delete(projectId);
  sessionStorage.removeItem(`${STORAGE_PREFIX}${projectId}`);
}
