import {
  ArrowLeft,
  ArrowLeftToLine,
  ArrowRightToLine,
  ArrowLeftRight,
  ArrowUp,
  ArrowUpDown,
  ArrowDown,
  ArrowUpToLine,
  ArrowDownToLine,
  BarChart3,
  ChevronLeft,
  ChevronRight,
  Copy,
  ClipboardPaste,
  Hand,
  Image,
  Layers,
  LayoutTemplate,
  Minus,
  Palette,
  Plus,
  Redo2,
  Shapes,
  Share2,
  Trash2,
  Type,
  Undo2,
  Download,
  Upload,
  Wallpaper,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState, type MutableRefObject } from 'react';
import type { AiImageRequest } from '../lib/aiImageOptions';
import { shouldShowAiAssistantForElement } from '../lib/aiAssistantVisibility';
import { applyBrandToDocument, applyBrandToNewElement } from '../lib/brandApply';
import { upsertCanvasFontAsset } from '../lib/brandFonts';
import { embedUsedUploadedBrandFonts } from '../lib/fonts';
import { appendUniqueBrandColors } from '../lib/brandModel';
import type { BrandSelection, ResolvedBrand } from '../lib/brandModel';
import { listBrands } from '../lib/brandStore';
import { brandPresets } from '../data/brandPresets';
import { mergeAiChartAssistantResult } from '../lib/aiChartAssistant';
import { getDefaultArtboardSize } from '../lib/artboardPresets';
import { getDefaultChartSettings } from '../lib/chartSettings';
import {
  countTreeDataLeaves,
  estimateHierarchyTreeFrameSize,
  isHierarchyTreeChart,
} from '../lib/chartTypes';
import { useOutsideClick } from '../lib/useOutsideClick';
import { backgroundImageLayerStyle } from '../lib/backgroundTransform';
import {
  imageAdjustmentsFilter,
  imageTemperatureTint,
  imageVignetteCss,
  resolveImageAdjustments,
  resolveImageOpacity,
  resolveImageVignette,
} from '../lib/imageStyle';
import { BrandPickerColorsProvider } from '../components/canvas/brandPickerColors';
import { CanvasElementView } from '../components/canvas/CanvasElementView';
import { CanvasTool } from '../components/canvas/CanvasTool';
import { DownloadDialog } from '../components/canvas/DownloadDialog';
import { ShareDialog } from '../components/canvas/ShareDialog';
import { ElementInspector } from '../components/canvas/ElementInspector';
import { FrameInspector } from '../components/canvas/FrameInspector';
import {
  ArtboardInspector,
  createBackgroundImageLayer,
} from '../components/canvas/ArtboardInspector';
import { AiAssistantPanel } from '../components/canvas/AiAssistantPanel';
import type {
  ChartPreset,
  ShapePreset,
  TextPreset,
  ToolId,
} from '../components/canvas/canvasToolPanelContent';
import { LeftToolPanel } from '../components/canvas/LeftToolPanel';
import {
  textComboFontValue,
  type TextComboTemplate,
} from '../components/canvas/textComboTemplates';
import { TemplatePreviewModal } from '../components/create/TemplatePreviewModal';
import {
  togglePlazaTemplateLike,
  type PlazaTemplateCard,
  type PlazaTemplateDocumentPayload,
} from '../lib/plazaTemplatesClient';
import { loadGoogleFont } from '../lib/googleFonts';
import {
  fitImageFrameToNaturalSize,
  loadImageNaturalSize,
  resolveImageInsertSizeAsync,
} from '../lib/imageInsertSize';
import { ResizeHandles } from '../components/canvas/ResizeHandles';
import type { CanvasHistory, DragState } from '../components/canvas/types';
import { CreditPricingButton } from '../components/credits/CreditPricingButton';
import {
  addBlankCanvasSlide,
  duplicateCanvasSlide,
  moveCanvasSlide,
  removeCanvasSlide,
  addCanvasElement,
  addCanvasElements,
  createDefaultCanvasDocument,
  createDefaultChartElement,
  createDefaultImageElement,
  createDefaultShapeElement,
  createDefaultShapeText,
  createDefaultTextElement,
  compactSlideBackground,
  getActiveCanvasElements,
  getActiveCanvasSlide,
  getPrimarySelectedElementId,
  getSlideBackgroundStyle,
  isCanvasElementSelected,
  moveCanvasElementLayer,
  removeCanvasElementAnywhere,
  setCanvasElementLayerIndex,
  setCanvasImageElementSrc,
  moveCanvasElements,
  normalizeCanvasDocument,
  removeCanvasElements,
  resolveDocumentArtboard,
  resolveDocumentDisplaySettings,
  selectAllActiveCanvasElements,
  selectCanvasElements,
  toggleCanvasElementSelection,
  switchCanvasSlide,
  updateCanvasElement,
  updateActiveSlideBackground,
  updateDocumentArtboard,
  updateDocumentDisplaySettings,
  type CanvasDisplaySettings,
  type CanvasDocument,
  type CanvasElement,
  type CanvasElementPatch,
  type CanvasFrame,
  type ImageElement,
  type LayerDirection,
  isLineLikeShape,
  shapeSupportsRichContent,
} from '../lib/canvasModel';
import { ImageCropOverlay } from '../components/canvas/ImageCropOverlay';
import {
  hitTestMarquee,
  normalizeMarqueeRect,
  resolveMarqueeSelection,
  type MarqueeRect,
} from '../lib/canvasMarquee';
import {
  boundsOfFrames,
  snapMoveFrame,
  type AlignmentGuide,
} from '../lib/canvasSnap';
import {
  findClipboardImage,
  parseCanvasClipboardElements,
  readCanvasClipboardText,
  serializeCanvasElements,
  writeCanvasClipboardText,
} from '../lib/canvasClipboard';
import { loadCanvasDocument, saveCanvasDocument } from '../lib/canvasDocumentStore';
import {
  exportCanvas,
  exportCanvasElementAsImage,
  type ExportRequest,
} from '../lib/canvasExport';
import { useBrandFonts, useCanvasFonts } from '../hooks/useCanvasFonts';
import { useSlideThumbnails } from '../hooks/useSlideThumbnails';
import { useImageNaturalSize } from '../hooks/useImageNaturalSize';
import { attachPointerDragEnd } from '../lib/attachPointerDragEnd';
import { applyResize, type ResizeHandle } from '../lib/resizeFrame';
import {
  applyRotation,
  frameCenter,
  pointerAngleDeg,
  pointerToCanvas,
} from '../lib/rotateFrame';
import {
  artboardCenter,
  insertFrameAtCenter,
  viewportCenterToCanvas,
} from '../lib/insertPosition';
import {
  CANVAS_MAX_ZOOM,
  CANVAS_MIN_ZOOM,
  computeFitZoom,
  scheduleStageCenter,
} from '../lib/canvasViewport';
import {
  getPageAlignmentPatch,
  type PageAlignment,
} from '../lib/canvasAlignment';
import { scaleTextFontSizeForResize } from '../lib/textMeasure';
import {
  CANVAS_AUTOSAVE_DELAY_MS,
  formatCanvasSaveLabel,
  isCanvasSaveHotkey,
  type CanvasSaveStatus,
} from '../lib/canvasSave';
import type { WorkspaceProject } from '../lib/projectCatalog';
import { loadRemoteCanvasDocument, persistProject, updateProjectBrand } from '../lib/projectStore';
import { scheduleProjectPreviewUpload } from '../lib/projectPreview';
import { uploadUserImage, validateUserAssetFile } from '../lib/userAssetStore';
import {
  assetRefKey,
  collectAssetRefs,
  createPublicUserAssetUrlMap,
  parseAssetSrc,
  resolveDisplaySrc,
  resolveElementDisplaySrc,
} from '../lib/userAssets';
import { isSupabaseConfigured } from '../lib/supabase';
import styles from './CanvasPage.module.css';

type CanvasPageProps = {
  leaveFlushRef?: MutableRefObject<(() => Promise<void>) | null>;
  onBack: () => void;
  onProjectUpdated?: (project: WorkspaceProject) => void;
  project: WorkspaceProject;
  userId: string;
};

type CanvasLoadState =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'ready'; document: CanvasDocument };

export function CanvasPage(props: CanvasPageProps) {
  const { onBack, project } = props;
  const { id: projectId, documentPath } = project;
  const [loadState, setLoadState] = useState<CanvasLoadState>(() => {
    const cached = loadCanvasDocument(projectId);
    if (cached) {
      return { status: 'ready', document: cached };
    }
    if (documentPath) {
      return { status: 'loading' };
    }
    return { status: 'ready', document: createDefaultCanvasDocument() };
  });

  useEffect(() => {
    if (loadState.status !== 'loading') {
      return;
    }

    let cancelled = false;
    const request = documentPath ? loadRemoteCanvasDocument(documentPath) : Promise.resolve(null);
    void request
      .catch((error: unknown) => {
        console.error('[CanvasPage] Failed to load canvas document', { projectId, error });
        return null;
      })
      .then((loaded) => {
        if (cancelled) {
          return;
        }
        if (!loaded) {
          setLoadState({ status: 'error' });
          return;
        }
        saveCanvasDocument(projectId, loaded);
        setLoadState({ status: 'ready', document: loaded });
      });

    return () => {
      cancelled = true;
    };
  }, [documentPath, loadState.status, projectId]);

  if (loadState.status === 'ready') {
    return <CanvasEditor {...props} initialDocument={loadState.document} />;
  }

  return (
    <section className={styles.workspace}>
      <header className={styles.topbar}>
        <div className={styles.titleGroup}>
          <button
            aria-label="Back to projects"
            className={styles.backButton}
            onClick={onBack}
            type="button"
          >
            <ArrowLeft size={18} />
          </button>
          <h1>{project.name}</h1>
        </div>
      </header>
      <div className={styles.documentStatus}>
        {loadState.status === 'error' ? (
          <>
            <p role="alert">Could not load this canvas.</p>
            <button
              className={styles.secondaryAction}
              onClick={() => setLoadState({ status: 'loading' })}
              type="button"
            >
              Retry
            </button>
          </>
        ) : (
          <p role="status">Loading canvas…</p>
        )}
      </div>
    </section>
  );
}

function CanvasEditor({
  initialDocument,
  leaveFlushRef,
  onBack,
  onProjectUpdated,
  project,
  userId,
}: CanvasPageProps & { initialDocument: CanvasDocument }) {
  const defaultArtboardSize = getDefaultArtboardSize();
  const [document, setDocument] = useState(() => normalizeCanvasDocument(initialDocument));
  useCanvasFonts(document);
  const [brandSelection, setBrandSelection] = useState<BrandSelection | null>(
    () => project.brandSelection ?? null,
  );
  const [customBrands, setCustomBrands] = useState<ResolvedBrand[]>([]);
  const activeBrand = useMemo(
    () =>
      brandSelection?.kind === 'preset'
        ? (brandPresets.find((brand) => brand.id === brandSelection.id) ?? null)
        : (customBrands.find((brand) => brand.id === brandSelection?.id) ?? null),
    [brandSelection, customBrands],
  );
  useBrandFonts(activeBrand?.fonts);
  const brandPickerColors = useMemo(
    () => (activeBrand ? appendUniqueBrandColors([], activeBrand.brandColors) : []),
    [activeBrand],
  );
  const [history, setHistory] = useState<CanvasHistory>({
    future: [],
    past: [],
  });
  const documentRef = useRef(document);
  documentRef.current = document;
  const historyRef = useRef(history);
  historyRef.current = history;
  const dirtyRevisionRef = useRef(0);
  const savedRevisionRef = useRef(0);
  const saveInFlightRef = useRef(false);
  const saveWaitersRef = useRef<Array<() => void>>([]);
  const autosaveTimerRef = useRef<number | undefined>(undefined);
  const dragHistorySnapshotRef = useRef<CanvasDocument | null>(null);
  /** Fallback copy buffer for browsers that deny reading the system clipboard. */
  const clipboardRef = useRef<CanvasElement[]>([]);
  const pasteOffsetRef = useRef(20);
  const pastedSignatureRef = useRef<string | null>(null);
  const [dragState, setDragState] = useState<DragState | null>(null);
  const dragStateRef = useRef<DragState | null>(null);
  dragStateRef.current = dragState;
  const detachPointerDragEndRef = useRef<(() => void) | null>(null);
  const [alignmentGuides, setAlignmentGuides] = useState<AlignmentGuide[]>([]);
  const [isArtboardSelected, setIsArtboardSelected] = useState(false);
  const [isDownloadDialogOpen, setIsDownloadDialogOpen] = useState(false);
  const [isShareDialogOpen, setIsShareDialogOpen] = useState(false);
  const [previewTemplate, setPreviewTemplate] = useState<PlazaTemplateCard | null>(null);
  const [templateApplyBusy, setTemplateApplyBusy] = useState(false);
  const [templateLikeBusyId, setTemplateLikeBusyId] = useState<string | null>(null);
  const [isExporting, setIsExporting] = useState(false);
  const [canvasName, setCanvasName] = useState(project.name);
  const [draftCanvasName, setDraftCanvasName] = useState(project.name);
  const [isEditingCanvasName, setIsEditingCanvasName] = useState(false);
  const [saveStatus, setSaveStatus] = useState<CanvasSaveStatus>('saved');
  const [assetUrlMap, setAssetUrlMap] = useState<Record<string, string>>({});
  const canvasNameRef = useRef(canvasName);
  canvasNameRef.current = canvasName;
  const [zoom, setZoom] = useState(100);
  const [isPagesExpanded, setIsPagesExpanded] = useState(false);
  const [pageContextMenu, setPageContextMenu] = useState<{
    slideId: string;
    x: number;
    y: number;
  } | null>(null);
  const [elementContextMenu, setElementContextMenu] = useState<{
    elementId: string;
    x: number;
    y: number;
  } | null>(null);
  const [elementContextSubmenu, setElementContextSubmenu] = useState<
    'page-alignment' | 'layer' | null
  >(null);
  const [artboardSize, setArtboardSize] = useState(() =>
    resolveDocumentArtboard(document, defaultArtboardSize),
  );

  const reloadBrands = useCallback(async () => {
    const brands = await listBrands();
    setCustomBrands(brands);
    setBrandSelection((current) => {
      const exists =
        current?.kind === 'preset'
          ? brandPresets.some((brand) => brand.id === current.id)
          : brands.some((brand) => brand.id === current?.id);
      if (current && !exists) {
        void updateProjectBrand(project.id, null)
          .then((updated) => onProjectUpdated?.(updated))
          .catch((error: unknown) => {
            console.error('[CanvasPage] Failed to clear missing project brand', {
              error,
              projectId: project.id,
            });
          });
        return null;
      }
      return current;
    });
    return brands;
  }, [onProjectUpdated, project.id]);

  useEffect(() => {
    void reloadBrands().catch(() => setCustomBrands([]));
  }, [reloadBrands]);

  const assetRefsSignature = useMemo(
    () =>
      collectAssetRefs(document)
        .map((ref) => assetRefKey(ref))
        .sort()
        .join('|'),
    [document],
  );

  useEffect(() => {
    if (!assetRefsSignature) {
      setAssetUrlMap({});
      return;
    }
    setAssetUrlMap(
      createPublicUserAssetUrlMap(collectAssetRefs(documentRef.current)),
    );
  }, [assetRefsSignature]);

  const artboardSizeRef = useRef(artboardSize);
  artboardSizeRef.current = artboardSize;
  const canvasNameInputRef = useRef<HTMLInputElement | null>(null);
  const downloadMenuRef = useRef<HTMLDivElement | null>(null);
  const shareMenuRef = useRef<HTMLDivElement | null>(null);
  const pagesClusterRef = useRef<HTMLDivElement | null>(null);
  const cardScrollRef = useRef<HTMLDivElement | null>(null);
  const stageRef = useRef<HTMLElement | null>(null);
  const inspectorPanelBodyRef = useRef<HTMLDivElement | null>(null);
  const artboardRef = useRef<HTMLDivElement | null>(null);
  const panDragRef = useRef<{
    scrollLeft: number;
    scrollTop: number;
    startX: number;
    startY: number;
  } | null>(null);
  const pendingDragRef = useRef<{
    captureTarget: HTMLElement;
    frame: CanvasFrame;
    handle?: ResizeHandle;
    mode: DragState['mode'];
    moveGroup?: DragState['moveGroup'];
    pointerId: number;
    startX: number;
    startY: number;
    target: DragState['target'];
  } | null>(null);
  const marqueeRef = useRef<{
    activated: boolean;
    additive: boolean;
    baselineSelectedIds: string[];
    current: { x: number; y: number };
    origin: { x: number; y: number };
    startClientX: number;
    startClientY: number;
  } | null>(null);
  const [marqueeRect, setMarqueeRect] = useState<MarqueeRect | null>(null);
  const DRAG_THRESHOLD = 5;
  const [isPanMode, setIsPanMode] = useState(false);
  const [isPanning, setIsPanning] = useState(false);
  const [editingElementId, setEditingElementId] = useState<string | null>(null);
  const [croppingElementId, setCroppingElementId] = useState<string | null>(null);
  const croppingElementIdRef = useRef<string | null>(null);
  croppingElementIdRef.current = croppingElementId;
  const [activeTool, setActiveTool] = useState<ToolId | null>(null);
  const [aiImageRequest, setAiImageRequest] = useState<AiImageRequest | null>(null);
  const [rightPanelTab, setRightPanelTab] = useState<'assistant' | 'properties'>('properties');
  const [isRightPanelExpanded, setIsRightPanelExpanded] = useState(true);
  const zoomScale = zoom / 100;
  const zoomRef = useRef(zoom);
  zoomRef.current = zoom;
  const scaledArtboardSize = {
    height: Math.round(artboardSize.height * zoomScale),
    width: Math.round(artboardSize.width * zoomScale),
  };
  const activeSlide = getActiveCanvasSlide(document);
  const activeElements = getActiveCanvasElements(document);
  const displaySettings = resolveDocumentDisplaySettings(document);
  const imageBackground = activeSlide.background?.image;
  const imageBackgroundSrc = imageBackground
    ? resolveDisplaySrc(imageBackground.src, assetUrlMap)
    : undefined;
  const backgroundImageSize = useImageNaturalSize(imageBackgroundSrc);
  const slideBackgroundStyle = getSlideBackgroundStyle(activeSlide.background);
  const imageBackgroundLayerStyle =
    imageBackground && imageBackgroundSrc && backgroundImageSize
      ? backgroundImageLayerStyle(
          artboardSize,
          backgroundImageSize,
          imageBackgroundSrc,
          {
            fit: imageBackground.fit,
            scale: imageBackground.scale,
            offsetX: imageBackground.offsetX,
            offsetY: imageBackground.offsetY,
          },
          { adjustments: imageBackground.adjustments },
        )
      : imageBackground && imageBackgroundSrc
        ? {
            position: 'absolute' as const,
            inset: 0,
            backgroundImage: `url("${imageBackgroundSrc}")`,
            backgroundPosition: 'center',
            backgroundRepeat: 'no-repeat' as const,
            backgroundSize: imageBackground.fit ?? 'cover',
            filter: imageAdjustmentsFilter(resolveImageAdjustments(imageBackground)),
          }
        : undefined;
  const imageBackgroundTint = imageBackground
    ? imageTemperatureTint(resolveImageAdjustments(imageBackground))
    : null;
  const imageBackgroundVignetteCss = imageBackground
    ? imageVignetteCss(resolveImageVignette(imageBackground))
    : undefined;
  const imageBackgroundOpacity = imageBackground
    ? resolveImageOpacity(imageBackground)
    : 1;
  const hasSlideBackground = Boolean(slideBackgroundStyle) || Boolean(imageBackground);
  const activeSlideIndex = Math.max(
    0,
    document.slides.findIndex((slide) => slide.id === activeSlide.id),
  );
  const slideThumbnails = useSlideThumbnails(document, artboardSize, isPagesExpanded);
  const selectedElement = useMemo(
    () => {
      const primaryId = getPrimarySelectedElementId(document);
      return primaryId
        ? activeElements.find((element) => element.id === primaryId) ?? null
        : null;
    },
    [activeElements, document.selectedElementIds],
  );
  const showAiAssistant = shouldShowAiAssistantForElement(selectedElement);
  const primarySelectedElementId = getPrimarySelectedElementId(document);
  const croppingElement = useMemo(
    () =>
      croppingElementId
        ? activeElements.find(
            (element): element is ImageElement =>
              element.id === croppingElementId && element.type === 'image',
          ) ?? null
        : null,
    [activeElements, croppingElementId],
  );

  // Leaving the image (or the slide) always exits crop mode.
  useEffect(() => {
    if (croppingElementId && croppingElementId !== primarySelectedElementId) {
      setCroppingElementId(null);
    }
  }, [croppingElementId, primarySelectedElementId]);

  useEffect(() => {
    if (croppingElementId && !croppingElement) {
      setCroppingElementId(null);
    }
  }, [croppingElement, croppingElementId]);

  useEffect(() => {
    if (inspectorPanelBodyRef.current) {
      inspectorPanelBodyRef.current.scrollTop = 0;
    }
  }, [primarySelectedElementId]);

  useEffect(() => {
    if (!showAiAssistant && rightPanelTab === 'assistant') {
      setRightPanelTab('properties');
    }
  }, [rightPanelTab, showAiAssistant]);

  useEffect(() => {
    if (!isEditingCanvasName) {
      return;
    }

    canvasNameInputRef.current?.focus();
    canvasNameInputRef.current?.select();
  }, [isEditingCanvasName]);

  useEffect(() => {
    if (!isDownloadDialogOpen) {
      return;
    }

    const handlePointerDown = (event: MouseEvent) => {
      if (
        downloadMenuRef.current &&
        !downloadMenuRef.current.contains(event.target as Node)
      ) {
        setIsDownloadDialogOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsDownloadDialogOpen(false);
      }
    };

    globalThis.document.addEventListener('mousedown', handlePointerDown);
    globalThis.document.addEventListener('keydown', handleKeyDown);

    return () => {
      globalThis.document.removeEventListener('mousedown', handlePointerDown);
      globalThis.document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isDownloadDialogOpen]);

  useEffect(() => {
    if (!isShareDialogOpen) {
      return;
    }

    const handlePointerDown = (event: MouseEvent) => {
      if (shareMenuRef.current && !shareMenuRef.current.contains(event.target as Node)) {
        setIsShareDialogOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsShareDialogOpen(false);
      }
    };

    globalThis.document.addEventListener('mousedown', handlePointerDown);
    globalThis.document.addEventListener('keydown', handleKeyDown);

    return () => {
      globalThis.document.removeEventListener('mousedown', handlePointerDown);
      globalThis.document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isShareDialogOpen]);

  useOutsideClick(pagesClusterRef, isPagesExpanded, () => setIsPagesExpanded(false));

  useEffect(() => {
    if (!pageContextMenu) {
      return;
    }

    const handlePointerDown = () => setPageContextMenu(null);
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setPageContextMenu(null);
      }
    };

    globalThis.document.addEventListener('mousedown', handlePointerDown);
    globalThis.document.addEventListener('keydown', handleKeyDown);

    return () => {
      globalThis.document.removeEventListener('mousedown', handlePointerDown);
      globalThis.document.removeEventListener('keydown', handleKeyDown);
    };
  }, [pageContextMenu]);

  useEffect(() => {
    if (!isPagesExpanded) {
      setPageContextMenu(null);
    }
  }, [isPagesExpanded]);

  useEffect(() => {
    if (!elementContextMenu) {
      return;
    }

    const handlePointerDown = () => setElementContextMenu(null);
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setElementContextMenu(null);
      }
    };

    globalThis.document.addEventListener('mousedown', handlePointerDown);
    globalThis.document.addEventListener('keydown', handleKeyDown);

    return () => {
      globalThis.document.removeEventListener('mousedown', handlePointerDown);
      globalThis.document.removeEventListener('keydown', handleKeyDown);
    };
  }, [elementContextMenu]);

  const scheduleAutosave = () => {
    window.clearTimeout(autosaveTimerRef.current);
    autosaveTimerRef.current = window.setTimeout(() => {
      void flushSave();
    }, CANVAS_AUTOSAVE_DELAY_MS);
  };

  const markDirty = () => {
    dirtyRevisionRef.current += 1;
    setSaveStatus((current) => (current === 'saving' ? current : 'unsaved'));
    scheduleAutosave();
  };

  // Previews are rendered + uploaded only when leaving or saving by hand, not on
  // every autosave. scheduleProjectPreviewUpload skips work when the first slide
  // is unchanged, so calling it on an already-clean document is cheap.
  const flushSave = async (options?: { updatePreview?: boolean }) => {
    window.clearTimeout(autosaveTimerRef.current);

    const uploadPreviewIfRequested = () => {
      if (options?.updatePreview && isSupabaseConfigured) {
        scheduleProjectPreviewUpload(userId, project.id, documentRef.current);
      }
    };

    // Leave/back must wait out an in-flight autosave, then persist any newer dirty revision.
    while (saveInFlightRef.current) {
      await new Promise<void>((resolve) => {
        saveWaitersRef.current.push(resolve);
      });
    }

    if (dirtyRevisionRef.current === savedRevisionRef.current) {
      setSaveStatus('saved');
      uploadPreviewIfRequested();
      return;
    }

    saveInFlightRef.current = true;
    setSaveStatus('saving');

    try {
      while (dirtyRevisionRef.current !== savedRevisionRef.current) {
        const revision = dirtyRevisionRef.current;
        const documentSnapshot = documentRef.current;
        const nameSnapshot = canvasNameRef.current;

        saveCanvasDocument(project.id, documentSnapshot);

        if (isSupabaseConfigured) {
          const updated = await persistProject(userId, {
            accent: project.accent,
            brandSelection,
            document: documentSnapshot,
            id: project.id,
            name: nameSnapshot,
            source: project.source,
            status:
              project.status === 'generating' || project.status === 'failed'
                ? 'draft'
                : project.status,
            thumbnail: project.thumbnail,
            type: project.type,
          });
          onProjectUpdated?.(updated);
        }

        savedRevisionRef.current = revision;
      }

      setSaveStatus('saved');
      uploadPreviewIfRequested();
    } catch (error) {
      console.error('[CanvasPage] Failed to save canvas', {
        error,
        projectId: project.id,
      });
      setSaveStatus('error');
    } finally {
      saveInFlightRef.current = false;
      const waiters = saveWaitersRef.current.splice(0);
      for (const resolve of waiters) {
        resolve();
      }
      if (dirtyRevisionRef.current !== savedRevisionRef.current) {
        scheduleAutosave();
      }
    }
  };

  const flushSaveRef = useRef(flushSave);
  flushSaveRef.current = flushSave;

  useEffect(() => {
    if (!leaveFlushRef) {
      return;
    }
    leaveFlushRef.current = () => flushSaveRef.current({ updatePreview: true });
    return () => {
      leaveFlushRef.current = null;
    };
  }, [leaveFlushRef]);

  useEffect(() => {
    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      if (dirtyRevisionRef.current === savedRevisionRef.current) {
        return;
      }
      event.preventDefault();
      event.returnValue = '';
    };

    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => {
      window.removeEventListener('beforeunload', handleBeforeUnload);
      window.clearTimeout(autosaveTimerRef.current);
    };
  }, []);

  const handleBack = () => {
    void (async () => {
      await flushSaveRef.current({ updatePreview: true });
      onBack();
    })();
  };

  const commitDocument = (
    updater: (currentDocument: CanvasDocument) => CanvasDocument,
  ) => {
    const current = documentRef.current;
    const next = updater(current);
    if (next === current) {
      return;
    }

    const nextHistory = {
      past: [...historyRef.current.past, current].slice(-30),
      future: [],
    };
    historyRef.current = nextHistory;
    documentRef.current = next;
    setHistory(nextHistory);
    setDocument(next);
    markDirty();
  };

  const handleTogglePreviewTemplateLike = (template: PlazaTemplateCard) => {
    if (templateLikeBusyId === template.id) {
      return;
    }
    const previous = {
      likeCount: template.likeCount,
      likedByMe: template.likedByMe,
    };
    const likedByMe = !template.likedByMe;
    const likeCount = Math.max(0, template.likeCount + (likedByMe ? 1 : -1));
    setPreviewTemplate((current) =>
      current?.id === template.id ? { ...current, likeCount, likedByMe } : current,
    );
    setTemplateLikeBusyId(template.id);
    void togglePlazaTemplateLike(template.id)
      .then((result) => {
        setPreviewTemplate((current) =>
          current?.id === template.id
            ? {
                ...current,
                likeCount: result.likeCount,
                likedByMe: result.likedByMe,
              }
            : current,
        );
      })
      .catch(() => {
        setPreviewTemplate((current) =>
          current?.id === template.id
            ? {
                ...current,
                likeCount: previous.likeCount,
                likedByMe: previous.likedByMe,
              }
            : current,
        );
      })
      .finally(() => {
        setTemplateLikeBusyId((current) => (current === template.id ? null : current));
      });
  };

  const handleApplyGalleryTemplate = (
    _template: PlazaTemplateCard,
    payload: PlazaTemplateDocumentPayload,
  ) => {
    setTemplateApplyBusy(true);
    try {
      const nextDocument = selectCanvasElements(
        normalizeCanvasDocument(payload.document),
        [],
      );
      commitDocument(() => nextDocument);
      const nextArtboard = resolveDocumentArtboard(nextDocument, defaultArtboardSize);
      setArtboardSize(nextArtboard);
      if (payload.assetUrlMap) {
        setAssetUrlMap((current) => ({ ...current, ...payload.assetUrlMap }));
      }
      onProjectUpdated?.({
        ...project,
        type: payload.type,
        pageCount: Math.max(1, nextDocument.slides.length),
        thumbnail: payload.thumbnail,
        accent: payload.accent || project.accent,
      });
      setPreviewTemplate(null);
      setActiveTool(null);
    } finally {
      setTemplateApplyBusy(false);
    }
  };

  const applyDocumentLive = (
    updater: (currentDocument: CanvasDocument) => CanvasDocument,
  ) => {
    const current = documentRef.current;
    const next = updater(current);
    if (next === current) {
      return;
    }

    documentRef.current = next;
    setDocument(next);
  };

  const captureDragHistorySnapshot = () => {
    if (dragHistorySnapshotRef.current === null) {
      dragHistorySnapshotRef.current = documentRef.current;
    }
  };

  const commitDragHistory = () => {
    const snapshot = dragHistorySnapshotRef.current;
    if (snapshot === null) {
      return;
    }

    dragHistorySnapshotRef.current = null;
    const current = documentRef.current;
    if (snapshot === current) {
      return;
    }

    const nextHistory = {
      past: [...historyRef.current.past, snapshot].slice(-30),
      future: [],
    };
    historyRef.current = nextHistory;
    setHistory(nextHistory);
    markDirty();
  };

  const undoDocument = () => {
    const currentHistory = historyRef.current;
    if (currentHistory.past.length === 0) {
      return;
    }

    const previous = currentHistory.past[currentHistory.past.length - 1];
    const current = documentRef.current;
    const nextHistory = {
      past: currentHistory.past.slice(0, -1),
      future: [current, ...currentHistory.future],
    };
    historyRef.current = nextHistory;
    documentRef.current = previous;
    setHistory(nextHistory);
    setDocument(previous);
    markDirty();
  };

  const redoDocument = () => {
    const currentHistory = historyRef.current;
    if (currentHistory.future.length === 0) {
      return;
    }

    const [next, ...rest] = currentHistory.future;
    const current = documentRef.current;
    const nextHistory = {
      past: [...currentHistory.past, current],
      future: rest,
    };
    historyRef.current = nextHistory;
    documentRef.current = next;
    setHistory(nextHistory);
    setDocument(next);
    markDirty();
  };

  const handleExport = async (request: ExportRequest) => {
    setIsExporting(true);
    try {
      await exportCanvas(
        {
          artboardSize,
          document,
          filename: canvasName,
        },
        request,
      );
      setIsDownloadDialogOpen(false);
    } finally {
      setIsExporting(false);
    }
  };

  const getInsertOffset = () => activeElements.length * 18;

  const getViewportInsertPosition = (size: { width: number; height: number }) => {
    const offset = getInsertOffset();
    const stage = stageRef.current;
    const artboard = artboardRef.current;
    const center =
      stage && artboard
        ? viewportCenterToCanvas(
            stage.getBoundingClientRect(),
            artboard.getBoundingClientRect(),
            zoomScale,
          )
        : artboardCenter(artboardSize);
    return insertFrameAtCenter(size, center, offset, artboardSize);
  };

  const addNewBrandedElement = (
    canvasDocument: CanvasDocument,
    element: CanvasElement,
  ): CanvasDocument => {
    const styled = applyBrandToNewElement(element, activeBrand);
    let next = addCanvasElement(canvasDocument, styled);
    if (activeBrand?.defaultFont) {
      next = upsertCanvasFontAsset(next, activeBrand.defaultFont);
    }
    return next;
  };

  const handleBrandChange = (selection: BrandSelection | null) => {
    setBrandSelection(selection);
    void updateProjectBrand(project.id, selection)
      .then((updated) => onProjectUpdated?.(updated))
      .catch((error: unknown) => {
        console.error('[CanvasPage] Failed to bind brand to project', {
          error,
          projectId: project.id,
          selection,
        });
      });
  };

  const handleApplyBrand = () => {
    if (!activeBrand) {
      return;
    }
    commitDocument((current) => applyBrandToDocument(current, activeBrand));
  };

  const insertChartFromPreset = (preset: ChartPreset) => {
    const id = `chart-${Date.now()}-${activeElements.length + 1}`;
    // Half donut only needs ~semicircle + legend; a full-circle frame leaves empty bands.
    // Hierarchy trees pack leaves into the series box — size the perpendicular span from leaf count.
    const size =
      preset.chartType === 'halfDonut'
        ? { width: 420, height: 200 }
        : preset.chartType === 'sankey'
          ? { width: 560, height: 300 }
          : preset.chartType === 'verticalSankey'
            ? { width: 420, height: 360 }
            : isHierarchyTreeChart(preset.chartType)
              ? estimateHierarchyTreeFrameSize(
                  preset.chartType,
                  countTreeDataLeaves(preset.data),
                )
              : { width: 420, height: 280 };
    const position = getViewportInsertPosition(size);
    const nextElement = {
      ...createDefaultChartElement(id, { ...position, ...size }),
      chartType: preset.chartType,
      title: preset.title,
      seriesLabel: preset.seriesLabel,
      name: preset.label,
      data: structuredClone(preset.data),
      chartSettings: {
        ...getDefaultChartSettings(preset.chartType),
        showTitle: false,
      },
    };
    commitDocument((current) => addNewBrandedElement(current, nextElement));
  };

  const insertTextFromPreset = (preset: TextPreset) => {
    const id = `text-${Date.now()}-${activeElements.length + 1}`;
    const size = { width: 480, height: 110 };
    const position = getViewportInsertPosition(size);
    const nextElement = {
      ...createDefaultTextElement(id, { ...position, ...size }),
      content: preset.content,
      fontSize: preset.fontSize,
      fontWeight: preset.fontWeight,
      color: preset.color,
      name: preset.label,
    };
    commitDocument((current) => addNewBrandedElement(current, nextElement));
  };

  const insertTextCombo = (template: TextComboTemplate) => {
    void Promise.all(
      [...new Set(template.layers.map((layer) => layer.fontFamily))].map((family) =>
        loadGoogleFont(family),
      ),
    );
    const size = { width: template.width, height: template.height };
    const position = getViewportInsertPosition(size);
    const stamp = Date.now();
    const nextElements = template.layers.map((layer, index) => ({
      ...createDefaultTextElement(`text-${stamp}-${activeElements.length + index + 1}`, {
        x: position.x + layer.x,
        y: position.y + layer.y,
        width: layer.width,
        height: layer.height,
      }),
      content: layer.content,
      fontSize: layer.fontSize,
      fontWeight: layer.fontWeight,
      color: layer.color,
      fontFamily: textComboFontValue(layer),
      align: layer.align ?? 'left',
      name: `${template.label} ${index + 1}`,
      ...(layer.curveAmount ? { curveAmount: layer.curveAmount } : {}),
    }));
    // Text combo templates carry designed fonts/colors; do not replace with brand defaults.
    commitDocument((current) => addCanvasElements(current, nextElements));
  };

  const insertShapeFromPreset = (preset: ShapePreset) => {
    const id = `shape-${Date.now()}-${activeElements.length + 1}`;
    const isLineLike = isLineLikeShape(preset.shapeKind);
    const isOpenCurve = preset.shapeKind === 'arc' || preset.shapeKind === 'curve';
    const isQuarterCircle = preset.shapeKind === 'quarterCircle';
    const size = {
      width: isLineLike ? 240 : 180,
      height: isOpenCurve ? 100 : isLineLike ? 32 : isQuarterCircle ? 180 : 140,
    };
    const position = getViewportInsertPosition(size);
    const nextElement = {
      ...createDefaultShapeElement(id, preset.shapeKind, { ...position, ...size }),
      name: preset.label,
      fill: preset.fill,
      stroke: preset.stroke,
      strokeWidth: preset.strokeWidth,
      radius: preset.radius,
    };
    commitDocument((current) => addNewBrandedElement(current, nextElement));
  };

  const insertImageFromPayload = async (payload: {
    alt: string;
    src: string;
    width?: number;
    height?: number;
    fit?: 'contain' | 'cover';
    color?: string;
    opacity?: number;
    probeSrc?: string;
  }): Promise<string> => {
    const id = `image-${Date.now()}-${activeElements.length + 1}`;
    const { width, height } = await resolveImageInsertSizeAsync(payload);

    const position = getViewportInsertPosition({ width, height });
    const nextElement = {
      ...createDefaultImageElement(id, { ...position, width, height }),
      alt: payload.alt,
      src: payload.src,
      name: payload.alt,
      fit: payload.fit ?? 'cover',
      ...(payload.color !== undefined ? { color: payload.color } : {}),
      ...(payload.opacity !== undefined ? { opacity: payload.opacity } : {}),
    };
    commitDocument((current) => addCanvasElement(current, nextElement));
    return id;
  };

  const handleUploadImage = async (file: File) => {
    const record = await uploadUserImage(file);
    await insertImageFromPayload({ alt: file.name, src: record.src });
  };

  /**
   * Paste an image from another app: show it right away from a local object URL,
   * then swap in the uploaded asset ref, so the document never carries image bytes.
   */
  const insertPastedImage = async (file: File) => {
    const validationError = validateUserAssetFile(file);
    if (validationError) {
      console.warn(`[CanvasPage] Ignored a pasted image: ${validationError}`);
      return;
    }

    const previewUrl = URL.createObjectURL(file);
    const elementId = await insertImageFromPayload({
      alt: file.name || 'Pasted image',
      src: previewUrl,
    });

    try {
      const record = await uploadUserImage(file);
      // Merge the public URL before swapping so the frame does not blink.
      const ref = { bucket: record.bucket, storagePath: record.storagePath };
      const map = createPublicUserAssetUrlMap([ref]);
      setAssetUrlMap((current) => ({ ...current, ...map }));

      // The element is gone when the paste was undone while the upload ran.
      const before = documentRef.current;
      applyDocumentLive((current) =>
        setCanvasImageElementSrc(current, elementId, record.src),
      );
      if (documentRef.current !== before) {
        markDirty();
      }
    } catch (error) {
      console.error('[CanvasPage] Failed to upload a pasted image', error);
      // The preview URL dies with this session, so do not keep the element around.
      commitDocument((current) => removeCanvasElementAnywhere(current, elementId));
    } finally {
      URL.revokeObjectURL(previewUrl);
    }
  };

  // The paste listener is registered once, but inserting needs the current zoom
  // and artboard to place the frame, so it goes through the latest closure.
  const insertPastedImageRef = useRef(insertPastedImage);
  insertPastedImageRef.current = insertPastedImage;

  const toggleTool = (tool: ToolId) => {
    setActiveTool((current) => (current === tool ? null : tool));
  };

  const handleAiImageAction = (request: {
    image: { label?: string; url: string };
    tab: 'generate' | 'edit';
  }) => {
    setActiveTool('aiImage');
    setAiImageRequest({ image: request.image, tab: request.tab, nonce: Date.now() });
  };

  const selectElement = (elementId: string, options?: { additive?: boolean }) => {
    setIsArtboardSelected(false);
    setEditingElementId((current) => (current === elementId ? current : null));
    setDocument((current) =>
      options?.additive
        ? toggleCanvasElementSelection(current, elementId)
        : selectCanvasElements(current, [elementId]),
    );
  };

  const isAdditiveSelectEvent = (
    event: Pick<React.MouseEvent | React.PointerEvent, 'shiftKey' | 'metaKey' | 'ctrlKey'>,
  ) => event.shiftKey || event.metaKey || event.ctrlKey;

  const selectArtboard = () => {
    setIsArtboardSelected(true);
    setEditingElementId(null);
    setRightPanelTab('properties');
    setDocument((current) => selectCanvasElements(current, []));
  };

  const patchArtboardSize = (patch: Partial<typeof artboardSize>) => {
    const next = { ...artboardSizeRef.current, ...patch };
    setArtboardSize(next);
    commitDocument((current) => updateDocumentArtboard(current, next));
  };

  const patchDisplaySettings = (patch: Partial<CanvasDisplaySettings>) => {
    commitDocument((current) =>
      updateDocumentDisplaySettings(current, {
        ...resolveDocumentDisplaySettings(current),
        ...patch,
      }),
    );
  };

  const fitArtboardToViewport = useCallback(
    (size: typeof artboardSize, options?: { force?: boolean; onlyIfOverflow?: boolean }) => {
      const stage = stageRef.current;
      if (!stage) {
        return;
      }

      const nextZoom = computeFitZoom(size, stage, {
        currentZoom: zoomRef.current,
        onlyIfOverflow: options?.force ? false : options?.onlyIfOverflow,
      });

      if (options?.force || nextZoom !== zoomRef.current) {
        setZoom(nextZoom);
      }

      scheduleStageCenter(stage);
    },
    [],
  );

  const applyArtboardPreset = (payload: {
    artboard: typeof artboardSize;
    displaySettings: CanvasDisplaySettings;
  }) => {
    setArtboardSize(payload.artboard);
    commitDocument((current) =>
      updateDocumentArtboard(
        updateDocumentDisplaySettings(current, payload.displaySettings),
        payload.artboard,
      ),
    );
    const runFit = () => fitArtboardToViewport(payload.artboard, { force: true });
    runFit();
    requestAnimationFrame(runFit);
  };

  const hasInitialFitRef = useRef(false);

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage || hasInitialFitRef.current) {
      return;
    }

    const tryInitialFit = () => {
      if (!stageRef.current || hasInitialFitRef.current) {
        return;
      }
      if (stageRef.current.clientWidth <= 0 || stageRef.current.clientHeight <= 0) {
        return;
      }

      hasInitialFitRef.current = true;
      // Always fit on first paint so the artboard fills the viewport content area.
      fitArtboardToViewport(artboardSizeRef.current, { force: true });
    };

    tryInitialFit();
    if (hasInitialFitRef.current) {
      return;
    }

    const observer = new ResizeObserver(() => {
      tryInitialFit();
      if (hasInitialFitRef.current) {
        observer.disconnect();
      }
    });
    observer.observe(stage);
    return () => observer.disconnect();
  }, [fitArtboardToViewport]);

  const patchSlideBackground = (background?: typeof activeSlide.background) => {
    commitDocument((current) => updateActiveSlideBackground(current, background));
  };

  const patchElement = (elementId: string, patch: CanvasElementPatch) => {
    commitDocument((current) =>
      embedUsedUploadedBrandFonts(
        updateCanvasElement(current, elementId, patch),
        activeBrand?.fonts ?? [],
      ),
    );
  };

  const patchElementLive = (elementId: string, patch: CanvasElementPatch) => {
    captureDragHistorySnapshot();
    applyDocumentLive((current) =>
      updateCanvasElement(current, elementId, { ...patch, layoutDetached: true }),
    );
  };

  const patchSelectedElement = (patch: CanvasElementPatch) => {
    if (!selectedElement) {
      return;
    }

    patchElement(selectedElement.id, patch);
  };

  const deleteSelectedElements = () => {
    const selectedIds = documentRef.current.selectedElementIds;
    if (selectedIds.length === 0) {
      return;
    }

    setEditingElementId((current) =>
      current && selectedIds.includes(current) ? null : current,
    );
    commitDocument((current) => removeCanvasElements(current, selectedIds));
  };

  const isEditableKeyboardTarget = (target: EventTarget | null) =>
    target instanceof HTMLInputElement ||
    target instanceof HTMLTextAreaElement ||
    (target instanceof HTMLElement && target.isContentEditable);

  /** False while a text field, the crop overlay or a modal owns the clipboard. */
  const ownsClipboardEvent = (target: EventTarget | null) =>
    !isEditableKeyboardTarget(target) &&
    !croppingElementIdRef.current &&
    !globalThis.document.querySelector('[role="dialog"][aria-modal="true"]');

  /**
   * Snapshot the elements into the in-page fallback buffer and return the
   * clipboard payload the caller should hand to the system clipboard.
   */
  const copyElements = (elementIds: string[]): string | null => {
    const idSet = new Set(elementIds);
    const elements = getActiveCanvasElements(documentRef.current).filter((element) =>
      idSet.has(element.id),
    );
    if (elements.length === 0) {
      return null;
    }

    const snapshot = elements.map((element) => structuredClone(element));
    clipboardRef.current = snapshot;
    pasteOffsetRef.current = 20;
    pastedSignatureRef.current = null;
    return serializeCanvasElements(snapshot);
  };

  const pasteElements = (elements: CanvasElement[]) => {
    if (elements.length === 0) {
      return;
    }

    // Repeated pastes of the same payload cascade; a new payload starts over.
    const signature = serializeCanvasElements(elements);
    if (pastedSignatureRef.current !== signature) {
      pastedSignatureRef.current = signature;
      pasteOffsetRef.current = 20;
    }

    const offset = pasteOffsetRef.current;
    const stamp = Date.now();
    const newElements = elements.map((element, index) => ({
      ...structuredClone(element),
      id: `el-${stamp}-${index}`,
      x: element.x + offset,
      y: element.y + offset,
      layoutDetached: true,
    })) as CanvasElement[];
    pasteOffsetRef.current = offset + 20;
    setIsArtboardSelected(false);
    commitDocument((current) => addCanvasElements(current, newElements));
  };

  const openElementContextMenu = (
    event: React.MouseEvent<HTMLElement>,
    elementId: string,
  ) => {
    event.preventDefault();
    event.stopPropagation();
    selectElement(elementId);
    setElementContextSubmenu(null);
    setElementContextMenu({ elementId, x: event.clientX, y: event.clientY });
  };

  const closeElementContextMenu = () => {
    setElementContextMenu(null);
    setElementContextSubmenu(null);
  };

  const copyElementFromMenu = (elementId: string) => {
    const selectedIds = documentRef.current.selectedElementIds;
    const ids = selectedIds.includes(elementId) ? selectedIds : [elementId];
    const payload = copyElements(ids);
    closeElementContextMenu();
    if (payload) {
      void writeCanvasClipboardText(payload);
    }
  };

  const pasteFromMenu = () => {
    closeElementContextMenu();
    void readCanvasClipboardText().then((text) => {
      // A null read means we have no clipboard access, not an empty clipboard,
      // so fall back to whatever was copied inside this page.
      const elements = text === null ? clipboardRef.current : parseCanvasClipboardElements(text);
      if (elements) {
        pasteElements(elements);
      }
    });
  };

  const moveElementLayer = (elementId: string, direction: LayerDirection) => {
    commitDocument((current) => moveCanvasElementLayer(current, elementId, direction));
    closeElementContextMenu();
  };

  const moveElementToEdge = (elementId: string, edge: 'front' | 'back') => {
    commitDocument((current) =>
      setCanvasElementLayerIndex(
        current,
        elementId,
        edge === 'front' ? getActiveCanvasElements(current).length : 1,
      ),
    );
    closeElementContextMenu();
  };

  const alignElementToPage = (elementId: string, alignment: PageAlignment) => {
    commitDocument((current) => {
      const element = getActiveCanvasElements(current).find((item) => item.id === elementId);
      if (!element) {
        return current;
      }

      return updateCanvasElement(current, elementId, {
        ...getPageAlignmentPatch(element, artboardSizeRef.current, alignment),
        layoutDetached: true,
      });
    });
    closeElementContextMenu();
  };

  const deleteElement = (elementId: string) => {
    commitDocument((current) => removeCanvasElements(current, [elementId]));
    closeElementContextMenu();
  };

  const setImageAsBackground = (elementId: string) => {
    commitDocument((current) => {
      const element = getActiveCanvasElements(current).find((item) => item.id === elementId);
      if (!element || element.type !== 'image') {
        return current;
      }

      const existingFill = getActiveCanvasSlide(current).background?.fill;
      return removeCanvasElements(
        updateActiveSlideBackground(
          current,
          compactSlideBackground({
            fill: existingFill,
            image: createBackgroundImageLayer({
              src: element.src,
              adjustments: element.adjustments,
              vignette: element.vignette,
            }),
          }),
        ),
        [elementId],
      );
    });
    setEditingElementId((current) => (current === elementId ? null : current));
    closeElementContextMenu();
  };

  const downloadElementAsImage = (elementId: string) => {
    const element = getActiveCanvasElements(documentRef.current).find(
      (item) => item.id === elementId,
    );
    closeElementContextMenu();
    if (!element || (element.type !== 'chart' && element.type !== 'image')) {
      return;
    }

    void exportCanvasElementAsImage(element).catch((error) => {
      console.error('[CanvasPage] Failed to download element as image', error);
    });
  };

  // Copy / paste ride the native clipboard events so the payload lands on the
  // system clipboard: it then survives a reload and can be pasted in another tab.
  useEffect(() => {
    const handleCopy = (event: ClipboardEvent) => {
      if (!event.clipboardData || !ownsClipboardEvent(event.target)) {
        return;
      }

      const selectedIds = documentRef.current.selectedElementIds;
      if (selectedIds.length === 0) {
        return;
      }

      const payload = copyElements(selectedIds);
      if (!payload) {
        return;
      }

      event.preventDefault();
      event.clipboardData.setData('text/plain', payload);
    };

    const handlePaste = (event: ClipboardEvent) => {
      if (!ownsClipboardEvent(event.target)) {
        return;
      }

      const elements = parseCanvasClipboardElements(
        event.clipboardData?.getData('text/plain'),
      );
      if (elements) {
        event.preventDefault();
        pasteElements(elements);
        return;
      }

      // An image copied in another app (screenshot, browser image copy).
      const image = findClipboardImage(event.clipboardData);
      if (!image) {
        // Anything else stays with the browser.
        return;
      }

      event.preventDefault();
      void insertPastedImageRef.current(image);
    };

    globalThis.document.addEventListener('copy', handleCopy);
    globalThis.document.addEventListener('paste', handlePaste);
    return () => {
      globalThis.document.removeEventListener('copy', handleCopy);
      globalThis.document.removeEventListener('paste', handlePaste);
    };
  }, []);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (isCanvasSaveHotkey(event)) {
        event.preventDefault();
        void flushSaveRef.current({ updatePreview: true });
        return;
      }

      if (isEditableKeyboardTarget(event.target)) {
        return;
      }

      // The crop overlay owns Enter / Escape and blocks destructive shortcuts.
      if (croppingElementIdRef.current) {
        return;
      }

      // Edit Data / other modal dialogs own clipboard and delete shortcuts.
      if (globalThis.document.querySelector('[role="dialog"][aria-modal="true"]')) {
        return;
      }

      const isMod = event.metaKey || event.ctrlKey;

      if (isMod && event.key === 'z' && !event.shiftKey) {
        event.preventDefault();
        undoDocument();
        return;
      }

      if (isMod && (event.key === 'y' || (event.key === 'z' && event.shiftKey))) {
        event.preventDefault();
        redoDocument();
        return;
      }

      if (isMod && event.key === 'a') {
        event.preventDefault();
        setIsArtboardSelected(false);
        setDocument((current) => selectAllActiveCanvasElements(current));
        return;
      }

      // Mod+C / Mod+V intentionally fall through to the native copy / paste events.

      if (
        event.key === 'ArrowUp' ||
        event.key === 'ArrowDown' ||
        event.key === 'ArrowLeft' ||
        event.key === 'ArrowRight'
      ) {
        const selectedIds = documentRef.current.selectedElementIds;
        if (selectedIds.length === 0) {
          return;
        }

        event.preventDefault();
        const step = event.shiftKey ? 10 : 1;
        const delta =
          event.key === 'ArrowUp'
            ? { x: 0, y: -step }
            : event.key === 'ArrowDown'
              ? { x: 0, y: step }
              : event.key === 'ArrowLeft'
                ? { x: -step, y: 0 }
                : { x: step, y: 0 };

        commitDocument((current) => moveCanvasElements(current, selectedIds, delta));
        return;
      }

      if (event.key !== 'Delete' && event.key !== 'Backspace') {
        return;
      }

      if (documentRef.current.selectedElementIds.length === 0) {
        return;
      }

      event.preventDefault();
      deleteSelectedElements();
    };

    globalThis.document.addEventListener('keydown', handleKeyDown);
    return () => globalThis.document.removeEventListener('keydown', handleKeyDown);
  }, []);

  const startElementDrag = (
    event: React.PointerEvent<HTMLElement>,
    element: CanvasElement,
    mode: DragState['mode'],
    handle?: ResizeHandle,
  ) => {
    event.stopPropagation();

    const selectedIds = documentRef.current.selectedElementIds;
    const additive = isAdditiveSelectEvent(event);
    const keepMultiSelect =
      !additive &&
      mode === 'move' &&
      selectedIds.includes(element.id) &&
      selectedIds.length > 1;

    let idsToMove: string[];

    if (additive && mode === 'move') {
      const nextIds = selectedIds.includes(element.id)
        ? selectedIds.filter((id) => id !== element.id)
        : [...selectedIds, element.id];

      setIsArtboardSelected(false);
      setEditingElementId((current) => (current === element.id ? current : null));
      setDocument((current) => selectCanvasElements(current, nextIds));

      if (!nextIds.includes(element.id)) {
        return;
      }

      idsToMove = nextIds;
    } else if (!keepMultiSelect) {
      selectElement(element.id);
      idsToMove = [element.id];
    } else {
      setIsArtboardSelected(false);
      setEditingElementId((current) => (current === element.id ? current : null));
      idsToMove = selectedIds;
    }

    const frame = {
      x: element.x,
      y: element.y,
      width: element.width,
      height: element.height,
      rotation: element.rotation,
    };

    if (mode === 'rotate') {
      const artboardRect = artboardRef.current?.getBoundingClientRect();
      if (!artboardRect) {
        return;
      }

      const pointer = pointerToCanvas(event.clientX, event.clientY, artboardRect, zoomScale);
      const center = frameCenter(frame);
      const startPointerAngle = pointerAngleDeg(center.x, center.y, pointer.x, pointer.y);

      event.currentTarget.setPointerCapture(event.pointerId);
      ensurePointerDragEnd();
      setDragState({
        target: { kind: 'element', id: element.id },
        mode,
        startPointerAngle,
        startX: event.clientX,
        startY: event.clientY,
        frame,
      });
      return;
    }

    if (mode === 'resize' && handle) {
      event.currentTarget.setPointerCapture(event.pointerId);
      ensurePointerDragEnd();
      setDragState({
        target: { kind: 'element', id: element.id },
        mode,
        handle,
        startX: event.clientX,
        startY: event.clientY,
        frame,
        startFontSize: element.type === 'text' ? element.fontSize : undefined,
      });
      return;
    }

    const elementsById = new Map(
      getActiveCanvasElements(documentRef.current).map((item) => [item.id, item]),
    );
    const moveGroup = idsToMove.flatMap((id) => {
      const item = elementsById.get(id);
      return item ? [{ id, x: item.x, y: item.y }] : [];
    });

    ensurePointerDragEnd();
    pendingDragRef.current = {
      captureTarget: event.currentTarget,
      frame,
      mode: 'move',
      moveGroup,
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      target: { kind: 'element', id: element.id },
    };
  };

  const startArtboardDrag = (
    event: React.PointerEvent<HTMLElement>,
    mode: DragState['mode'],
    handle?: ResizeHandle,
  ) => {
    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    selectArtboard();
    ensurePointerDragEnd();
    setDragState({
      target: { kind: 'artboard' },
      mode,
      handle,
      startX: event.clientX,
      startY: event.clientY,
      frame: {
        x: 0,
        y: 0,
        width: artboardSize.width,
        height: artboardSize.height,
        rotation: 0,
      },
    });
  };

  const activatePendingDrag = () => {
    const pending = pendingDragRef.current;
    if (!pending) {
      return null;
    }

    pending.captureTarget.setPointerCapture(pending.pointerId);
    ensurePointerDragEnd();
    const nextDrag: DragState = {
      target: pending.target,
      mode: pending.mode,
      handle: pending.handle,
      moveGroup: pending.moveGroup,
      startX: pending.startX,
      startY: pending.startY,
      frame: pending.frame,
    };
    pendingDragRef.current = null;
    setDragState(nextDrag);
    return nextDrag;
  };

  // Widened to HTMLElement: the stage is a <section>, elements are <div>s.
  const updateDrag = (event: React.PointerEvent<HTMLElement>) => {
    // Pointerup can be missed when release happens outside the artboard; don't
    // keep resizing/moving after the button is no longer pressed.
    if (event.buttons === 0 && (dragStateRef.current || pendingDragRef.current)) {
      stopDrag();
      return;
    }

    let activeDrag = dragState;

    if (pendingDragRef.current) {
      const pending = pendingDragRef.current;
      const deltaX = event.clientX - pending.startX;
      const deltaY = event.clientY - pending.startY;
      if (Math.hypot(deltaX, deltaY) < DRAG_THRESHOLD) {
        return;
      }
      activeDrag = activatePendingDrag();
    }

    if (!activeDrag) {
      return;
    }

    const deltaX = (event.clientX - activeDrag.startX) / zoomScale;
    const deltaY = (event.clientY - activeDrag.startY) / zoomScale;

    if (activeDrag.target.kind === 'artboard') {
      if (activeDrag.mode === 'move') {
        return;
      }

      if (!activeDrag.handle) {
        return;
      }

      const nextFrame = applyResize(
        activeDrag.frame,
        activeDrag.handle,
        deltaX,
        deltaY,
        320,
        320,
      );
      setArtboardSize({ width: nextFrame.width, height: nextFrame.height });
      return;
    }

    if (activeDrag.target.kind !== 'element') {
      return;
    }

    const elementId = activeDrag.target.id;

    if (activeDrag.mode === 'rotate') {
      const artboardRect = artboardRef.current?.getBoundingClientRect();
      if (!artboardRect || activeDrag.startPointerAngle === undefined) {
        return;
      }

      const pointer = pointerToCanvas(event.clientX, event.clientY, artboardRect, zoomScale);
      const center = frameCenter(activeDrag.frame);
      const currentPointerAngle = pointerAngleDeg(center.x, center.y, pointer.x, pointer.y);
      const rotation = applyRotation(
        activeDrag.frame.rotation,
        activeDrag.startPointerAngle,
        currentPointerAngle,
        event.shiftKey ? 15 : undefined,
      );
      patchElementLive(elementId, { rotation });
      return;
    }

    if (activeDrag.mode === 'move') {
      const moveGroup =
        activeDrag.moveGroup && activeDrag.moveGroup.length > 0
          ? activeDrag.moveGroup
          : [{ id: elementId, x: activeDrag.frame.x, y: activeDrag.frame.y }];
      const movingIds = new Set(moveGroup.map((item) => item.id));
      const slideElements = getActiveCanvasElements(documentRef.current);
      const sizeById = new Map(
        slideElements.map((item) => [item.id, { width: item.width, height: item.height }]),
      );
      const proposedFrames = moveGroup.map((origin) => {
        const size = sizeById.get(origin.id);
        return {
          x: origin.x + deltaX,
          y: origin.y + deltaY,
          width: size?.width ?? activeDrag.frame.width,
          height: size?.height ?? activeDrag.frame.height,
        };
      });
      const movingBounds = boundsOfFrames(proposedFrames);
      const others = slideElements
        .filter((item) => !movingIds.has(item.id))
        .map((item) => ({
          x: item.x,
          y: item.y,
          width: item.width,
          height: item.height,
        }));
      const snapped = snapMoveFrame(movingBounds, others, artboardSizeRef.current);
      const snappedDeltaX = snapped.x - movingBounds.x + deltaX;
      const snappedDeltaY = snapped.y - movingBounds.y + deltaY;
      setAlignmentGuides(snapped.guides);

      const origins = new Map(moveGroup.map((item) => [item.id, item]));
      captureDragHistorySnapshot();
      applyDocumentLive((current) => {
        const activeSlideId = current.activeSlideId;
        return {
          ...current,
          slides: current.slides.map((slide) => {
            if (slide.id !== activeSlideId) {
              return slide;
            }
            return {
              ...slide,
              elements: slide.elements.map((item) => {
                const origin = origins.get(item.id);
                if (!origin) {
                  return item;
                }
                return {
                  ...item,
                  x: Math.round(origin.x + snappedDeltaX),
                  y: Math.round(origin.y + snappedDeltaY),
                  layoutDetached: true,
                };
              }),
            };
          }),
        };
      });
      return;
    }

    if (!activeDrag.handle) {
      return;
    }

    const minWidth = 40;
    const minHeight = 40;
    const nextFrame = applyResize(
      activeDrag.frame,
      activeDrag.handle,
      deltaX,
      deltaY,
      minWidth,
      minHeight,
    );
    const targetElement = activeElements.find((item) => item.id === elementId);
    if (
      targetElement?.type === 'text' &&
      activeDrag.startFontSize !== undefined &&
      activeDrag.handle
    ) {
      const fontSize = scaleTextFontSizeForResize(
        activeDrag.startFontSize,
        activeDrag.frame,
        nextFrame,
        activeDrag.handle,
      );
      patchElementLive(elementId, {
        ...nextFrame,
        fontSize,
      });
      return;
    }
    patchElementLive(elementId, nextFrame);
  };

  const stopDrag = () => {
    detachPointerDragEndRef.current?.();
    detachPointerDragEndRef.current = null;

    const activeDrag = dragStateRef.current;
    if (!activeDrag && !pendingDragRef.current) {
      setAlignmentGuides([]);
      return;
    }

    if (activeDrag?.target.kind === 'artboard') {
      commitDocument((current) => updateDocumentArtboard(current, artboardSizeRef.current));
    }
    commitDragHistory();
    pendingDragRef.current = null;
    dragStateRef.current = null;
    setDragState(null);
    setAlignmentGuides([]);
  };

  const ensurePointerDragEnd = () => {
    if (detachPointerDragEndRef.current) {
      return;
    }
    detachPointerDragEndRef.current = attachPointerDragEnd(() => {
      stopDrag();
    });
  };

  const startMarquee = (event: React.PointerEvent<HTMLElement>) => {
    if (
      isPanMode ||
      croppingElementId ||
      marqueeRef.current ||
      dragState ||
      pendingDragRef.current
    ) {
      return;
    }

    const artboardRect = artboardRef.current?.getBoundingClientRect();
    if (!artboardRect) {
      return;
    }

    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);

    // Canvas coords may be outside the artboard when starting from the stage.
    const origin = pointerToCanvas(
      event.clientX,
      event.clientY,
      artboardRect,
      zoomScale,
    );
    marqueeRef.current = {
      activated: false,
      additive: isAdditiveSelectEvent(event),
      baselineSelectedIds: [...documentRef.current.selectedElementIds],
      current: origin,
      origin,
      startClientX: event.clientX,
      startClientY: event.clientY,
    };
  };

  const updateMarquee = (event: React.PointerEvent<HTMLElement>) => {
    const session = marqueeRef.current;
    if (!session) {
      return false;
    }

    const artboardRect = artboardRef.current?.getBoundingClientRect();
    if (!artboardRect) {
      return true;
    }

    session.current = pointerToCanvas(
      event.clientX,
      event.clientY,
      artboardRect,
      zoomScale,
    );

    if (!session.activated) {
      const distance = Math.hypot(
        event.clientX - session.startClientX,
        event.clientY - session.startClientY,
      );
      if (distance < DRAG_THRESHOLD) {
        return true;
      }
      session.activated = true;
      setIsArtboardSelected(false);
      setEditingElementId(null);
    }

    const rect = normalizeMarqueeRect(session.origin, session.current);
    setMarqueeRect(rect);

    const hitIds = hitTestMarquee(
      rect,
      getActiveCanvasElements(documentRef.current),
    );
    const nextIds = resolveMarqueeSelection({
      additive: session.additive,
      baselineSelectedIds: session.baselineSelectedIds,
      hitIds,
    });
    setDocument((current) => selectCanvasElements(current, nextIds));
    return true;
  };

  const stopMarquee = () => {
    const session = marqueeRef.current;
    if (!session) {
      return false;
    }

    marqueeRef.current = null;
    setMarqueeRect(null);

    if (!session.activated) {
      selectArtboard();
      return true;
    }

    if (
      !session.additive &&
      documentRef.current.selectedElementIds.length === 0
    ) {
      selectArtboard();
    }

    return true;
  };

  const togglePanMode = () => {
    setIsPanMode((current) => {
      if (!current) {
        setIsArtboardSelected(false);
        setDocument((doc) => selectCanvasElements(doc, []));
      }
      return !current;
    });
  };

  const startPan = (event: React.PointerEvent<HTMLElement>) => {
    if (!isPanMode || !stageRef.current) {
      return;
    }

    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    panDragRef.current = {
      scrollLeft: stageRef.current.scrollLeft,
      scrollTop: stageRef.current.scrollTop,
      startX: event.clientX,
      startY: event.clientY,
    };
    setIsPanning(true);
  };

  const movePan = (event: React.PointerEvent<HTMLElement>) => {
    if (!panDragRef.current || !stageRef.current) {
      return;
    }

    const deltaX = event.clientX - panDragRef.current.startX;
    const deltaY = event.clientY - panDragRef.current.startY;
    stageRef.current.scrollLeft = panDragRef.current.scrollLeft - deltaX;
    stageRef.current.scrollTop = panDragRef.current.scrollTop - deltaY;
  };

  const stopPan = () => {
    panDragRef.current = null;
    setIsPanning(false);
  };

  const selectCanvasSlide = (slideId: string) => {
    setIsArtboardSelected(false);
    setDocument((current) => switchCanvasSlide(current, slideId));
  };

  const addCanvasPage = () => {
    setIsArtboardSelected(false);
    commitDocument((current) => addBlankCanvasSlide(current));
  };

  const openPageContextMenu = (
    event: React.MouseEvent<HTMLButtonElement>,
    slideId: string,
  ) => {
    event.preventDefault();
    setPageContextMenu({ slideId, x: event.clientX, y: event.clientY });
  };

  const closePageContextMenu = () => setPageContextMenu(null);

  const duplicateCanvasPage = (slideId: string) => {
    setIsArtboardSelected(false);
    commitDocument((current) => duplicateCanvasSlide(current, slideId));
    closePageContextMenu();
  };

  const deleteCanvasPage = (slideId: string) => {
    setIsArtboardSelected(false);
    commitDocument((current) => removeCanvasSlide(current, slideId));
    closePageContextMenu();
  };

  const moveCanvasPage = (slideId: string, direction: 'left' | 'right') => {
    commitDocument((current) => moveCanvasSlide(current, slideId, direction));
    closePageContextMenu();
  };

  const scrollCardStrip = (direction: 'next' | 'prev') => {
    const scroller = cardScrollRef.current;
    if (!scroller) {
      return;
    }

    const firstCard = scroller.firstElementChild as HTMLElement | null;
    const gap = Number.parseFloat(getComputedStyle(scroller).columnGap || '0') || 0;
    const step = firstCard ? firstCard.offsetWidth + gap : scroller.clientWidth;
    scroller.scrollBy({
      left: direction === 'next' ? step : -step,
      behavior: 'smooth',
    });
  };

  const updateFrameNumber = (field: keyof CanvasFrame, value: string) => {
    const nextValue = Number(value);
    if (!selectedElement || Number.isNaN(nextValue)) {
      return;
    }

    patchSelectedElement({ [field]: nextValue, layoutDetached: true });
  };

  const startEditingCanvasName = () => {
    setDraftCanvasName(canvasName);
    setIsEditingCanvasName(true);
  };

  const saveCanvasName = () => {
    const nextName = draftCanvasName.trim();
    if (nextName && nextName !== canvasName) {
      setCanvasName(nextName);
      setDraftCanvasName(nextName);
      markDirty();
    } else {
      setDraftCanvasName(canvasName);
    }
    setIsEditingCanvasName(false);
  };

  const cancelEditingCanvasName = () => {
    setDraftCanvasName(canvasName);
    setIsEditingCanvasName(false);
  };

  const handleCanvasNameKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter') {
      saveCanvasName();
      return;
    }

    if (event.key === 'Escape') {
      cancelEditingCanvasName();
    }
  };

  return (
    <BrandPickerColorsProvider value={brandPickerColors}>
    <section className={styles.workspace}>
      <header className={styles.topbar}>
        <div className={styles.titleGroup}>
          <button aria-label="Back to projects" className={styles.backButton} onClick={handleBack}>
            <ArrowLeft size={18} />
          </button>
          <div className={styles.topbarCluster}>
            <span
              className={[
                styles.saveState,
                saveStatus === 'unsaved' ? styles.isUnsaved : '',
                saveStatus === 'saving' ? styles.isSaving : '',
                saveStatus === 'error' ? styles.isError : '',
              ]
                .filter(Boolean)
                .join(' ')}
              role="status"
              aria-label={formatCanvasSaveLabel(saveStatus)}
            >
              <span className={styles.saveDot} aria-hidden="true" />
              <span>{formatCanvasSaveLabel(saveStatus)}</span>
            </span>
            <div className={styles.historyActions}>
              <button
                aria-label="Undo"
                disabled={history.past.length === 0}
                onClick={undoDocument}
                type="button"
              >
                <Undo2 size={20} strokeWidth={1.85} />
              </button>
              <button
                aria-label="Redo"
                disabled={history.future.length === 0}
                onClick={redoDocument}
                type="button"
              >
                <Redo2 size={20} strokeWidth={1.85} />
              </button>
            </div>
          </div>
          <div>
            <h1>
              {isEditingCanvasName ? (
                <input
                  ref={canvasNameInputRef}
                  aria-label="Canvas name"
                  className={styles.nameInput}
                  onBlur={saveCanvasName}
                  onChange={(event) => setDraftCanvasName(event.target.value)}
                  onKeyDown={handleCanvasNameKeyDown}
                  value={draftCanvasName}
                />
              ) : (
                <button
                  aria-label={`Edit canvas name: ${canvasName}`}
                  className={styles.fileName}
                  onClick={startEditingCanvasName}
                >
                  {canvasName}
                </button>
              )}
            </h1>
          </div>
        </div>

        <div className={styles.actions}>
          <CreditPricingButton key={userId} compact signedIn />
          <div className={styles.downloadMenuAnchor} ref={shareMenuRef}>
            <button
              aria-expanded={isShareDialogOpen}
              aria-haspopup="dialog"
              aria-label="Share"
              className={`${styles.secondaryAction}${isShareDialogOpen ? ` ${styles.downloadMenuTriggerActive}` : ''}`}
              onClick={() => {
                setIsDownloadDialogOpen(false);
                setIsShareDialogOpen((open) => !open);
              }}
              type="button"
            >
              <Share2 size={14} />
              Share
            </button>
            {isShareDialogOpen ? (
              <ShareDialog
                onBeforeShare={() => flushSaveRef.current()}
                onClose={() => setIsShareDialogOpen(false)}
                projectId={project.id}
              />
            ) : null}
          </div>
          <div className={styles.downloadMenuAnchor} ref={downloadMenuRef}>
            <button
              aria-expanded={isDownloadDialogOpen}
              aria-haspopup="dialog"
              aria-label="Download"
              className={`${styles.secondaryAction}${isDownloadDialogOpen ? ` ${styles.downloadMenuTriggerActive}` : ''}`}
              onClick={() => {
                setIsShareDialogOpen(false);
                setIsDownloadDialogOpen((open) => !open);
              }}
              type="button"
            >
              <Download size={14} />
              Download
            </button>
            {isDownloadDialogOpen ? (
              <DownloadDialog
                isExporting={isExporting}
                onClose={() => setIsDownloadDialogOpen(false)}
                onExport={handleExport}
              />
            ) : null}
          </div>
        </div>
      </header>

      <section
        className={
          isRightPanelExpanded
            ? styles.layout
            : `${styles.layout} ${styles.layoutRightPanelCollapsed}`
        }
      >
        <div className={styles.railGroup}>
          <aside className={styles.toolRail} aria-label="Canvas tools">
            <CanvasTool
              active={activeTool === 'brand'}
              className={
                activeBrand
                  ? `${styles.canvasTool} ${styles.canvasToolBrandSelected}`
                  : styles.canvasTool
              }
              icon={Palette}
              label={activeBrand?.name ?? 'Brand'}
              onClick={() => toggleTool('brand')}
            />
            <CanvasTool
              active={activeTool === 'templates'}
              icon={LayoutTemplate}
              label="Templates"
              onClick={() => toggleTool('templates')}
            />
            <CanvasTool
              active={activeTool === 'assets'}
              icon={Image}
              label="Images"
              onClick={() => toggleTool('assets')}
            />
            <CanvasTool
              active={activeTool === 'chart'}
              icon={BarChart3}
              label="Charts"
              onClick={() => toggleTool('chart')}
            />
            <CanvasTool
              active={activeTool === 'text'}
              icon={Type}
              label="Text"
              onClick={() => toggleTool('text')}
            />
            <CanvasTool
              active={activeTool === 'shape'}
              icon={Shapes}
              label="Elements"
              onClick={() => toggleTool('shape')}
            />
            <CanvasTool
              active={activeTool === 'layers'}
              icon={Layers}
              label="Layers"
              onClick={() => toggleTool('layers')}
            />
            <div className={styles.toolDivider} aria-hidden="true" />
            <CanvasTool
              active={activeTool === 'upload'}
              icon={Upload}
              label="Upload"
              onClick={() => toggleTool('upload')}
            />
            <CanvasTool
              active={activeTool === 'aiImage'}
              icon={Image}
              label="AI Image"
              onClick={() => toggleTool('aiImage')}
            />
          </aside>
          {activeTool ? (
            <LeftToolPanel
              activeBrand={activeBrand}
              activeTool={activeTool}
              aiImageRequest={aiImageRequest}
              brandPresets={brandPresets}
              brandSelection={brandSelection}
              canvasDocument={document}
              customBrands={customBrands}
              onApplyBrand={handleApplyBrand}
              onAiImageAction={handleAiImageAction}
              onBrandChange={handleBrandChange}
              onClose={() => setActiveTool(null)}
              onConsumeAiImageRequest={() => setAiImageRequest(null)}
              onInsertChart={insertChartFromPreset}
              onInsertImage={insertImageFromPayload}
              onInsertShape={insertShapeFromPreset}
              onInsertText={insertTextFromPreset}
              onInsertTextCombo={insertTextCombo}
              onMoveLayer={(elementId, direction) =>
                commitDocument((current) => moveCanvasElementLayer(current, elementId, direction))
              }
              onOpenTemplate={setPreviewTemplate}
              onReloadBrands={reloadBrands}
              onSelectLayer={selectElement}
              onUploadImage={handleUploadImage}
            />
          ) : null}
        </div>

        <section
          ref={stageRef}
          className={
            isPanMode
              ? isPanning
                ? `${styles.stage} ${styles.stagePanMode} ${styles.stagePanning}`
                : `${styles.stage} ${styles.stagePanMode}`
              : styles.stage
          }
          onPointerCancel={() => {
            stopMarquee();
            stopPan();
            stopDrag();
          }}
          onPointerDown={(event) => {
            if (isPanMode) {
              startPan(event);
              return;
            }

            startMarquee(event);
          }}
          onPointerMove={(event) => {
            if (updateMarquee(event)) {
              return;
            }
            movePan(event);
            updateDrag(event);
          }}
          onPointerUp={() => {
            stopMarquee();
            stopPan();
            stopDrag();
          }}
        >
          <div
            className={styles.artboardScaleFrame}
            style={{
              height: `${scaledArtboardSize.height}px`,
              width: `${scaledArtboardSize.width}px`,
            }}
          >
            <div
              ref={artboardRef}
              className={`${styles.artboard}${isArtboardSelected ? ` ${styles.artboardSelected}` : ''}`}
              onPointerCancel={() => {
                stopMarquee();
                stopDrag();
              }}
              onPointerDown={startMarquee}
              onPointerMove={(event) => {
                if (updateMarquee(event)) {
                  return;
                }
                updateDrag(event);
              }}
              onPointerUp={() => {
                stopMarquee();
                stopDrag();
              }}
              style={{
                height: `${artboardSize.height}px`,
                outlineWidth: isArtboardSelected ? 2 / zoomScale : undefined,
                outlineOffset: isArtboardSelected ? -1 / zoomScale : undefined,
                transform: `scale(${zoomScale})`,
                transformOrigin: 'top left',
                width: `${artboardSize.width}px`,
              }}
            >
              <div className={styles.artboardContent}>
                <div
                  className={hasSlideBackground ? styles.artboardBackground : styles.artboardPaper}
                  style={{
                    ...(slideBackgroundStyle ?? {}),
                    ...(imageBackground ? { isolation: 'isolate' as const } : {}),
                  }}
                >
                  {imageBackground ? (
                    <div
                      style={{
                        position: 'absolute',
                        inset: 0,
                        opacity: imageBackgroundOpacity,
                      }}
                    >
                      <div
                        className={styles.artboardBackgroundImage}
                        style={imageBackgroundLayerStyle}
                      />
                      {imageBackgroundTint ? (
                        <div
                          aria-hidden
                          className={styles.artboardBackgroundTint}
                          style={{
                            background: imageBackgroundTint.color,
                            opacity: imageBackgroundTint.opacity,
                          }}
                        />
                      ) : null}
                      {imageBackgroundVignetteCss ? (
                        <div
                          aria-hidden
                          className={styles.artboardBackgroundVignette}
                          style={{ background: imageBackgroundVignetteCss }}
                        />
                      ) : null}
                    </div>
                  ) : null}
                </div>
                {activeElements.map((element, index) => (
                  <CanvasElementView
                    displaySrc={resolveElementDisplaySrc(element, assetUrlMap)}
                    element={element}
                    interactionDisabled={isPanMode || croppingElementId !== null}
                    isSelected={isCanvasElementSelected(document, element.id)}
                    isTextResizing={
                      dragState?.target.kind === 'element' &&
                      dragState.target.id === element.id &&
                      dragState.mode === 'resize' &&
                      dragState.startFontSize !== undefined
                    }
                    key={element.id}
                    selectionChromeExternal
                    showResizeHandles={false}
                    zoomScale={zoomScale}
                    onAutoSize={
                      element.type === 'text'
                        ? (size) =>
                            setDocument((current) => updateCanvasElement(current, element.id, size))
                        : undefined
                    }
                    onContentChange={
                      element.type === 'text'
                        ? (content) => patchElement(element.id, { content })
                        : element.type === 'shape' &&
                            shapeSupportsRichContent(element.shapeKind)
                          ? (content) =>
                              patchElement(element.id, {
                                text: content.trim()
                                  ? {
                                      ...(element.text ?? createDefaultShapeText()),
                                      content,
                                    }
                                  : undefined,
                              })
                          : undefined
                    }
                    onContextMenu={(event) => openElementContextMenu(event, element.id)}
                    onEditingChange={
                      element.type === 'text' || element.type === 'shape'
                        ? (editing) =>
                            setEditingElementId(editing ? element.id : null)
                        : undefined
                    }
                    onPointerDown={(event, mode, handle) =>
                      startElementDrag(event, element, mode, handle)
                    }
                    onPointerMove={updateDrag}
                    onPointerUp={stopDrag}
                    onSelect={() => selectElement(element.id)}
                    zIndex={index + 1}
                  />
                ))}
              </div>
              <div aria-hidden className={styles.artboardOutsideDim} />
              <div
                className={styles.artboardChrome}
                style={isPanMode ? { pointerEvents: 'none' } : undefined}
              >
                {activeElements.map((element, index) => {
                  const isSelected = isCanvasElementSelected(document, element.id);
                  const showHandles =
                    element.id === primarySelectedElementId &&
                    editingElementId !== element.id &&
                    croppingElementId === null;
                  if (croppingElementId !== null || (!isSelected && !showHandles)) {
                    return null;
                  }

                  return (
                    <div
                      className={
                        element.type === 'text'
                          ? `${styles.elementSelectionChrome} ${styles.elementSelectionChromeText}`
                          : styles.elementSelectionChrome
                      }
                      key={`chrome-${element.id}`}
                      style={{
                        // Keep selection stroke ~1px on screen (chrome lives inside scaled artboard).
                        borderWidth: 1 / zoomScale,
                        height: element.height,
                        left: element.x,
                        top: element.y,
                        transform: `rotate(${element.rotation}deg)`,
                        width: element.width,
                        zIndex: index + 1,
                      }}
                    >
                      {showHandles ? (
                        <ResizeHandles
                          zoomScale={zoomScale}
                          onPointerDown={(event, handle) =>
                            startElementDrag(event, element, 'resize', handle)
                          }
                          onRotatePointerDown={(event) =>
                            startElementDrag(event, element, 'rotate')
                          }
                          showRotateHandle
                        />
                      ) : null}
                    </div>
                  );
                })}
                {isArtboardSelected ? (
                  <ResizeHandles
                    zoomScale={zoomScale}
                    onPointerDown={(event, handle) => startArtboardDrag(event, 'resize', handle)}
                  />
                ) : null}
                {alignmentGuides.map((guide, index) => (
                  <div
                    className={styles.alignmentGuide}
                    key={`${guide.orientation}-${guide.position}-${index}`}
                    style={
                      guide.orientation === 'vertical'
                        ? {
                            left: guide.position,
                            top: guide.start,
                            width: 1 / zoomScale,
                            height: Math.max(guide.end - guide.start, 0),
                          }
                        : {
                            left: guide.start,
                            top: guide.position,
                            width: Math.max(guide.end - guide.start, 0),
                            height: 1 / zoomScale,
                          }
                    }
                  />
                ))}
                {marqueeRect ? (
                  <div
                    aria-hidden
                    className={styles.marqueeRect}
                    style={{
                      borderWidth: 1 / zoomScale,
                      height: marqueeRect.height,
                      left: marqueeRect.x,
                      top: marqueeRect.y,
                      width: marqueeRect.width,
                    }}
                  />
                ) : null}
                {croppingElement ? (
                  <ImageCropOverlay
                    element={croppingElement}
                    key={croppingElement.id}
                    onCancel={() => setCroppingElementId(null)}
                    onCommit={({ crop, frame }) => {
                      // Cropping resizes the frame, so it stops following auto layout.
                      patchElement(croppingElement.id, {
                        ...frame,
                        crop,
                        layoutDetached: true,
                      });
                      setCroppingElementId(null);
                    }}
                    src={resolveDisplaySrc(croppingElement.src, assetUrlMap)}
                    zoomScale={zoomScale}
                  />
                ) : null}
              </div>
            </div>
          </div>
        </section>

        <aside
          className={
            isRightPanelExpanded
              ? styles.inspectorPanel
              : `${styles.inspectorPanel} ${styles.inspectorPanelCollapsed}`
          }
        >
          {isRightPanelExpanded ? (
            <div className={styles.inspectorPanelBody} ref={inspectorPanelBodyRef}>
              {showAiAssistant ? (
                <div className={styles.rightTabs} role="tablist">
                  <button
                    aria-selected={rightPanelTab === 'assistant'}
                    className={
                      rightPanelTab === 'assistant'
                        ? `${styles.rightTab} ${styles.rightTabActive}`
                        : styles.rightTab
                    }
                    onClick={() => setRightPanelTab('assistant')}
                    role="tab"
                    type="button"
                  >
                    AI Assistant
                  </button>
                  <button
                    aria-selected={rightPanelTab === 'properties'}
                    className={
                      rightPanelTab === 'properties'
                        ? `${styles.rightTab} ${styles.rightTabActive}`
                        : styles.rightTab
                    }
                    onClick={() => setRightPanelTab('properties')}
                    role="tab"
                    type="button"
                  >
                    Properties
                  </button>
                </div>
              ) : null}

              {showAiAssistant && rightPanelTab === 'assistant' ? (
                <AiAssistantPanel
                  element={selectedElement}
                  imageDisplaySrc={
                    selectedElement?.type === 'image'
                      ? resolveDisplaySrc(selectedElement.src, assetUrlMap)
                      : undefined
                  }
                  onReplaceChart={(patch) => {
                    if (selectedElement?.type !== 'chart') {
                      return;
                    }
                    const merged = mergeAiChartAssistantResult(selectedElement, patch);
                    patchSelectedElement({
                      chartType: merged.chartType,
                      title: merged.title,
                      seriesLabel: merged.seriesLabel,
                      palette: merged.palette,
                      data: merged.data,
                      chartSettings: merged.chartSettings,
                    });
                  }}
                  onReplaceText={(patch) => {
                    if (selectedElement?.type !== 'text') {
                      return;
                    }
                    patchSelectedElement({
                      content: patch.content,
                      color: patch.color,
                      fontFamily: patch.fontFamily,
                      fontSize: patch.fontSize,
                      fontWeight: patch.fontWeight,
                      curveAmount: patch.curveAmount,
                    });
                  }}
                  onReplaceImage={async (payload) => {
                    const ref = parseAssetSrc(payload.src);
                    let preview = payload.src;
                    if (ref) {
                      const map = createPublicUserAssetUrlMap([ref]);
                      setAssetUrlMap((current) => ({ ...current, ...map }));
                      preview = map[assetRefKey(ref)] ?? payload.src;
                    }

                    const patch: {
                      alt: string;
                      name: string;
                      src: string;
                      crop: undefined;
                      width?: number;
                      height?: number;
                    } = {
                      alt: payload.alt,
                      name: payload.alt,
                      src: payload.src,
                      crop: undefined,
                    };

                    // Expand (and any aspect change) must update the frame to
                    // the replacement image's real ratio, not keep the old box.
                    if (selectedElement?.type === 'image') {
                      try {
                        const natural = await loadImageNaturalSize(preview);
                        if (natural.width > 0 && natural.height > 0) {
                          const size = fitImageFrameToNaturalSize(
                            {
                              width: selectedElement.width,
                              height: selectedElement.height,
                            },
                            natural,
                          );
                          patch.width = size.width;
                          patch.height = size.height;
                        }
                      } catch {
                        // Keep the previous frame when the probe fails.
                      }
                    }

                    patchSelectedElement(patch);
                    return { preview };
                  }}
                />
              ) : (
                <>
                  {selectedElement ? (
                    <>
                      <ElementInspector
                        brandFonts={activeBrand?.fonts}
                        displaySrc={resolveElementDisplaySrc(selectedElement, assetUrlMap)}
                        element={selectedElement}
                        isCropping={croppingElementId === selectedElement.id}
                        onChange={patchSelectedElement}
                        onStartCrop={() => setCroppingElementId(selectedElement.id)}
                      />
                      <FrameInspector
                        displaySettings={displaySettings}
                        element={selectedElement}
                        layer={
                          activeElements.findIndex((item) => item.id === selectedElement.id) + 1
                        }
                        maxLayer={activeElements.length}
                        onChange={updateFrameNumber}
                        onLayerChange={(layer) =>
                          commitDocument((current) =>
                            setCanvasElementLayerIndex(current, selectedElement.id, layer),
                          )
                        }
                      />
                    </>
                  ) : (
                    <ArtboardInspector
                      artboardSize={artboardSize}
                      assetUrlMap={assetUrlMap}
                      background={activeSlide.background}
                      displaySettings={displaySettings}
                      onApplyPreset={applyArtboardPreset}
                      onArtboardChange={patchArtboardSize}
                      onBackgroundChange={patchSlideBackground}
                      onDisplaySettingsChange={patchDisplaySettings}
                    />
                  )}
                </>
              )}
            </div>
          ) : null}
          <div className={styles.inspectorPanelFooter}>
            <button
              aria-expanded={isRightPanelExpanded}
              aria-label={isRightPanelExpanded ? 'Collapse properties panel' : 'Expand properties panel'}
              className={styles.inspectorPanelToggle}
              onClick={() => setIsRightPanelExpanded((expanded) => !expanded)}
              type="button"
            >
              {isRightPanelExpanded ? <ArrowRightToLine size={16} /> : <ArrowLeftToLine size={16} />}
            </button>
          </div>
        </aside>
      </section>
      <footer className={styles.bottomBar}>
        <div
          className={`${styles.bottomCluster} ${styles.cardCluster}`}
          ref={pagesClusterRef}
        >
            {isPagesExpanded ? (
              <div className={styles.cardStrip} aria-label="Canvas pages">
                <button
                  className={styles.cardScrollArrow}
                  type="button"
                  aria-label="Scroll pages left"
                  onClick={() => scrollCardStrip('prev')}
                >
                  <ChevronLeft size={16} />
                </button>
                <div className={styles.cardScroll} ref={cardScrollRef}>
                  {document.slides.map((slide, index) => (
                    <button
                      aria-label={`Switch to canvas page ${index + 1}: ${slide.name}`}
                      className={
                        slide.id === activeSlide.id
                          ? `${styles.cardThumb} ${styles.cardThumbActive}`
                          : styles.cardThumb
                      }
                      key={slide.id}
                      onClick={() => selectCanvasSlide(slide.id)}
                      onContextMenu={(event) => openPageContextMenu(event, slide.id)}
                      type="button"
                    >
                      <span className={styles.cardPreview}>
                        {slideThumbnails[slide.id] ? (
                          <img
                            alt=""
                            className={styles.cardPreviewImage}
                            draggable={false}
                            src={slideThumbnails[slide.id]}
                          />
                        ) : null}
                      </span>
                      <span>{index + 1} - {slide.name}</span>
                    </button>
                  ))}
                  <button
                    className={styles.addCardButton}
                    type="button"
                    aria-label="Add canvas page"
                    onClick={addCanvasPage}
                  >
                    <Plus size={22} />
                  </button>
                </div>
                <button
                  className={styles.cardScrollArrow}
                  type="button"
                  aria-label="Scroll pages right"
                  onClick={() => scrollCardStrip('next')}
                >
                  <ChevronRight size={16} />
                </button>
              </div>
            ) : null}
            <button
              aria-label={isPagesExpanded ? 'Collapse pages' : 'Expand pages'}
              aria-expanded={isPagesExpanded}
              className={styles.bottomPill}
              onClick={() => setIsPagesExpanded((expanded) => !expanded)}
              type="button"
            >
              <ChevronRight
                className={isPagesExpanded ? styles.cardToggleIconExpanded : styles.cardToggleIcon}
                size={13}
              />
              Pages: {activeSlideIndex + 1}/{document.slides.length}
            </button>
          </div>
        <div className={`${styles.bottomCluster} ${styles.zoomCluster}`}>
          <div className={styles.zoomTools}>
            <button
              aria-label={isPanMode ? 'Exit pan mode' : 'Pan canvas'}
              aria-pressed={isPanMode}
              className={isPanMode ? `${styles.panTool} ${styles.panToolActive}` : styles.panTool}
              onClick={togglePanMode}
            >
              <Hand size={13} />
            </button>
            <button
              aria-label="Zoom out"
              onClick={() => setZoom((current) => Math.max(CANVAS_MIN_ZOOM, current - 5))}
            >
              <Minus size={13} />
            </button>
            <input
              aria-label="Zoom"
              max={CANVAS_MAX_ZOOM}
              min={CANVAS_MIN_ZOOM}
              onChange={(event) => setZoom(Number(event.target.value))}
              type="range"
              value={zoom}
            />
            <button
              aria-label="Zoom in"
              onClick={() => setZoom((current) => Math.min(CANVAS_MAX_ZOOM, current + 5))}
            >
              <Plus size={13} />
            </button>
            <strong>{zoom}%</strong>
          </div>
        </div>
      </footer>
      {pageContextMenu
        ? (() => {
            const menuIndex = document.slides.findIndex(
              (slide) => slide.id === pageContextMenu.slideId,
            );
            const canMoveLeft = menuIndex > 0;
            const canMoveRight = menuIndex >= 0 && menuIndex < document.slides.length - 1;
            const canDelete = document.slides.length > 1;

            return (
              <div
                className={styles.pageContextMenu}
                onMouseDown={(event) => event.stopPropagation()}
                role="menu"
                style={{ left: pageContextMenu.x, top: pageContextMenu.y - 8 }}
              >
                <button
                  className={styles.pageContextMenuItem}
                  onClick={() => duplicateCanvasPage(pageContextMenu.slideId)}
                  role="menuitem"
                  type="button"
                >
                  <Copy size={14} />
                  Duplicate
                </button>
                <button
                  className={styles.pageContextMenuItem}
                  disabled={!canMoveLeft}
                  onClick={() => moveCanvasPage(pageContextMenu.slideId, 'left')}
                  role="menuitem"
                  type="button"
                >
                  <ArrowLeftToLine size={14} />
                  Move Left
                </button>
                <button
                  className={styles.pageContextMenuItem}
                  disabled={!canMoveRight}
                  onClick={() => moveCanvasPage(pageContextMenu.slideId, 'right')}
                  role="menuitem"
                  type="button"
                >
                  <ArrowRightToLine size={14} />
                  Move Right
                </button>
                <button
                  className={`${styles.pageContextMenuItem} ${styles.pageContextMenuItemDanger}`}
                  disabled={!canDelete}
                  onClick={() => deleteCanvasPage(pageContextMenu.slideId)}
                  role="menuitem"
                  type="button"
                >
                  <Trash2 size={14} />
                  Delete
                </button>
              </div>
            );
          })()
        : null}
      {elementContextMenu
        ? (() => {
            const menuIndex = activeElements.findIndex(
              (element) => element.id === elementContextMenu.elementId,
            );
            if (menuIndex === -1) {
              return null;
            }

            const canMoveUp = menuIndex < activeElements.length - 1;
            const canMoveDown = menuIndex > 0;
            const menuElement = activeElements[menuIndex];
            const canDownloadAsImage =
              menuElement.type === 'chart' || menuElement.type === 'image';
            const canSetAsBackground = menuElement.type === 'image';

            return (
              <div
                className={styles.pageContextMenu}
                onMouseDown={(event) => event.stopPropagation()}
                role="menu"
                style={{ left: elementContextMenu.x, top: elementContextMenu.y + 8, transform: 'none' }}
              >
                <button
                  className={styles.pageContextMenuItem}
                  onClick={() => copyElementFromMenu(elementContextMenu.elementId)}
                  role="menuitem"
                  type="button"
                >
                  <Copy size={14} />
                  Copy
                </button>
                <button
                  className={styles.pageContextMenuItem}
                  onClick={pasteFromMenu}
                  role="menuitem"
                  type="button"
                >
                  <ClipboardPaste size={14} />
                  Paste
                </button>
                {canDownloadAsImage ? (
                  <button
                    className={styles.pageContextMenuItem}
                    onClick={() => downloadElementAsImage(elementContextMenu.elementId)}
                    role="menuitem"
                    type="button"
                  >
                    <Download size={14} />
                    Download as image
                  </button>
                ) : null}
                {canSetAsBackground ? (
                  <button
                    className={styles.pageContextMenuItem}
                    onClick={() => setImageAsBackground(elementContextMenu.elementId)}
                    role="menuitem"
                    type="button"
                  >
                    <Wallpaper size={14} />
                    Set as background
                  </button>
                ) : null}
                {canDownloadAsImage || canSetAsBackground ? (
                  <div className={styles.pageContextMenuDivider} role="separator" />
                ) : null}
                <button
                  aria-expanded={elementContextSubmenu === 'page-alignment'}
                  aria-haspopup="menu"
                  className={`${styles.pageContextMenuItem} ${styles.pageContextMenuSubmenuTrigger}`}
                  onFocus={() => setElementContextSubmenu('page-alignment')}
                  onMouseEnter={() => setElementContextSubmenu('page-alignment')}
                  role="menuitem"
                  type="button"
                >
                  <LayoutTemplate size={14} />
                  Page alignment
                  <ChevronRight className={styles.pageContextMenuChevron} size={14} />
                </button>
                {elementContextSubmenu === 'page-alignment' ? (
                  <div
                    className={styles.pageContextSubmenu}
                    onMouseEnter={() => setElementContextSubmenu('page-alignment')}
                    role="menu"
                  >
                    <button
                      className={styles.pageContextMenuItem}
                      onClick={() => alignElementToPage(elementContextMenu.elementId, 'left')}
                      role="menuitem"
                      type="button"
                    >
                      <ArrowLeftToLine size={14} />
                      Align left
                    </button>
                    <button
                      className={styles.pageContextMenuItem}
                      onClick={() =>
                        alignElementToPage(elementContextMenu.elementId, 'center-horizontal')
                      }
                      role="menuitem"
                      type="button"
                    >
                      <ArrowLeftRight size={14} />
                      Center horizontally
                    </button>
                    <button
                      className={styles.pageContextMenuItem}
                      onClick={() => alignElementToPage(elementContextMenu.elementId, 'right')}
                      role="menuitem"
                      type="button"
                    >
                      <ArrowRightToLine size={14} />
                      Align right
                    </button>
                    <div className={styles.pageContextMenuDivider} role="separator" />
                    <button
                      className={styles.pageContextMenuItem}
                      onClick={() => alignElementToPage(elementContextMenu.elementId, 'top')}
                      role="menuitem"
                      type="button"
                    >
                      <ArrowUpToLine size={14} />
                      Align top
                    </button>
                    <button
                      className={styles.pageContextMenuItem}
                      onClick={() =>
                        alignElementToPage(elementContextMenu.elementId, 'center-vertical')
                      }
                      role="menuitem"
                      type="button"
                    >
                      <ArrowUpDown size={14} />
                      Center vertically
                    </button>
                    <button
                      className={styles.pageContextMenuItem}
                      onClick={() => alignElementToPage(elementContextMenu.elementId, 'bottom')}
                      role="menuitem"
                      type="button"
                    >
                      <ArrowDownToLine size={14} />
                      Align bottom
                    </button>
                  </div>
                ) : null}
                <button
                  aria-expanded={elementContextSubmenu === 'layer'}
                  aria-haspopup="menu"
                  className={`${styles.pageContextMenuItem} ${styles.pageContextMenuSubmenuTrigger}`}
                  onFocus={() => setElementContextSubmenu('layer')}
                  onMouseEnter={() => setElementContextSubmenu('layer')}
                  role="menuitem"
                  type="button"
                >
                  <Layers size={14} />
                  Layer
                  <ChevronRight className={styles.pageContextMenuChevron} size={14} />
                </button>
                {elementContextSubmenu === 'layer' ? (
                  <div
                    className={styles.pageContextSubmenu}
                    onMouseEnter={() => setElementContextSubmenu('layer')}
                    role="menu"
                  >
                    <button
                      className={styles.pageContextMenuItem}
                      disabled={!canMoveUp}
                      onClick={() => moveElementLayer(elementContextMenu.elementId, 'forward')}
                      role="menuitem"
                      type="button"
                    >
                      <ArrowUp size={14} />
                      Move up
                    </button>
                    <button
                      className={styles.pageContextMenuItem}
                      disabled={!canMoveDown}
                      onClick={() => moveElementLayer(elementContextMenu.elementId, 'backward')}
                      role="menuitem"
                      type="button"
                    >
                      <ArrowDown size={14} />
                      Move down
                    </button>
                    <button
                      className={styles.pageContextMenuItem}
                      disabled={!canMoveUp}
                      onClick={() => moveElementToEdge(elementContextMenu.elementId, 'front')}
                      role="menuitem"
                      type="button"
                    >
                      <ArrowUpToLine size={14} />
                      Bring to front
                    </button>
                    <button
                      className={styles.pageContextMenuItem}
                      disabled={!canMoveDown}
                      onClick={() => moveElementToEdge(elementContextMenu.elementId, 'back')}
                      role="menuitem"
                      type="button"
                    >
                      <ArrowDownToLine size={14} />
                      Send to back
                    </button>
                  </div>
                ) : null}
                <button
                  className={`${styles.pageContextMenuItem} ${styles.pageContextMenuItemDanger}`}
                  onClick={() => deleteElement(elementContextMenu.elementId)}
                  role="menuitem"
                  type="button"
                >
                  <Trash2 size={14} />
                  Delete
                </button>
              </div>
            );
          })()
        : null}

      {previewTemplate ? (
        <TemplatePreviewModal
          busy={templateApplyBusy}
          likeBusy={templateLikeBusyId === previewTemplate.id}
          onClose={() => setPreviewTemplate(null)}
          onToggleLike={handleTogglePreviewTemplateLike}
          onUse={handleApplyGalleryTemplate}
          template={previewTemplate}
          useLabel="Apply to canvas"
        />
      ) : null}
    </section>
    </BrandPickerColorsProvider>
  );
}
