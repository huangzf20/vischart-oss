export const MAX_ATTACHMENT_BYTES = 2 * 1024 * 1024;
export const MAX_ATTACHMENTS = 4;
export const MAX_ATTACHMENT_NAME_CHARS = 255;
/**
 * physicalToPx resolves the largest preset edge (1000mm banner) to 11,811px at
 * the supported 300 DPI maximum. Keep modest headroom for existing presets.
 */
export const MAX_ARTBOARD_DIMENSION_PX = 12_000;
/** Covers the 11,811 × 5,906px 300 DPI banner (69,755,766px²). */
export const MAX_ARTBOARD_AREA_PX = 72_000_000;
/** Matches GPT Image 2's supported long-edge to short-edge ratio. */
export const MAX_ARTBOARD_ASPECT_RATIO = 3;
export const MAX_TABLE_ROWS = 500;
export const MAX_TABLE_COLUMNS = 30;
/** Complete table rows sent to the planner, shared across all datasets. */
export const MAX_DATA_PROFILE_ROW_CHARS = 40_000;
export const MAX_TEXT_CHARS = 8_000;
/** Prompt + uploaded document text combined character ceiling for compose generate. */
export const MAX_GENERATE_INPUT_CHARS = 500_000;

export const SUPPORTED_ATTACHMENT_EXTENSIONS = new Set([
  'csv',
  'json',
  'markdown',
  'md',
  'text',
  'tsv',
  'txt',
  'xlsx',
]);

export const MVP_FILE_ACCEPT =
  '.csv,.tsv,.xlsx,.txt,.text,.json,.md,.markdown,.doc,.docx';
