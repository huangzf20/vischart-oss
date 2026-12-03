export type AiImageEditVersion = {
  id: string;
  label: string;
  preview: string;
  src: string;
};

/**
 * Seed the in-memory edit history with the canvas image before any edits.
 * Author: Mike
 */
export function createOriginalEditVersion(options: {
  preview: string;
  src: string;
}): AiImageEditVersion {
  return {
    id: `original:${options.src}`,
    label: 'Original',
    preview: options.preview,
    src: options.src,
  };
}

/**
 * Append one successful edit result to the right of existing versions.
 * Author: Mike
 */
export function appendEditVersion(
  versions: AiImageEditVersion[],
  options: { label?: string; preview: string; src: string },
): AiImageEditVersion[] {
  const editIndex = versions.filter((version) => version.label !== 'Original').length + 1;
  return [
    ...versions,
    {
      id: `edit:${options.src}:${editIndex}`,
      label: options.label ?? `Edit ${editIndex}`,
      preview: options.preview,
      src: options.src,
    },
  ];
}

/** Prefer the version matching the canvas src; fall back to the original. */
export function resolveActiveEditVersionId(
  versions: AiImageEditVersion[],
  canvasSrc: string | undefined,
): string | undefined {
  if (versions.length === 0) {
    return undefined;
  }
  const matched = versions.find((version) => version.src === canvasSrc);
  return matched?.id ?? versions[0]?.id;
}
