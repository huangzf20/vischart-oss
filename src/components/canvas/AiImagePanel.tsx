import { ChevronDown, ImagePlus, Sparkles, X } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AI_IMAGE_FILE_FORMATS,
  AI_IMAGE_MAX_PROMPT_CHARS,
  AI_IMAGE_MAX_REFERENCE_IMAGES,
  AI_IMAGE_MODELS,
  AI_IMAGE_STYLES,
  DEFAULT_AI_IMAGE_ASPECT_RATIO,
  DEFAULT_AI_IMAGE_FILE_FORMAT,
  DEFAULT_AI_IMAGE_MODEL,
  DEFAULT_AI_IMAGE_QUALITY,
  appendAiImageBrandColors,
  coerceQualityForModel,
  modelSupportsReferenceImages,
  qualitiesForModel,
  type AiImageFileFormat,
  type AiImageQuality,
  type AiImageReferenceInput,
  type AiImageRequest,
} from '../../lib/aiImageOptions';
import { useSubmitGuard } from '../../hooks/useSubmitGuard';
import { themeColorsFromBrand } from '../../lib/aiThemeColors';
import { AI_PROMPT_OPTIMIZE_MIN_CHARS } from '../../lib/aiPromptOptimize';
import type { ResolvedBrand } from '../../lib/brandModel';
import { generateUserAsset } from '../../lib/generateUserAsset';
import { fileToImageDataUrl } from '../../lib/imageDataUrl';
import { optimizeUserPrompt } from '../../lib/optimizeUserPrompt';
import { hasMoreItems } from '../../lib/scrollParent';
import { useOutsideClick } from '../../lib/useOutsideClick';
import {
  listUserAssets,
  resolveUserAssetDisplayUrls,
  type UserAssetRecord,
} from '../../lib/userAssetStore';
import { AiImageEditForm } from './AiImageEditForm';
import styles from './AiImagePanel.module.css';
import { AiPromptField } from './AiPromptField';
import { AiSvgPanel } from './AiSvgPanel';
import {
  AiImageRatioPicker,
  aspectRatioFromValue,
  ratioValueFromAspect,
  type AiImageRatioValue,
} from './AiImageRatioPicker';
import { AiThemeColorsField } from './AiThemeColorsField';
import { UserAssetGrid, userAssetInsertAlt } from './UserAssetGrid';
import { useLoadMoreOnScroll } from './useLoadMoreOnScroll';

type AiImagePanelProps = {
  activeBrand: ResolvedBrand | null;
  request: AiImageRequest | null;
  onConsumeRequest: () => void;
  onInsertImage: (payload: {
    alt: string;
    src: string;
    width?: number;
    height?: number;
    fit?: 'contain' | 'cover';
    probeSrc?: string;
  }) => void;
};

type PanelImage = {
  dataUrl?: string;
  id: string;
  label?: string;
  /** Lets the edit form keep the raster-only actions off SVG sources. */
  mediaType?: string;
  preview: string;
  url?: string;
};

const REFERENCE_IMAGE_ACCEPT = 'image/png,image/jpeg,image/webp,image/svg+xml';
const EDIT_IMAGE_ACCEPT = 'image/png,image/jpeg,image/webp';

/**
 * Survives React Strict Mode's mount → unmount → remount (which resets component
 * refs) so a single aiImageRequest nonce is applied only once.
 */
let lastConsumedAiImageRequestNonce: number | null = null;

function toReferenceInput(image: PanelImage): AiImageReferenceInput {
  return image.dataUrl ? { dataUrl: image.dataUrl } : { url: image.url ?? image.preview };
}

export function AiImagePanel({
  activeBrand,
  request,
  onConsumeRequest,
  onInsertImage,
}: AiImagePanelProps) {
  const referenceInputRef = useRef<HTMLInputElement>(null);
  const editInputRef = useRef<HTMLInputElement>(null);
  const sentinelRef = useRef<HTMLDivElement>(null);

  const [tab, setTab] = useState<'generate' | 'edit' | 'svg'>('generate');

  const [prompt, setPrompt] = useState('');
  const [style, setStyle] = useState('auto');
  const [sizeValue, setSizeValue] = useState<AiImageRatioValue>(() =>
    ratioValueFromAspect(DEFAULT_AI_IMAGE_ASPECT_RATIO),
  );
  const [quality, setQuality] = useState<AiImageQuality>(DEFAULT_AI_IMAGE_QUALITY);
  const [model, setModel] = useState(DEFAULT_AI_IMAGE_MODEL);
  const [fileFormat, setFileFormat] = useState<AiImageFileFormat>(DEFAULT_AI_IMAGE_FILE_FORMAT);
  const [references, setReferences] = useState<PanelImage[]>([]);
  const [themeColors, setThemeColors] = useState(() => themeColorsFromBrand(activeBrand));

  const [editSource, setEditSource] = useState<PanelImage | null>(null);

  const { isSubmitting, run: runSubmit } = useSubmitGuard();
  const [optimizingPrompt, setOptimizingPrompt] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [modelMenuOpen, setModelMenuOpen] = useState(false);
  const modelMenuRef = useRef<HTMLDivElement>(null);
  const hasReferences = references.length > 0;
  const selectedModelLabel =
    AI_IMAGE_MODELS.find((option) => option.value === model)?.label ?? model;

  useOutsideClick(modelMenuRef, modelMenuOpen, () => setModelMenuOpen(false));

  useEffect(() => {
    setQuality((current) => coerceQualityForModel(model, current));
  }, [model]);

  useEffect(() => {
    setThemeColors(themeColorsFromBrand(activeBrand));
  }, [activeBrand?.id, activeBrand?.kind]);

  const availableQualities = qualitiesForModel(model);

  const [assets, setAssets] = useState<UserAssetRecord[]>([]);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [listError, setListError] = useState<string | null>(null);
  const [loadMoreError, setLoadMoreError] = useState<string | null>(null);
  const hasMore = hasMoreItems(assets.length, total);

  const loadAssets = useCallback(async (nextPage: number, append: boolean) => {
    if (append) {
      setLoadingMore(true);
    } else {
      setLoading(true);
    }
    setListError(null);
    setLoadMoreError(null);

    try {
      const result = await listUserAssets({ source: 'ai', page: nextPage });
      const items = resolveUserAssetDisplayUrls(result.items);
      setAssets((prev) => (append ? [...prev, ...items] : items));
      setPage(result.page);
      setTotal(result.total);
    } catch (loadError) {
      const message =
        loadError instanceof Error ? loadError.message : 'Failed to load AI images.';
      if (append) {
        setLoadMoreError(message);
      } else {
        setAssets([]);
        setTotal(0);
        setListError(message);
      }
    } finally {
      setLoading(false);
      setLoadingMore(false);
    }
  }, []);

  useEffect(() => {
    void loadAssets(1, false);
  }, [loadAssets]);

  const loadMore = useCallback(() => {
    if (!hasMore || loading || loadingMore) {
      return;
    }
    void loadAssets(page + 1, true);
  }, [hasMore, loadAssets, loading, loadingMore, page]);

  useLoadMoreOnScroll({
    enabled: hasMore && !loading && !loadingMore && assets.length > 0,
    observeKey: assets.length,
    onLoadMore: loadMore,
    sentinelRef,
  });

  const switchTab = useCallback((next: 'generate' | 'edit' | 'svg') => {
    // Panel-level submitError is shared by generate + edit file reads; clear on
    // tab change so a Generation credits failure does not stick on Editing.
    setSubmitError(null);
    setTab(next);
  }, []);

  const addReference = useCallback((image: Omit<PanelImage, 'id'>) => {
    setReferences((current) =>
      current.length >= AI_IMAGE_MAX_REFERENCE_IMAGES
        ? current
        : [...current, { ...image, id: crypto.randomUUID() }],
    );
    // Recraft can't take reference images via AI Gateway — switch away automatically.
    setModel((current) =>
      modelSupportsReferenceImages(current) ? current : DEFAULT_AI_IMAGE_MODEL,
    );
  }, []);

  const openInEditTab = useCallback(
    (image: Omit<PanelImage, 'id'>) => {
      setEditSource({ ...image, id: crypto.randomUUID() });
      switchTab('edit');
    },
    [switchTab],
  );
  useEffect(() => {
    if (!request) {
      return;
    }
    // Strict Mode re-runs this effect before the parent clears `request`; skip
    // duplicate apply for the same nonce (also covers remount with reset refs).
    if (lastConsumedAiImageRequestNonce === request.nonce) {
      onConsumeRequest();
      return;
    }
    lastConsumedAiImageRequestNonce = request.nonce;

    const image = { preview: request.image.url, url: request.image.url, label: request.image.label };
    if (request.tab === 'edit') {
      openInEditTab(image);
    } else {
      switchTab('generate');
      addReference(image);
    }
    onConsumeRequest();
  }, [request, addReference, openInEditTab, onConsumeRequest, switchTab]);

  const handleReferenceFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? []);
    event.target.value = '';
    if (files.length === 0) {
      return;
    }

    void (async () => {
      setSubmitError(null);
      try {
        const capacity = AI_IMAGE_MAX_REFERENCE_IMAGES - references.length;
        for (const file of files.slice(0, Math.max(capacity, 0))) {
          const dataUrl = await fileToImageDataUrl(file);
          addReference({ dataUrl, preview: dataUrl, label: file.name });
        }
      } catch (error) {
        setSubmitError(error instanceof Error ? error.message : 'Failed to read the image.');
      }
    })();
  };

  const handleEditFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) {
      return;
    }

    void (async () => {
      setSubmitError(null);
      try {
        const dataUrl = await fileToImageDataUrl(file);
        openInEditTab({ dataUrl, mediaType: file.type, preview: dataUrl, label: file.name });
      } catch (error) {
        setSubmitError(error instanceof Error ? error.message : 'Failed to read the image.');
      }
    })();
  };

  const handleGenerate = () => {
    const text = prompt.trim();
    if (text.length < AI_PROMPT_OPTIMIZE_MIN_CHARS || optimizingPrompt) {
      return;
    }

    runSubmit(async () => {
      setSubmitError(null);

      try {
        const generated = await generateUserAsset({
          mode: 'generate',
          prompt: themeColors.length ? appendAiImageBrandColors(text, themeColors) : text,
          style,
          model,
          aspectRatio: aspectRatioFromValue(sizeValue),
          quality,
          fileFormat,
          referenceImages: references.map(toReferenceInput),
        });
        onInsertImage({ alt: generated.prompt, src: generated.src });
        await loadAssets(1, false);
      } catch (generateError) {
        setSubmitError(
          generateError instanceof Error ? generateError.message : 'Image generation failed.',
        );
      }
    });
  };

  async function handleOptimizePrompt() {
    if (optimizingPrompt || isSubmitting) {
      return;
    }
    setOptimizingPrompt(true);
    setSubmitError(null);
    try {
      const optimized = await optimizeUserPrompt({ kind: 'image', prompt });
      setPrompt(optimized);
    } catch (error) {
      setSubmitError(error instanceof Error ? error.message : 'Prompt optimization failed.');
    } finally {
      setOptimizingPrompt(false);
    }
  }

  const handleSelectAsset = (asset: UserAssetRecord) => {
    onInsertImage({
      alt: userAssetInsertAlt(asset),
      src: asset.src,
      ...(asset.displayUrl ? { probeSrc: asset.displayUrl } : {}),
    });
  };

  const handleAssetDeleted = (asset: UserAssetRecord) => {
    setAssets((prev) => prev.filter((item) => item.id !== asset.id));
    setTotal((prev) => Math.max(0, prev - 1));
    setSubmitError(null);
  };

  const handleAssetAction = (action: 'edit' | 'reference', asset: UserAssetRecord) => {
    if (!asset.displayUrl) {
      return;
    }
    const image = {
      mediaType: asset.mediaType,
      preview: asset.displayUrl,
      url: asset.displayUrl,
      label: userAssetInsertAlt(asset),
    };
    if (action === 'edit') {
      openInEditTab(image);
    } else {
      switchTab('generate');
      addReference(image);
    }
  };

  return (
    <div className={styles.aiPanel}>
      <input
        accept={REFERENCE_IMAGE_ACCEPT}
        aria-hidden="true"
        className={styles.hiddenInput}
        multiple
        onChange={handleReferenceFileChange}
        ref={referenceInputRef}
        tabIndex={-1}
        type="file"
      />
      <input
        accept={EDIT_IMAGE_ACCEPT}
        aria-hidden="true"
        className={styles.hiddenInput}
        onChange={handleEditFileChange}
        ref={editInputRef}
        tabIndex={-1}
        type="file"
      />

      <div className={styles.tabs} role="tablist">
        {(
          [
            { id: 'generate', label: 'Generation' },
            { id: 'edit', label: 'Editing' },
            { id: 'svg', label: 'SVG' },
          ] as const
        ).map((item) => (
          <button
            aria-selected={tab === item.id}
            className={tab === item.id ? `${styles.tab} ${styles.tabActive}` : styles.tab}
            key={item.id}
            onClick={() => switchTab(item.id)}
            role="tab"
            type="button"
          >
            {item.label}
          </button>
        ))}
      </div>

      {tab === 'generate' ? (
        <div className={styles.form}>
          <div className={styles.referenceRow}>
            {references.map((reference) => (
              <span className={styles.referenceChip} key={reference.id}>
                <img alt={reference.label ?? 'Reference image'} src={reference.preview} />
                <button
                  aria-label="Remove reference image"
                  onClick={() =>
                    setReferences((current) =>
                      current.filter((item) => item.id !== reference.id),
                    )
                  }
                  type="button"
                >
                  <X size={12} />
                </button>
              </span>
            ))}
            {references.length < AI_IMAGE_MAX_REFERENCE_IMAGES ? (
              <button
                aria-label="Add reference image"
                className={styles.referenceAdd}
                onClick={() => referenceInputRef.current?.click()}
                title="Add reference image"
                type="button"
              >
                <ImagePlus size={16} />
              </button>
            ) : null}
          </div>

          <AiPromptField
            ariaLabel="Image prompt"
            disabled={isSubmitting}
            maxLength={AI_IMAGE_MAX_PROMPT_CHARS}
            onChange={setPrompt}
            onOptimize={() => void handleOptimizePrompt()}
            optimizing={optimizingPrompt}
            placeholder="Describe the image in detail — subject, composition, style, lighting, colors, and mood…"
            rows={4}
            value={prompt}
          />

          <div className={styles.controls}>
            <div className={styles.controlsRowTwo}>
              <div className={styles.controlField}>
                <span>Model</span>
                <div className={styles.modelSelect} ref={modelMenuRef}>
                  <button
                    aria-expanded={modelMenuOpen}
                    aria-haspopup="listbox"
                    aria-label="Model"
                    className={styles.modelTrigger}
                    disabled={isSubmitting}
                    onClick={() => setModelMenuOpen((open) => !open)}
                    type="button"
                  >
                    <span>{selectedModelLabel}</span>
                    <ChevronDown size={14} />
                  </button>
                  {modelMenuOpen ? (
                    <ul aria-label="Model" className={styles.modelMenu} role="listbox">
                      {AI_IMAGE_MODELS.map((option) => {
                        const unsupportedWithRefs =
                          hasReferences && !modelSupportsReferenceImages(option.value);
                        return (
                          <li key={option.value}>
                            <button
                              aria-disabled={unsupportedWithRefs}
                              aria-selected={option.value === model}
                              className={
                                option.value === model
                                  ? `${styles.modelOption} ${styles.modelOptionActive}`
                                  : styles.modelOption
                              }
                              disabled={unsupportedWithRefs}
                              onClick={() => {
                                setModel(option.value);
                                setModelMenuOpen(false);
                              }}
                              role="option"
                              title={unsupportedWithRefs ? '不支持' : undefined}
                              type="button"
                            >
                              <span className={styles.modelOptionLabel}>{option.label}</span>
                              <span className={styles.modelOptionDescription}>
                                {option.description}
                              </span>
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  ) : null}
                </div>
              </div>
              <label className={styles.controlField}>
                <span>Format</span>
                <select
                  aria-label="File format"
                  disabled={isSubmitting}
                  onChange={(event) => setFileFormat(event.target.value as AiImageFileFormat)}
                  value={fileFormat}
                >
                  {AI_IMAGE_FILE_FORMATS.map((format) => (
                    <option key={format} value={format}>
                      {format.toUpperCase()}
                    </option>
                  ))}
                </select>
              </label>
              <div className={styles.controlField}>
                <span>Colors</span>
                <AiThemeColorsField
                  colors={themeColors}
                  disabled={isSubmitting}
                  onChange={setThemeColors}
                />
              </div>
            </div>

            <div className={styles.controlsRowThree}>
              <label className={styles.controlField}>
                <span>Style</span>
                <select
                  aria-label="Style"
                  disabled={isSubmitting}
                  onChange={(event) => setStyle(event.target.value)}
                  value={style}
                >
                  {AI_IMAGE_STYLES.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </label>
              <div className={styles.controlField}>
                <span>Ratio</span>
                <AiImageRatioPicker
                  ariaLabel="Aspect ratio"
                  disabled={isSubmitting}
                  onChange={setSizeValue}
                  value={sizeValue}
                />
              </div>
              <label className={styles.controlField}>
                <span>Quality</span>
                <select
                  aria-label="Quality"
                  disabled={isSubmitting}
                  onChange={(event) => setQuality(event.target.value as AiImageQuality)}
                  value={quality}
                >
                  {availableQualities.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          </div>

          {submitError ? <p className={styles.error}>{submitError}</p> : null}
          <button
            className={styles.submitButton}
            disabled={
              isSubmitting ||
              optimizingPrompt ||
              prompt.trim().length < AI_PROMPT_OPTIMIZE_MIN_CHARS
            }
            onClick={handleGenerate}
            type="button"
          >
            <Sparkles size={14} />
            {isSubmitting ? 'Generating…' : 'Generate'}
          </button>
        </div>
      ) : tab === 'edit' ? (
        <>
          {submitError ? <p className={styles.error}>{submitError}</p> : null}
          <AiImageEditForm
            source={editSource}
            onClearSource={() => setEditSource(null)}
            onPickSource={() => editInputRef.current?.click()}
            onResult={async (generated) => {
              onInsertImage({ alt: generated.prompt, src: generated.src });
              await loadAssets(1, false);
            }}
          />
        </>
      ) : (
        <AiSvgPanel
          activeBrand={activeBrand}
          onGenerated={() => loadAssets(1, false)}
          onInsertImage={onInsertImage}
        />
      )}

      <div className={styles.assetSection}>
        <UserAssetGrid
          assets={assets}
          emptyLabel="No AI images yet"
          error={listError}
          footer={
            hasMore || loadingMore || loadMoreError ? (
              <div
                className={
                  loadMoreError
                    ? `${styles.loadMoreStatus} ${styles.loadMoreStatusError}`
                    : styles.loadMoreStatus
                }
                ref={sentinelRef}
              >
                {loadingMore ? 'Loading more…' : null}
                {!loadingMore && loadMoreError ? loadMoreError : null}
              </div>
            ) : null
          }
          loading={loading}
          onAssetAction={handleAssetAction}
          onDeleteError={setSubmitError}
          onDeleted={handleAssetDeleted}
          onSelect={handleSelectAsset}
        />
      </div>
    </div>
  );
}
