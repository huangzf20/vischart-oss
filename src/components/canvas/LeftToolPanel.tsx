import {
  ChevronDown,
  ChevronRight,
  Upload,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react';
import type { AiImageRequest } from '../../lib/aiImageOptions';
import type { CanvasDocument, TextElement } from '../../lib/canvasModel';
import type { BrandSelection, ResolvedBrand } from '../../lib/brandModel';
import { isLineLikeShape } from '../../lib/canvasModel';
import { chartGroups, type ChartGroupId } from '../../lib/chartTypes';
import { ShapeGlyph } from '../../lib/canvasShapes';
import { computeCurvedTextLayout } from '../../lib/curvedText';
import { loadGoogleFont } from '../../lib/googleFonts';
import {
  listUserAssets,
  resolveUserAssetDisplayUrls,
  type UserAssetRecord,
  type UserAssetSource,
} from '../../lib/userAssetStore';
import { hasMoreItems } from '../../lib/scrollParent';
import { AiImagePanel } from './AiImagePanel';
import { BrandPanel } from './BrandPanel';
import { CurvedTextView } from './CurvedTextView';
import { LayerInspector } from './LayerInspector';
import type { PlazaTemplateCard } from '../../lib/plazaTemplatesClient';
import {
  chartPresets,
  shapePresets,
  textPresets,
  toolLabels,
  type ChartPreset,
  type ShapePreset,
  type TextPreset,
  type ToolId,
} from './canvasToolPanelContent';
import { CanvasTemplateGallery } from './CanvasTemplateGallery';
import { getChartPreviewSrc } from './chartPreviews';
import styles from './LeftToolPanel.module.css';
import {
  textComboFontValue,
  type TextComboLayer,
  type TextComboTemplate,
} from './textComboTemplates';
import { IconAssetSearch } from './IconAssetSearch';
import { OpenMojiAssetSearch } from './OpenMojiAssetSearch';
import { UnsplashAssetSearch } from './UnsplashAssetSearch';
import { UserAssetGrid, userAssetInsertAlt } from './UserAssetGrid';
import { useLoadMoreOnScroll } from './useLoadMoreOnScroll';

type LeftToolPanelProps = {
  activeBrand: ResolvedBrand | null;
  activeTool: ToolId;
  aiImageRequest: AiImageRequest | null;
  brandPresets: ResolvedBrand[];
  brandSelection: BrandSelection | null;
  canvasDocument: CanvasDocument;
  customBrands: ResolvedBrand[];
  onApplyBrand: () => void;
  onAiImageAction: (request: {
    image: { label?: string; url: string };
    tab: 'generate' | 'edit';
  }) => void;
  onBrandChange: (selection: BrandSelection | null) => void;
  onClose: () => void;
  onConsumeAiImageRequest: () => void;
  onInsertChart: (preset: ChartPreset) => void;
  onInsertImage: (payload: {
    alt: string;
    src: string;
    width?: number;
    height?: number;
    fit?: 'contain' | 'cover';
    probeSrc?: string;
  }) => void;
  onInsertShape: (preset: ShapePreset) => void;
  onInsertText: (preset: TextPreset) => void;
  onInsertTextCombo: (template: TextComboTemplate) => void;
  onMoveLayer: (elementId: string, direction: 'forward' | 'backward') => void;
  onOpenTemplate: (template: PlazaTemplateCard) => void;
  onReloadBrands: () => Promise<ResolvedBrand[]>;
  onSelectLayer: (elementId: string) => void;
  onUploadImage: (file: File) => void | Promise<void>;
};

async function fetchUserAssetsPage(
  source: UserAssetSource,
  page: number,
): Promise<{ items: UserAssetRecord[]; page: number; total: number }> {
  const result = await listUserAssets({ source, page });
  return {
    items: resolveUserAssetDisplayUrls(result.items),
    page: result.page,
    total: result.total,
  };
}

function ChartGroupSection({
  canExpand,
  expanded,
  groupLabel,
  onInsertChart,
  onToggle,
  presets,
}: {
  canExpand: boolean;
  expanded: boolean;
  groupLabel: string;
  onInsertChart: (preset: ChartPreset) => void;
  onToggle: () => void;
  presets: ChartPreset[];
}) {
  const sectionRef = useRef<HTMLElement>(null);
  const prevExpandedRef = useRef(expanded);

  useEffect(() => {
    const justExpanded = expanded && !prevExpandedRef.current;
    prevExpandedRef.current = expanded;
    if (!justExpanded) {
      return;
    }
    // Expand grows downward; nearest would no-op when the header is already visible.
    sectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [expanded]);

  return (
    <section className={styles.chartGroup} ref={sectionRef}>
      <button
        aria-expanded={canExpand ? expanded : undefined}
        className={styles.chartGroupHeader}
        onClick={() => {
          if (canExpand) {
            onToggle();
          }
        }}
        type="button"
      >
        <span>{groupLabel}</span>
        {canExpand ? (
          <span className={styles.chartGroupHeaderIcon}>
            {expanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
          </span>
        ) : null}
      </button>
      <div className={styles.chartGrid}>
        {presets.map((preset) => (
          <button
            className={styles.chartCard}
            key={preset.id}
            onClick={() => onInsertChart(preset)}
            title={preset.label}
            type="button"
          >
            <span className={`${styles.chartCardPreview} ${styles.chartCardPreviewIllustrated}`}>
              <img
                alt=""
                className={styles.chartCardPreviewSvg}
                draggable={false}
                src={getChartPreviewSrc(preset.chartType)}
              />
            </span>
            <span className={styles.chartCardLabel}>{preset.label}</span>
          </button>
        ))}
      </div>
    </section>
  );
}

function ChartPresetGroups({
  onInsertChart,
}: {
  onInsertChart: (preset: ChartPreset) => void;
}) {
  const [expandedGroups, setExpandedGroups] = useState<Set<ChartGroupId>>(new Set());

  const toggleGroup = (groupId: ChartGroupId) => {
    setExpandedGroups((current) => {
      const next = new Set(current);
      if (next.has(groupId)) {
        next.delete(groupId);
      } else {
        next.add(groupId);
      }
      return next;
    });
  };

  return (
    <div className={styles.chartGroups}>
      {chartGroups.map((group) => {
        const presets = chartPresets.filter((preset) => preset.group === group.id);
        if (presets.length === 0) {
          return null;
        }
        const canExpand = presets.length > 3;
        const expanded = expandedGroups.has(group.id);
        const visiblePresets = expanded ? presets : presets.slice(0, 3);
        return (
          <ChartGroupSection
            canExpand={canExpand}
            expanded={expanded}
            groupLabel={group.label}
            key={group.id}
            onInsertChart={onInsertChart}
            onToggle={() => toggleGroup(group.id)}
            presets={visiblePresets}
          />
        );
      })}
    </div>
  );
}

function textComboLayerAsElement(layer: TextComboLayer, id: string): TextElement {
  return {
    id,
    type: 'text',
    name: id,
    x: layer.x,
    y: layer.y,
    width: layer.width,
    height: layer.height,
    rotation: 0,
    content: layer.content,
    fontSize: layer.fontSize,
    fontWeight: layer.fontWeight,
    color: layer.color,
    fontFamily: textComboFontValue(layer),
    align: layer.align ?? 'left',
    ...(layer.curveAmount ? { curveAmount: layer.curveAmount } : {}),
  };
}

function TextComboPreviewLayer({
  layer,
  fontsReady,
}: {
  layer: TextComboLayer;
  fontsReady: boolean;
}) {
  const curveAmount = layer.curveAmount ?? 0;
  const element = textComboLayerAsElement(layer, 'preview');
  const curvedLayout =
    fontsReady && curveAmount !== 0
      ? computeCurvedTextLayout(element, curveAmount)
      : null;

  return (
    <span
      className={styles.comboPreviewLayer}
      style={{
        left: layer.x,
        top: layer.y,
        width: layer.width,
        height: layer.height,
        color: layer.color,
        fontFamily: textComboFontValue(layer),
        fontSize: layer.fontSize,
        fontWeight: layer.fontWeight,
        justifyContent:
          layer.align === 'center' ? 'center' : layer.align === 'right' ? 'flex-end' : 'flex-start',
        textAlign: layer.align ?? 'left',
      }}
    >
      {curvedLayout ? (
        <span
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            width: '100%',
            height: '100%',
            overflow: 'hidden',
          }}
        >
          <span
            style={{
              display: 'block',
              width: curvedLayout.width,
              height: curvedLayout.height,
              transform: `scale(${Math.min(
                layer.width / Math.max(curvedLayout.width, 1),
                layer.height / Math.max(curvedLayout.height, 1),
              )})`,
              transformOrigin: 'center center',
            }}
          >
            <CurvedTextView element={element} layout={curvedLayout} showGuide={false} />
          </span>
        </span>
      ) : (
        layer.content
      )}
    </span>
  );
}

function TextComboPreview({ template }: { template: TextComboTemplate }) {
  const stageRef = useRef<HTMLSpanElement>(null);
  const [fontsReady, setFontsReady] = useState(false);

  useEffect(() => {
    const node = stageRef.current;
    if (!node) {
      return;
    }

    let cancelled = false;
    const families = [...new Set(template.layers.map((layer) => layer.fontFamily))];

    const loadVisibleFonts = () => {
      void Promise.all(families.map((family) => loadGoogleFont(family))).then(() => {
        if (!cancelled) {
          setFontsReady(true);
        }
      });
    };

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          observer.disconnect();
          loadVisibleFonts();
        }
      },
      { root: null, rootMargin: '120px 0px', threshold: 0.01 },
    );
    observer.observe(node);

    return () => {
      cancelled = true;
      observer.disconnect();
    };
  }, [template]);

  return (
    <span
      className={styles.comboPreviewStage}
      ref={stageRef}
      style={
        {
          aspectRatio: `${template.width} / ${template.height}`,
          ['--combo-w' as string]: `${template.width}px`,
          opacity: fontsReady ? 1 : 0.35,
        } as CSSProperties
      }
    >
      <span
        className={styles.comboPreviewCanvas}
        style={{
          width: template.width,
          height: template.height,
        }}
      >
        {template.layers.map((layer, index) => (
          <TextComboPreviewLayer
            key={`${template.id}-${index}`}
            layer={layer}
            fontsReady={fontsReady}
          />
        ))}
      </span>
    </span>
  );
}

export function LeftToolPanel({
  activeBrand,
  activeTool,
  aiImageRequest,
  brandPresets,
  brandSelection,
  canvasDocument,
  customBrands,
  onApplyBrand,
  onAiImageAction,
  onBrandChange,
  onClose,
  onConsumeAiImageRequest,
  onInsertChart,
  onInsertImage,
  onInsertShape,
  onInsertText,
  onInsertTextCombo,
  onMoveLayer,
  onOpenTemplate,
  onReloadBrands,
  onSelectLayer,
  onUploadImage,
}: LeftToolPanelProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const uploadSentinelRef = useRef<HTMLDivElement>(null);
  const [shapeTab, setShapeTab] = useState<'shapes' | 'icons' | 'emoji'>('shapes');
  const [comboTemplates, setComboTemplates] = useState<TextComboTemplate[]>([]);
  const [uploadAssets, setUploadAssets] = useState<UserAssetRecord[]>([]);
  const [uploadPage, setUploadPage] = useState(1);
  const [uploadTotal, setUploadTotal] = useState(0);
  const [uploadLoading, setUploadLoading] = useState(false);
  const [uploadLoadingMore, setUploadLoadingMore] = useState(false);
  const [uploadListError, setUploadListError] = useState<string | null>(null);
  const [uploadLoadMoreError, setUploadLoadMoreError] = useState<string | null>(null);
  const [uploadActionError, setUploadActionError] = useState<string | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const uploadHasMore = hasMoreItems(uploadAssets.length, uploadTotal);

  const loadUploadAssets = useCallback(async (page: number, append: boolean) => {
    if (append) {
      setUploadLoadingMore(true);
    } else {
      setUploadLoading(true);
    }
    setUploadListError(null);
    setUploadLoadMoreError(null);

    try {
      const result = await fetchUserAssetsPage('upload', page);
      setUploadAssets((prev) => (append ? [...prev, ...result.items] : result.items));
      setUploadPage(result.page);
      setUploadTotal(result.total);
    } catch (loadError) {
      const message =
        loadError instanceof Error ? loadError.message : 'Failed to load uploads.';
      if (append) {
        setUploadLoadMoreError(message);
      } else {
        setUploadAssets([]);
        setUploadTotal(0);
        setUploadListError(message);
      }
    } finally {
      setUploadLoading(false);
      setUploadLoadingMore(false);
    }
  }, []);

  useEffect(() => {
    if (contentRef.current) {
      contentRef.current.scrollTop = 0;
    }
  }, [activeTool]);

  useEffect(() => {
    if (activeTool !== 'upload') {
      return;
    }

    void loadUploadAssets(1, false);
  }, [activeTool, loadUploadAssets]);

  // The combo catalog is a few hundred KB of layout data; only the Text tool
  // shows it, so it is fetched the first time that tool is opened.
  useEffect(() => {
    if (activeTool !== 'text' || comboTemplates.length > 0) {
      return;
    }

    let cancelled = false;
    void import('./textComboTemplateData').then((module) => {
      if (!cancelled) {
        setComboTemplates(module.textComboTemplates);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [activeTool, comboTemplates.length]);

  const loadMoreUploadAssets = useCallback(() => {
    if (!uploadHasMore || uploadLoading || uploadLoadingMore) {
      return;
    }
    void loadUploadAssets(uploadPage + 1, true);
  }, [loadUploadAssets, uploadHasMore, uploadLoading, uploadLoadingMore, uploadPage]);

  useLoadMoreOnScroll({
    enabled:
      activeTool === 'upload' &&
      uploadHasMore &&
      !uploadLoading &&
      !uploadLoadingMore &&
      uploadAssets.length > 0,
    observeKey: uploadAssets.length,
    onLoadMore: loadMoreUploadAssets,
    sentinelRef: uploadSentinelRef,
  });

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';

    if (!file) {
      return;
    }

    void (async () => {
      setIsUploading(true);
      setUploadActionError(null);

      try {
        await onUploadImage(file);
        await loadUploadAssets(1, false);
      } catch (uploadError) {
        setUploadActionError(
          uploadError instanceof Error ? uploadError.message : 'Upload failed.',
        );
      } finally {
        setIsUploading(false);
      }
    })();
  };

  const handleSelectUserAsset = (asset: UserAssetRecord) => {
    onInsertImage({
      alt: userAssetInsertAlt(asset),
      src: asset.src,
      ...(asset.displayUrl ? { probeSrc: asset.displayUrl } : {}),
    });
  };

  const handleUserAssetAction = (action: 'edit' | 'reference', asset: UserAssetRecord) => {
    if (!asset.displayUrl) {
      return;
    }
    onAiImageAction({
      tab: action === 'edit' ? 'edit' : 'generate',
      image: { url: asset.displayUrl, label: userAssetInsertAlt(asset) },
    });
  };

  const handleUserAssetDeleted = (asset: UserAssetRecord) => {
    setUploadAssets((prev) => prev.filter((item) => item.id !== asset.id));
    setUploadTotal((prev) => Math.max(0, prev - 1));
    setUploadActionError(null);
  };

  const renderContent = () => {
    switch (activeTool) {
      case 'brand':
        return (
          <BrandPanel
            activeBrand={activeBrand}
            customBrands={customBrands}
            onApply={onApplyBrand}
            onChange={onBrandChange}
            onReloadBrands={onReloadBrands}
            presets={brandPresets}
            selection={brandSelection}
          />
        );

      case 'templates':
        return <CanvasTemplateGallery onOpen={onOpenTemplate} />;

      case 'chart':
        return <ChartPresetGroups onInsertChart={onInsertChart} />;

      case 'text':
        return (
          <>
            <div className={styles.textList}>
              {textPresets.map((preset) => (
                <button
                  aria-label={preset.label}
                  className={styles.textCard}
                  key={preset.id}
                  onClick={() => onInsertText(preset)}
                  title={preset.label}
                  type="button"
                >
                  <span
                    className={styles.textPreview}
                    style={{
                      color: preset.color,
                      fontSize: Math.min(Math.max(preset.fontSize * 0.55, 14), 22),
                      fontWeight: preset.fontWeight,
                    }}
                  >
                    {preset.content}
                  </span>
                </button>
              ))}
            </div>
            <div className={styles.sectionHeader}>
              <h3>Templates</h3>
            </div>
            <div className={styles.comboGrid}>
              {comboTemplates.map((template) => (
                <button
                  aria-label={template.label}
                  className={styles.comboCard}
                  key={template.id}
                  onClick={() => onInsertTextCombo(template)}
                  title={template.label}
                  type="button"
                >
                  <TextComboPreview template={template} />
                </button>
              ))}
            </div>
          </>
        );

      case 'shape':
        return (
          <div className={styles.shapePanel}>
            <div className={styles.tabs} role="tablist">
              {(
                [
                  { id: 'shapes', label: 'Shapes' },
                  { id: 'icons', label: 'Icons' },
                  { id: 'emoji', label: 'Emoji' },
                ] as const
              ).map((tab) => (
                <button
                  aria-selected={shapeTab === tab.id}
                  className={shapeTab === tab.id ? `${styles.tab} ${styles.tabActive}` : styles.tab}
                  key={tab.id}
                  onClick={() => setShapeTab(tab.id)}
                  role="tab"
                  type="button"
                >
                  {tab.label}
                </button>
              ))}
            </div>
            {shapeTab === 'icons' ? (
              <IconAssetSearch onInsertImage={onInsertImage} />
            ) : shapeTab === 'emoji' ? (
              <OpenMojiAssetSearch onInsertImage={onInsertImage} />
            ) : (
              <div className={`${styles.grid} ${styles.shapeGrid}`}>
                {shapePresets.map((preset) => (
                  <button
                    aria-label={preset.label}
                    className={styles.card}
                    key={preset.id}
                    onClick={() => onInsertShape(preset)}
                    title={preset.label}
                    type="button"
                  >
                    <span className={`${styles.cardPreview} ${styles.shapePreview}`}>
                      <ShapeGlyph
                        fill={
                          isLineLikeShape(preset.shapeKind)
                            ? 'none'
                            : (preset.fill ?? '#dbe7ff')
                        }
                        radius={preset.radius}
                        shapeKind={preset.shapeKind}
                        size={40}
                        stroke={preset.stroke}
                        strokeWidth={2}
                      />
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        );

      case 'assets':
        return (
          <UnsplashAssetSearch
            onImageAction={(action, image) =>
              onAiImageAction({ tab: action === 'edit' ? 'edit' : 'generate', image })
            }
            onInsertImage={onInsertImage}
          />
        );

      case 'layers':
        return (
          <LayerInspector
            document={canvasDocument}
            onMove={onMoveLayer}
            onSelect={onSelectLayer}
          />
        );

      case 'upload':
        return (
          <>
            <input
              accept="image/png,image/jpeg,image/webp,image/svg+xml"
              aria-hidden="true"
              className={styles.hiddenInput}
              onChange={handleFileChange}
              ref={fileInputRef}
              tabIndex={-1}
              type="file"
            />
            <button
              className={styles.uploadZone}
              disabled={isUploading}
              onClick={() => fileInputRef.current?.click()}
              type="button"
            >
              <Upload size={28} />
              <strong>{isUploading ? 'Uploading…' : 'Upload an image'}</strong>
              <span>PNG, JPG, WebP or SVG</span>
            </button>
            {uploadActionError ? <p className={styles.uploadActionError}>{uploadActionError}</p> : null}
            <div className={styles.assetSection}>
              <UserAssetGrid
                assets={uploadAssets}
                emptyLabel="No uploads yet"
                error={uploadListError}
                footer={
                  uploadHasMore || uploadLoadingMore || uploadLoadMoreError ? (
                    <div
                      className={
                        uploadLoadMoreError
                          ? `${styles.loadMoreStatus} ${styles.loadMoreStatusError}`
                          : styles.loadMoreStatus
                      }
                      ref={uploadSentinelRef}
                    >
                      {uploadLoadingMore ? 'Loading more…' : null}
                      {!uploadLoadingMore && uploadLoadMoreError ? uploadLoadMoreError : null}
                    </div>
                  ) : null
                }
                loading={uploadLoading}
                onAssetAction={handleUserAssetAction}
                onDeleteError={setUploadActionError}
                onDeleted={handleUserAssetDeleted}
                onSelect={handleSelectUserAsset}
              />
            </div>
          </>
        );

      case 'aiImage':
        return (
          <AiImagePanel
            activeBrand={activeBrand}
            request={aiImageRequest}
            onConsumeRequest={onConsumeAiImageRequest}
            onInsertImage={onInsertImage}
          />
        );

      default:
        return null;
    }
  };

  return (
    <aside aria-label={`${toolLabels[activeTool]} panel`} className={styles.panel}>
      <header className={styles.header}>
        <h2>{toolLabels[activeTool]}</h2>
        <button aria-label="Close panel" className={styles.closeButton} onClick={onClose} type="button">
          <X size={18} />
        </button>
      </header>
      <div className={styles.content} ref={contentRef}>
        {renderContent()}
      </div>
    </aside>
  );
}
