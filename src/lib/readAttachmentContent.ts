import { inferAttachmentKind } from './attachments';
import { MAX_TEXT_CHARS } from './generation/constants';

function getExtension(fileName: string): string {
  return fileName.split('.').pop()?.toLowerCase() ?? '';
}

function toTextFile(fileName: string, content: string): File {
  const baseName = fileName.replace(/\.[^.]+$/, '');
  return new File([content], `${baseName}.txt`, { type: 'text/plain' });
}

async function readWordContent(file: File): Promise<File> {
  const extension = getExtension(file.name);

  if (extension === 'doc') {
    throw new Error('Legacy .doc files are not supported. Save as .docx and try again.');
  }

  const arrayBuffer = await file.arrayBuffer();
  // Loaded on demand: mammoth is large and only .docx uploads need it.
  const { default: mammoth } = await import('mammoth');
  const result = await mammoth.extractRawText({ arrayBuffer });
  const text = result.value.trim().slice(0, MAX_TEXT_CHARS);

  if (text.length === 0) {
    throw new Error(`${file.name} does not contain readable text.`);
  }

  return toTextFile(file.name, text);
}

export async function readAttachmentContent(file: File): Promise<File> {
  const kind = inferAttachmentKind(file.name);

  if (kind !== 'word') {
    return file;
  }

  return readWordContent(file);
}

export async function prepareFilesForUpload(files: File[]): Promise<File[]> {
  return Promise.all(files.map(readAttachmentContent));
}
