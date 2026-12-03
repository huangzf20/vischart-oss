import { Sparkles, Upload, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useSubmitGuard } from '../../hooks/useSubmitGuard';
import type { AiImageEditVersion } from '../../lib/aiImageEditHistory';
import { buildAiImageEditGenerateInput } from '../../lib/aiImageEditRequest';
import {
  AI_IMAGE_EDIT_ACTIONS,
  AI_IMAGE_EDIT_MAX_PROMPT_CHARS,
  AI_IMAGE_QUALITIES,
  AI_IMAGE_STYLES,
  DEFAULT_AI_IMAGE_ASPECT_RATIO,
  DEFAULT_AI_IMAGE_QUALITY,
  aiImageEditActionLabel,
  editActionAcceptsSvgSource,
  editActionSupportsPrompt,
  editActionSupportsQuality,
  editActionSupportsRatio,
  isSvgAiImageSource,
  type AiImageEditAction,
  type AiImageQuality,
  type AiImageReferenceInput,
} from '../../lib/aiImageOptions';
import { generateUserAsset, type GeneratedUserAsset } from '../../lib/generateUserAsset';
import { nearestSupportedAspectRatio } from '../../lib/generation/artboard';
import { loadImageNaturalSize } from '../../lib/imageDataUrl';
import styles from './AiImageEditForm.module.css';
import {
  AiImageRatioPicker,
  ratioValueFromAspect,
  type AiImageRatioValue,
} from './AiImageRatioPicker';

export type AiImageEditSource = {
  dataUrl?: string;
  label?: string;
  /** Needed to keep the raster-only actions off SVG sources. */
  mediaType?: string;
  preview: string;
  url?: string;
};

type AiImageEditFormProps = {
  activeVersionId?: string;
  onClearSource?: () => void;
  onPickSource?: () => void;
  onResult: (
    generated: GeneratedUserAsset,
    action: AiImageEditAction | null,
  ) => void | Promise<void>;
  onSelectVersion?: (version: AiImageEditVersion) => void;
  /** When false, source preview has no remove control and empty state is hidden. */
  showSourcePicker?: boolean;
  source: AiImageEditSource | null;
  /** Frontend-only edit history: original first, then each Apply result. */
  versions?: AiImageEditVersion[];
};

function toReferenceInput(image: AiImageEditSource): AiImageReferenceInput {
  return image.dataUrl ? { dataUrl: image.dataUrl } : { url: image.url ?? image.preview };
}

/**
 * Shared AI image editing controls (actions + prompt + Apply).
 * Author: Mike
 */
export function AiImageEditForm({
  activeVersionId,
  onClearSource,
  onPickSource,
  onResult,
  onSelectVersion,
  showSourcePicker = true,
  source,
  versions = [],
}: AiImageEditFormProps) {
  const [editAction, setEditAction] = useState<AiImageEditAction | null>(null);
  const [editPrompt, setEditPrompt] = useState('');
  const [editSizeValue, setEditSizeValue] = useState<AiImageRatioValue>(() =>
    ratioValueFromAspect(DEFAULT_AI_IMAGE_ASPECT_RATIO),
  );
  const [editQuality, setEditQuality] = useState<AiImageQuality>(DEFAULT_AI_IMAGE_QUALITY);
  const [editStyle, setEditStyle] = useState('auto');
  const [editSourceSize, setEditSourceSize] = useState<{ height: number; width: number } | null>(
    null,
  );
  const { isSubmitting, run: runSubmit } = useSubmitGuard();
  const [submitError, setSubmitError] = useState<string | null>(null);

  useEffect(() => {
    setEditAction(null);
    setEditPrompt('');
    setSubmitError(null);
  }, [source?.preview, source?.dataUrl, source?.url]);

  useEffect(() => {
    if (!source) {
      setEditSourceSize(null);
      return;
    }

    let cancelled = false;
    void loadImageNaturalSize(source.preview).then((size) => {
      if (cancelled || !size) {
        return;
      }
      setEditSourceSize(size);
      setEditSizeValue(ratioValueFromAspect(nearestSupportedAspectRatio(size.width, size.height)));
    });
    return () => {
      cancelled = true;
    };
  }, [source]);

  const showsPrompt = editActionSupportsPrompt(editAction);
  const sourceIsSvg = isSvgAiImageSource(source ?? {});

  const svgSourceBlockedMessage = (label: string) =>
    `${label} needs a PNG, JPG or WebP image.`;

  const handleSelectAction = (action: (typeof AI_IMAGE_EDIT_ACTIONS)[number]) => {
    if (sourceIsSvg && !editActionAcceptsSvgSource(action.value)) {
      setSubmitError(svgSourceBlockedMessage(action.label));
      return;
    }
    setSubmitError(null);
    setEditAction((current) => (current === action.value ? null : action.value));
  };

  const handleApplyEdit = () => {
    const note = showsPrompt ? editPrompt.trim() : '';
    if (!source || (showsPrompt && !editAction && !note)) {
      return;
    }
    if (editAction && sourceIsSvg && !editActionAcceptsSvgSource(editAction)) {
      setSubmitError(svgSourceBlockedMessage(aiImageEditActionLabel(editAction) ?? 'This action'));
      return;
    }

    runSubmit(async () => {
      setSubmitError(null);

      try {
        const generated = await generateUserAsset(
          buildAiImageEditGenerateInput({
            action: editAction,
            prompt: note,
            style: editStyle,
            sizeValue: editSizeValue,
            quality: editQuality,
            sourceSize: editSourceSize,
            reference: toReferenceInput(source),
          }),
        );
        await onResult(generated, editAction);
      } catch (editError) {
        setSubmitError(editError instanceof Error ? editError.message : 'Image edit failed.');
      }
    });
  };

  return (
    <div className={styles.form}>
      {source ? (
        <div className={styles.sourcePreview}>
          <img alt={source.label ?? 'Image to edit'} src={source.preview} />
          {showSourcePicker && onClearSource ? (
            <button aria-label="Remove image" onClick={onClearSource} type="button">
              <X size={14} />
            </button>
          ) : null}
        </div>
      ) : showSourcePicker ? (
        <button
          className={styles.uploadZone}
          disabled={isSubmitting}
          onClick={onPickSource}
          type="button"
        >
          <Upload size={24} />
          <strong>Upload or choose your assets</strong>
          <span>PNG, JPG or WebP</span>
        </button>
      ) : null}

      <div className={styles.actionRow} role="group">
        {AI_IMAGE_EDIT_ACTIONS.map((action) => {
          const blockedBySvg = sourceIsSvg && !editActionAcceptsSvgSource(action.value);
          return (
            <button
              aria-pressed={editAction === action.value}
              className={
                editAction === action.value
                  ? `${styles.actionButton} ${styles.actionButtonActive}`
                  : styles.actionButton
              }
              disabled={isSubmitting}
              key={action.value}
              onClick={() => handleSelectAction(action)}
              title={blockedBySvg ? svgSourceBlockedMessage(action.label) : action.hint}
              type="button"
            >
              {action.label}
            </button>
          );
        })}
      </div>

      {editActionSupportsRatio(editAction) ? (
        <div className={styles.controlField}>
          <span>Target ratio</span>
          <AiImageRatioPicker
            ariaLabel="Target ratio"
            disabled={isSubmitting}
            onChange={setEditSizeValue}
            value={editSizeValue}
          />
        </div>
      ) : null}

      {editActionSupportsQuality(editAction) ? (
        <label className={styles.controlField}>
          <span>Quality</span>
          <select
            aria-label="Quality"
            disabled={isSubmitting}
            onChange={(event) => setEditQuality(event.target.value as AiImageQuality)}
            value={editQuality}
          >
            {AI_IMAGE_QUALITIES.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
      ) : null}

      {editAction === 'restyle' ? (
        <label className={styles.controlField}>
          <span>Style</span>
          <select
            aria-label="Restyle target"
            disabled={isSubmitting}
            onChange={(event) => setEditStyle(event.target.value)}
            value={editStyle}
          >
            {AI_IMAGE_STYLES.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
      ) : null}

      {showsPrompt ? (
        <textarea
          aria-label="Edit instructions"
          className={styles.textarea}
          disabled={isSubmitting}
          maxLength={AI_IMAGE_EDIT_MAX_PROMPT_CHARS}
          onChange={(event) => setEditPrompt(event.target.value)}
          placeholder={
            editAction
              ? 'Optional instructions for GPT…'
              : 'Describe the changes — e.g. edit text, remove objects, or change the style…'
          }
          rows={3}
          value={editPrompt}
        />
      ) : null}

      {submitError ? <p className={styles.error}>{submitError}</p> : null}
      <button
        className={styles.submitButton}
        disabled={isSubmitting || !source || (showsPrompt && !editAction && !editPrompt.trim())}
        onClick={handleApplyEdit}
        type="button"
      >
        <Sparkles size={14} />
        {isSubmitting ? 'Applying…' : 'Apply'}
      </button>

      {versions.length > 0 ? (
        <ul aria-label="Edit versions" className={styles.versionStrip}>
          {versions.map((version) => {
            const isActive = version.id === activeVersionId;
            return (
              <li key={version.id}>
                <button
                  aria-current={isActive ? 'true' : undefined}
                  aria-label={version.label}
                  className={
                    isActive ? `${styles.versionItem} ${styles.versionItemActive}` : styles.versionItem
                  }
                  disabled={isSubmitting}
                  onClick={() => onSelectVersion?.(version)}
                  type="button"
                >
                  <span
                    className={
                      isActive ? `${styles.versionThumb} ${styles.versionThumbActive}` : styles.versionThumb
                    }
                  >
                    <img alt="" src={version.preview} />
                  </span>
                  <span className={styles.versionLabel}>{version.label}</span>
                </button>
              </li>
            );
          })}
        </ul>
      ) : null}
    </div>
  );
}
