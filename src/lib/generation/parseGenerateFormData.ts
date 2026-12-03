import { MAX_ATTACHMENTS, MAX_ATTACHMENT_BYTES } from './constants';
import { GenerationError } from './errors';
import {
  parseGenerateInput,
  parseRawBrandPromptPayload,
} from './generateInputValidation';
import type { GenerateInput } from './types';

function optionalFormValue(form: FormData, key: string): FormDataEntryValue | undefined {
  const value = form.get(key);
  return value === null || value === '' ? undefined : value;
}

export async function parseGenerateFormData(form: FormData): Promise<GenerateInput> {
  const fileEntries = form.getAll('files');
  if (fileEntries.some((value) => !(value instanceof File))) {
    throw new GenerationError('PARSE_FAILED', 'Invalid generation input.', 400);
  }
  if (fileEntries.length > MAX_ATTACHMENTS) {
    throw new GenerationError(
      'INPUT_TOO_LARGE',
      `Up to ${MAX_ATTACHMENTS} files can be uploaded.`,
      400,
    );
  }
  const rawFiles = fileEntries as File[];

  const files = await Promise.all(
    rawFiles.map(async (file) => {
      if (file.size > MAX_ATTACHMENT_BYTES) {
        throw new GenerationError(
          'FILE_TOO_LARGE',
          `${file.name} exceeds the ${MAX_ATTACHMENT_BYTES / 1024 / 1024} MB limit.`,
          413,
        );
      }

      return {
        buffer: Buffer.from(await file.arrayBuffer()),
        name: file.name,
      };
    }),
  );

  const widthValue = form.get('artboardWidth');
  const heightValue = form.get('artboardHeight');
  const hasArtboard = widthValue !== null || heightValue !== null;
  const pageCountValue = form.get('pageCount');
  const brandValue = form.get('brand');
  if (brandValue !== null && typeof brandValue !== 'string') {
    throw new GenerationError('PARSE_FAILED', 'Invalid generation input.', 400);
  }
  const brand =
    typeof brandValue === 'string' ? parseRawBrandPromptPayload(brandValue) : undefined;

  return parseGenerateInput({
    artboard: hasArtboard
      ? {
          height: typeof heightValue === 'string' ? Number(heightValue) : heightValue,
          width: typeof widthValue === 'string' ? Number(widthValue) : widthValue,
        }
      : undefined,
    aspectRatio: form.get('aspectRatio') ?? 'auto',
    brand,
    brandId: optionalFormValue(form, 'brandId'),
    brandKind: optionalFormValue(form, 'brandKind'),
    files,
    languageId: form.get('languageId') ?? 'en',
    languageLabel: form.get('languageLabel') ?? 'English',
    pageCount:
      pageCountValue === null
        ? 1
        : pageCountValue === 'auto'
          ? 'auto'
          : typeof pageCountValue === 'string'
            ? Number(pageCountValue)
            : pageCountValue,
    prompt: form.get('prompt') ?? '',
    styleId: optionalFormValue(form, 'styleId'),
    templateId: optionalFormValue(form, 'templateId'),
  });
}
