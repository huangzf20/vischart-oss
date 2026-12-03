import type { CanvasDocument } from './canvasModel';
import { getDefaultArtboardSize } from './artboardPresets';
import { renderProjectPreviewBlob } from './canvasExport';
import { canvasPreviewPath, CANVAS_DOCUMENTS_BUCKET } from './projectStore';
import { supabase } from './supabase';

const previewTokens = new Map<string, number>();
const previewSignatures = new Map<string, string>();

/**
 * Only the first slide is rasterized, so edits elsewhere in the document leave
 * the preview identical and must not trigger another render + upload.
 */
function previewSignature(document: CanvasDocument): string {
  return JSON.stringify({
    artboard: document.artboard ?? null,
    slide: document.slides[0] ?? null,
  });
}

/**
 * Fire-and-forget: render first slide and upload preview without blocking save.
 * Latest schedule for a project wins if several saves overlap.
 */
export function scheduleProjectPreviewUpload(
  userId: string,
  projectId: string,
  document: CanvasDocument,
): void {
  if (!supabase) {
    return;
  }

  const signature = previewSignature(document);
  if (previewSignatures.get(projectId) === signature) {
    return;
  }
  previewSignatures.set(projectId, signature);

  const token = (previewTokens.get(projectId) ?? 0) + 1;
  previewTokens.set(projectId, token);

  void (async () => {
    try {
      const blob = await renderProjectPreviewBlob(
        document,
        getDefaultArtboardSize(96),
      );
      if (previewTokens.get(projectId) !== token) {
        return;
      }

      const path = canvasPreviewPath(userId, projectId);
      const { error: uploadError } = await supabase.storage
        .from(CANVAS_DOCUMENTS_BUCKET)
        .upload(path, blob, {
          contentType: 'image/jpeg',
          upsert: true,
        });

      if (uploadError) {
        throw uploadError;
      }

      if (previewTokens.get(projectId) !== token) {
        return;
      }

      const { error: updateError } = await supabase
        .from('projects')
        .update({ preview_path: path })
        .eq('id', projectId)
        .eq('user_id', userId);

      if (updateError) {
        throw updateError;
      }
    } catch (error) {
      if (previewSignatures.get(projectId) === signature) {
        previewSignatures.delete(projectId);
      }
      console.error('[projectPreview] Failed to upload project preview', {
        error,
        projectId,
      });
    }
  })();
}
