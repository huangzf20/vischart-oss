export type AttachmentKind =
  | 'file'
  | 'image'
  | 'json'
  | 'markdown'
  | 'pdf'
  | 'spreadsheet'
  | 'text'
  | 'word';

export type ComposerAttachment = {
  id: string;
  kind: AttachmentKind;
  name: string;
};

const spreadsheetExtensions = new Set(['csv', 'xls', 'xlsx', 'numbers', 'tsv']);
const imageExtensions = new Set(['png', 'jpg', 'jpeg']);
const textExtensions = new Set(['txt', 'text']);
const wordExtensions = new Set(['doc', 'docx']);
const markdownExtensions = new Set(['md', 'markdown']);

export function inferAttachmentKind(fileName: string): AttachmentKind {
  const extension = fileName.split('.').pop()?.toLowerCase() ?? '';

  if (extension === 'pdf') {
    return 'pdf';
  }

  if (spreadsheetExtensions.has(extension)) {
    return 'spreadsheet';
  }

  if (wordExtensions.has(extension)) {
    return 'word';
  }

  if (imageExtensions.has(extension)) {
    return 'image';
  }

  if (textExtensions.has(extension)) {
    return 'text';
  }

  if (extension === 'json') {
    return 'json';
  }

  if (markdownExtensions.has(extension)) {
    return 'markdown';
  }

  return 'file';
}

export function createAttachment(fileName: string, seed: number): ComposerAttachment {
  return {
    id: `attachment-${seed}-${fileName}`,
    kind: inferAttachmentKind(fileName),
    name: fileName,
  };
}

export function isMvpSupportedFileName(fileName: string): boolean {
  const extension = fileName.split('.').pop()?.toLowerCase() ?? '';
  const kind = inferAttachmentKind(fileName);

  if (kind === 'pdf' || kind === 'image') {
    return false;
  }

  return (
    kind === 'spreadsheet' ||
    kind === 'json' ||
    kind === 'text' ||
    kind === 'markdown' ||
    kind === 'word'
  );
}
