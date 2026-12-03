import type { CanvasElement, CanvasElementType } from './canvasModel';

/**
 * Canvas copy/paste payload for the *system* clipboard, so copied elements
 * survive a page reload and can be pasted into another tab.
 *
 * The payload travels as JSON in `text/plain`: it is the only clipboard flavour
 * every browser lets us write without permission prompts, and it also works on
 * insecure origins where `navigator.clipboard` is unavailable and only the
 * `copy` / `paste` events can be used.
 *
 * Author: Mike
 */

const CANVAS_CLIPBOARD_KIND = 'chart-canvas/elements';
const CANVAS_CLIPBOARD_VERSION = 1;

const CANVAS_ELEMENT_TYPES: CanvasElementType[] = ['chart', 'image', 'shape', 'text'];

type CanvasClipboardPayload = {
  elements: CanvasElement[];
  kind: typeof CANVAS_CLIPBOARD_KIND;
  version: number;
};

export function serializeCanvasElements(elements: CanvasElement[]): string {
  const payload: CanvasClipboardPayload = {
    elements,
    kind: CANVAS_CLIPBOARD_KIND,
    version: CANVAS_CLIPBOARD_VERSION,
  };

  return JSON.stringify(payload);
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function isCanvasElementLike(value: unknown): value is CanvasElement {
  if (typeof value !== 'object' || value === null) {
    return false;
  }

  const element = value as Record<string, unknown>;
  return (
    typeof element.id === 'string' &&
    CANVAS_ELEMENT_TYPES.includes(element.type as CanvasElementType) &&
    isFiniteNumber(element.x) &&
    isFiniteNumber(element.y) &&
    isFiniteNumber(element.width) &&
    isFiniteNumber(element.height)
  );
}

/** Returns the elements when `text` is a canvas payload, otherwise `null`. */
export function parseCanvasClipboardElements(
  text: string | null | undefined,
): CanvasElement[] | null {
  if (!text) {
    return null;
  }

  const trimmed = text.trim();
  if (!trimmed.startsWith('{') || !trimmed.includes(CANVAS_CLIPBOARD_KIND)) {
    return null;
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed);
  } catch {
    return null;
  }

  if (typeof parsed !== 'object' || parsed === null) {
    return null;
  }

  const payload = parsed as Partial<CanvasClipboardPayload>;
  if (payload.kind !== CANVAS_CLIPBOARD_KIND || !Array.isArray(payload.elements)) {
    return null;
  }

  const elements = payload.elements.filter(isCanvasElementLike);
  return elements.length > 0 ? elements : null;
}

/**
 * Write the payload with the async Clipboard API, for copies that do not
 * originate from a `copy` event (context menu). Resolves `false` when the
 * browser refuses the write.
 */
export async function writeCanvasClipboardText(text: string): Promise<boolean> {
  if (!navigator.clipboard?.writeText) {
    return false;
  }

  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch (error) {
    console.warn('[canvasClipboard] Failed to write to the system clipboard', error);
    return false;
  }
}

/**
 * First image on the clipboard (screenshot, image copied in a browser). Both
 * `files` and `items` are searched because browsers disagree on where a pasted
 * image shows up; the media type itself is validated by the upload path.
 */
export function findClipboardImage(data: DataTransfer | null): File | null {
  if (!data) {
    return null;
  }

  const candidates: (File | null)[] = [
    ...Array.from(data.files),
    ...Array.from(data.items)
      .filter((item) => item.kind === 'file')
      .map((item) => item.getAsFile()),
  ];

  return (
    candidates.find(
      (file): file is File => file !== null && file.type.startsWith('image/'),
    ) ?? null
  );
}

/**
 * Read clipboard text for pastes that do not originate from a `paste` event
 * (context menu). Resolves `null` when reading is unavailable or denied, which
 * callers should treat as "unknown clipboard" rather than "empty clipboard".
 */
export async function readCanvasClipboardText(): Promise<string | null> {
  if (!navigator.clipboard?.readText) {
    return null;
  }

  try {
    return await navigator.clipboard.readText();
  } catch (error) {
    console.warn('[canvasClipboard] Failed to read the system clipboard', error);
    return null;
  }
}
