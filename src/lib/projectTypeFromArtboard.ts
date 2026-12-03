import type { ArtboardSize, CanvasDocument } from './canvasModel';
import { resolveDocumentArtboard } from './canvasModel';
import { findMatchingPreset } from './artboardPresets';
import type { DisplayDpi } from './displayUnits';
import {
  isProjectType,
  type ProjectType,
} from './projectCatalog';

/**
 * Derive projects.type from artboard preset group (or others).
 * Author: Mike
 */

const FALLBACK_ARTBOARD: ArtboardSize = { width: 794, height: 1123 };

export function projectTypeFromArtboard(
  size: { height: number; width: number },
  dpi: DisplayDpi = 96,
): ProjectType {
  const preset = findMatchingPreset(size, dpi);
  if (preset && isProjectType(preset.group)) {
    return preset.group;
  }
  return 'others';
}

export function projectTypeFromDocument(document: CanvasDocument): ProjectType {
  const artboard = resolveDocumentArtboard(document, FALLBACK_ARTBOARD);
  const dpi = document.displaySettings?.dpi ?? 96;
  return projectTypeFromArtboard(artboard, dpi);
}

/** Legacy PPT / multi-page presentation type (was `deck`). */
export function isPresentationType(type: ProjectType): boolean {
  return type === 'presentation';
}
