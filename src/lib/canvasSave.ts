export type CanvasSaveStatus = 'error' | 'saved' | 'saving' | 'unsaved';

export const CANVAS_AUTOSAVE_DELAY_MS = 3000;

export function formatCanvasSaveLabel(status: CanvasSaveStatus): string {
  switch (status) {
    case 'unsaved':
      return 'Unsaved';
    case 'saving':
      return 'Saving…';
    case 'error':
      return 'Save failed';
    case 'saved':
    default:
      return 'Saved';
  }
}

export function isCanvasSaveHotkey(event: {
  altKey: boolean;
  ctrlKey: boolean;
  key: string;
  metaKey: boolean;
}): boolean {
  if (event.altKey) {
    return false;
  }

  const isMod = event.metaKey || event.ctrlKey;
  return isMod && event.key.toLowerCase() === 's';
}
