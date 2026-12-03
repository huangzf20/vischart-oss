import {
  AlertCircle,
  ArrowRight,
  Check,
  FileStack,
  Globe,
  Loader2,
  Paperclip,
  Search,
  Sparkles,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { User } from '@supabase/supabase-js';
import { ArtboardPresetCascader } from '../components/canvas/ArtboardPresetCascader';
import { BrandPicker } from '../components/brand/BrandPicker';
import { AttachmentChip } from '../components/create/AttachmentChip';
import { OptionDropdown } from '../components/create/OptionDropdown';
import { TemplateCard } from '../components/create/TemplateCard';
import { TemplatePreviewModal } from '../components/create/TemplatePreviewModal';
import galleryStyles from '../components/create/TemplateGallery.module.css';
import { AppTopbar } from '../components/navigation/AppTopbar';
import {
  languageOptions,
  pageCountOptions,
} from '../data/composerOptions';
import { brandPresets } from '../data/brandPresets';
import { createAttachment, isMvpSupportedFileName, type ComposerAttachment } from '../lib/attachments';
import type { ArtboardPreset } from '../lib/artboardPresets';
import {
  ARTBOARD_PRESET_GROUPS,
  getDefaultArtboardSize,
  resolvePresetSize,
} from '../lib/artboardPresets';
import {
  buildBlankProject,
  buildProjectFromPlazaTemplate,
  buildProjectFromPrompt,
  createBlankCanvasDocument,
} from '../lib/createFlow';
import { clampAspectRatio, layoutJustifiedRows } from '../lib/justifiedLayout';
import {
  fetchPlazaTemplateDocument,
  fetchPlazaTemplates,
  type PlazaTemplateCard,
  type PlazaTemplateDocumentPayload,
  PLAZA_TYPE_FILTER_OPTIONS,
  type PlazaTypeFilter,
  toPlazaSearchQuery,
  togglePlazaTemplateLike,
} from '../lib/plazaTemplatesClient';
import { MVP_FILE_ACCEPT } from '../lib/generation/constants';
import {
  nearestSupportedAspectRatio,
} from '../lib/generation/artboard';
import type { BrandPromptPayload, GenerateResult } from '../lib/generation/types';
import { buildGenerateFormData, isGenerationError, startGeneration } from '../lib/generateClient';
import {
  fetchActiveJobs,
  formatGenerationStage,
  isJobStale,
  subscribeJob,
  type GenerationJobRecord,
} from '../lib/generationJobs';
import { getProject, loadRemoteCanvasDocument } from '../lib/projectStore';
import { prepareFilesForUpload } from '../lib/readAttachmentContent';
import type { BrandSelection, ResolvedBrand } from '../lib/brandModel';
import { listBrands } from '../lib/brandStore';
import type { WorkspaceProject } from '../lib/projectCatalog';
import styles from './CreatePage.module.css';

function withBrandSelection(
  project: WorkspaceProject,
  selection: BrandSelection | null,
): WorkspaceProject {
  return { ...project, brandSelection: selection };
}

type CreatePageProps = {
  onBack: () => void;
  onCreateProject: (project: WorkspaceProject, canvasDocument?: GenerateResult['canvasDocument']) => void;
  onGenerationStarted?: (projectId: string) => void;
  onOpenCharts?: () => void;
  onOpenProjects?: () => void;
  user: User;
};

type DropdownKey = 'language' | 'pageCount';
type GenerationState = 'error' | 'generating' | 'idle' | 'ready';

const MAX_ATTACHMENTS = 4;
const DEFAULT_DPI = 96 as const;
const DEFAULT_ARTBOARD = getDefaultArtboardSize(DEFAULT_DPI);

function brandPromptPayload(brand: ResolvedBrand): BrandPromptPayload {
  return {
    name: brand.name,
    guidelines: brand.guidelines,
    defaultFontFamily: brand.defaultFont?.value ?? null,
    brandColors: brand.brandColors,
    chartExtensionColors: brand.chartExtensionColors,
    chartFonts: brand.chartFonts,
    textColor: brand.textColor,
    shapeColor: brand.shapeColor,
    mapAreaColor: brand.mapAreaColor,
    mapBorderColor: brand.mapBorderColor,
    fonts: brand.fonts,
  };
}

export function CreatePage({
  onBack,
  onCreateProject,
  onGenerationStarted,
  onOpenCharts,
  onOpenProjects,
  user,
}: CreatePageProps) {
  const [prompt, setPrompt] = useState('');
  const [attachments, setAttachments] = useState<ComposerAttachment[]>([]);
  const [attachmentFiles, setAttachmentFiles] = useState<Record<string, File>>({});
  const [pageCount, setPageCount] = useState(pageCountOptions[0].value);
  const [brandSelection, setBrandSelection] = useState<BrandSelection | null>(null);
  const [customBrands, setCustomBrands] = useState<ResolvedBrand[]>([]);
  const [artboardSize, setArtboardSize] =
    useState<{ height: number; width: number } | null>(null);
  const [languageId, setLanguageId] = useState(languageOptions[0].id);
  const [openDropdown, setOpenDropdown] = useState<DropdownKey | null>(null);
  const [generationState, setGenerationState] = useState<GenerationState>('idle');
  const [errorMessage, setErrorMessage] = useState('');
  const [generatedDraft, setGeneratedDraft] = useState<GenerateResult | null>(null);
  const [generationProgress, setGenerationProgress] = useState(0);
  const [generationStageLabel, setGenerationStageLabel] = useState('Generating…');
  const [activeJobId, setActiveJobId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<PlazaTypeFilter>('all');
  const plazaSearchQuery = toPlazaSearchQuery(searchQuery);
  const [plazaTemplates, setPlazaTemplates] = useState<PlazaTemplateCard[]>([]);
  const [templatesPage, setTemplatesPage] = useState(1);
  const [templatesHasMore, setTemplatesHasMore] = useState(false);
  const [templatesLoading, setTemplatesLoading] = useState(true);
  const [templatesLoadingMore, setTemplatesLoadingMore] = useState(false);
  const [templatesError, setTemplatesError] = useState<string | null>(null);
  const [templateBusyId, setTemplateBusyId] = useState<string | null>(null);
  const [likeBusyId, setLikeBusyId] = useState<string | null>(null);
  const [previewTemplate, setPreviewTemplate] = useState<PlazaTemplateCard | null>(null);
  const [aspectById, setAspectById] = useState<Record<string, number>>({});
  const [galleryWidth, setGalleryWidth] = useState(0);
  const selectedBrand = useMemo(
    () =>
      brandSelection?.kind === 'preset'
        ? (brandPresets.find((brand) => brand.id === brandSelection.id) ?? null)
        : (customBrands.find((brand) => brand.id === brandSelection?.id) ?? null),
    [brandSelection, customBrands],
  );

  useEffect(() => {
    void listBrands()
      .then((brands) => {
        setCustomBrands(brands);
        setBrandSelection((current) => {
          if (!current) {
            return current;
          }
          const exists =
            current.kind === 'preset'
              ? brandPresets.some((brand) => brand.id === current.id)
              : brands.some((brand) => brand.id === current.id);
          return exists ? current : null;
        });
      })
      .catch(() => {
        setCustomBrands([]);
      });
  }, []);
  const gallerySectionRef = useRef<HTMLDivElement | null>(null);
  const loadMoreRef = useRef<HTMLDivElement | null>(null);
  const templatesLoadingMoreRef = useRef(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const attachmentSeedRef = useRef(0);
  const generationTimeoutRef = useRef<number | undefined>(undefined);
  const errorTimeoutRef = useRef<number | undefined>(undefined);
  const unsubscribeJobRef = useRef<(() => void) | null>(null);
  const finishingJobRef = useRef(false);

  const stopJobSubscription = () => {
    unsubscribeJobRef.current?.();
    unsubscribeJobRef.current = null;
  };

  const failGeneration = (message: string) => {
    stopJobSubscription();
    setActiveJobId(null);
    setGenerationState('error');
    setErrorMessage(message);
    window.clearTimeout(errorTimeoutRef.current);
    errorTimeoutRef.current = window.setTimeout(() => setGenerationState('idle'), 3200);
  };

  const finishSucceededJob = async (job: GenerationJobRecord) => {
    if (finishingJobRef.current) {
      return;
    }
    finishingJobRef.current = true;
    stopJobSubscription();

    try {
      const project = await getProject(job.projectId);
      if (!project?.documentPath) {
        failGeneration('Generation finished but the draft could not be loaded.');
        return;
      }

      const canvasDocument = await loadRemoteCanvasDocument(project.documentPath);
      if (!canvasDocument) {
        failGeneration('Generation finished but the draft could not be loaded.');
        return;
      }

      setGeneratedDraft({
        project,
        canvasDocument,
        meta: {
          generationId: job.id,
          warnings: job.warnings,
        },
      });
      setGenerationProgress(100);
      setGenerationStageLabel('Draft ready');
      setGenerationState('ready');
      setActiveJobId(null);
    } catch (error) {
      console.error('[CreatePage] Failed to load completed generation', { error, job });
      failGeneration(
        error instanceof Error ? error.message : 'Generation finished but the draft could not be loaded.',
      );
    } finally {
      finishingJobRef.current = false;
    }
  };

  const handleJobUpdate = (job: GenerationJobRecord) => {
    setGenerationProgress(job.progress);
    setGenerationStageLabel(formatGenerationStage(job.stage));

    if (isJobStale(job)) {
      failGeneration('Generation timed out. Please try again.');
      return;
    }

    if (job.status === 'failed') {
      failGeneration(job.errorMessage ?? 'Generation failed. Please try again.');
      return;
    }

    if (job.status === 'succeeded') {
      void finishSucceededJob(job);
    }
  };

  const watchJob = (jobId: string) => {
    stopJobSubscription();
    setActiveJobId(jobId);
    setGenerationState('generating');
    finishingJobRef.current = false;
    unsubscribeJobRef.current = subscribeJob(jobId, { onUpdate: handleJobUpdate });
  };

  useEffect(() => {
    let cancelled = false;

    void (async () => {
      const jobs = await fetchActiveJobs();
      if (cancelled || jobs.length === 0) {
        return;
      }

      const job = jobs[0];
      if (isJobStale(job)) {
        return;
      }

      setGenerationProgress(job.progress);
      setGenerationStageLabel(formatGenerationStage(job.stage));
      watchJob(job.id);
    })();

    return () => {
      cancelled = true;
      stopJobSubscription();
      window.clearTimeout(generationTimeoutRef.current);
      window.clearTimeout(errorTimeoutRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- resume once on mount
  }, []);

  const languageLabel =
    languageOptions.find((option) => option.id === languageId)?.label ?? 'English';

  const languageDropdownOptions = useMemo(
    () => languageOptions.map((option) => ({ label: option.label, value: option.id })),
    [],
  );

  useEffect(() => {
    let cancelled = false;
    const handle = window.setTimeout(() => {
      void (async () => {
        setTemplatesLoading(true);
        setTemplatesError(null);
        setTemplatesPage(1);
        try {
          const result = await fetchPlazaTemplates({
            query: plazaSearchQuery,
            type: typeFilter,
            page: 1,
          });
          if (!cancelled) {
            setPlazaTemplates(result.items);
            setTemplatesHasMore(result.hasMore);
            setTemplatesPage(1);
          }
        } catch (error) {
          if (!cancelled) {
            setPlazaTemplates([]);
            setTemplatesHasMore(false);
            setTemplatesError(
              error instanceof Error ? error.message : 'Could not load templates.',
            );
          }
        } finally {
          if (!cancelled) {
            setTemplatesLoading(false);
          }
        }
      })();
    }, 200);

    return () => {
      cancelled = true;
      window.clearTimeout(handle);
    };
  }, [plazaSearchQuery, typeFilter]);

  useEffect(() => {
    const node = gallerySectionRef.current;
    if (!node) {
      return;
    }
    const observer = new ResizeObserver(([entry]) => {
      setGalleryWidth(entry.contentRect.width);
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const sentinel = loadMoreRef.current;
    if (!sentinel || !templatesHasMore || templatesLoading) {
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) {
          return;
        }
        if (templatesLoadingMoreRef.current) {
          return;
        }
        templatesLoadingMoreRef.current = true;
        setTemplatesLoadingMore(true);
        setTemplatesError(null);
        void (async () => {
          try {
            const nextPage = templatesPage + 1;
            const result = await fetchPlazaTemplates({
              query: plazaSearchQuery,
              type: typeFilter,
              page: nextPage,
            });
            setPlazaTemplates((current) => {
              const seen = new Set(current.map((item) => item.id));
              const appended = result.items.filter((item) => !seen.has(item.id));
              return [...current, ...appended];
            });
            setTemplatesPage(nextPage);
            setTemplatesHasMore(result.hasMore);
          } catch (error) {
            setTemplatesError(
              error instanceof Error ? error.message : 'Could not load more templates.',
            );
          } finally {
            templatesLoadingMoreRef.current = false;
            setTemplatesLoadingMore(false);
          }
        })();
      },
      { rootMargin: '240px 0px' },
    );

    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [plazaSearchQuery, templatesHasMore, templatesLoading, templatesPage, typeFilter]);

  const justifiedRows = useMemo(() => {
    const items = plazaTemplates.map((template) => ({
      id: template.id,
      aspectRatio: clampAspectRatio(aspectById[template.id] ?? template.aspectRatio),
    }));
    return layoutJustifiedRows(items, galleryWidth, {
      gap: 10,
      targetRowHeight: 220,
    }).rows;
  }, [aspectById, galleryWidth, plazaTemplates]);

  const templateById = useMemo(() => {
    const map = new Map<string, PlazaTemplateCard>();
    for (const template of plazaTemplates) {
      map.set(template.id, template);
    }
    return map;
  }, [plazaTemplates]);

  const toggleDropdown = (key: DropdownKey) => {
    setOpenDropdown((current) => (current === key ? null : key));
  };

  const closeDropdown = () => setOpenDropdown(null);

  const resizeTextarea = () => {
    const textarea = textareaRef.current;
    if (!textarea) {
      return;
    }
    textarea.style.height = 'auto';
    textarea.style.height = `${Math.min(textarea.scrollHeight, 132)}px`;
  };

  const clearFeedback = () => {
    if (generationState === 'generating' || activeJobId) {
      return;
    }
    if (generationState !== 'idle') {
      setGenerationState('idle');
    }
    setGeneratedDraft(null);
    setGenerationProgress(0);
  };

  const handleAddFilesClick = () => {
    if (attachments.length >= MAX_ATTACHMENTS) {
      return;
    }
    fileInputRef.current?.click();
  };

  const handleFilesSelected = (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = event.target.files;
    if (!files || files.length === 0) {
      return;
    }

    const remainingSlots = MAX_ATTACHMENTS - attachments.length;
    const selectedFiles = Array.from(files).slice(0, remainingSlots);
    const unsupported = selectedFiles.find((file) => !isMvpSupportedFileName(file.name));

    if (unsupported) {
      setGenerationState('error');
      setErrorMessage(
        `${unsupported.name} is not supported in MVP. Use CSV, TSV, XLSX, JSON, TXT, Markdown, or Word (.docx).`,
      );
      window.clearTimeout(errorTimeoutRef.current);
      errorTimeoutRef.current = window.setTimeout(() => setGenerationState('idle'), 3200);
      event.target.value = '';
      return;
    }

    const nextAttachments = selectedFiles.map((file) => {
      attachmentSeedRef.current += 1;
      const attachment = createAttachment(file.name, attachmentSeedRef.current);
      return { attachment, file };
    });

    setAttachments((current) => [...current, ...nextAttachments.map((entry) => entry.attachment)]);
    setAttachmentFiles((current) => {
      const next = { ...current };
      for (const entry of nextAttachments) {
        next[entry.attachment.id] = entry.file;
      }
      return next;
    });
    clearFeedback();
    event.target.value = '';
  };

  const removeAttachment = (id: string) => {
    setAttachments((current) => current.filter((attachment) => attachment.id !== id));
    setAttachmentFiles((current) => {
      const next = { ...current };
      delete next[id];
      return next;
    });
  };

  const handleGenerate = async () => {
    if (!prompt.trim() && attachments.length === 0) {
      setGenerationState('error');
      setErrorMessage('Add a prompt or upload a file to generate a draft.');
      window.clearTimeout(errorTimeoutRef.current);
      errorTimeoutRef.current = window.setTimeout(() => setGenerationState('idle'), 2600);
      return;
    }

    if (!artboardSize) {
      setGenerationState('error');
      setErrorMessage('Select a layout before generating.');
      window.clearTimeout(errorTimeoutRef.current);
      errorTimeoutRef.current = window.setTimeout(() => setGenerationState('idle'), 2600);
      return;
    }

    if (!selectedBrand || !brandSelection) {
      setGenerationState('error');
      setErrorMessage('Select a brand before generating.');
      window.clearTimeout(errorTimeoutRef.current);
      errorTimeoutRef.current = window.setTimeout(() => setGenerationState('idle'), 2600);
      return;
    }

    if (generationState === 'generating' || activeJobId) {
      return;
    }

    setGenerationState('generating');
    setGeneratedDraft(null);
    setGenerationProgress(0);
    setGenerationStageLabel('Queued…');
    setErrorMessage('');

    try {
      const rawFiles = attachments
        .map((attachment) => attachmentFiles[attachment.id])
        .filter((file): file is File => Boolean(file));
      const files = await prepareFilesForUpload(rawFiles);

      const { jobId, projectId } = await startGeneration(
        buildGenerateFormData({
          prompt,
          languageId,
          languageLabel,
          pageCount,
          aspectRatio: nearestSupportedAspectRatio(artboardSize.width, artboardSize.height),
          artboard: artboardSize,
          brandId: brandSelection.id,
          brandKind: brandSelection.kind,
          styleId: brandSelection.kind === 'preset' ? selectedBrand.id : undefined,
          brand: brandPromptPayload(selectedBrand),
          files,
        }),
      );

      onGenerationStarted?.(projectId);
      watchJob(jobId);
    } catch (error) {
      console.error('[CreatePage] Failed to enqueue AI draft', {
        error,
        prompt,
        pageCount,
        artboardSize,
        brandSelection,
        languageId,
        attachmentNames: attachments.map((attachment) => attachment.name),
      });
      failGeneration(
        isGenerationError(error)
          ? error.message
          : error instanceof Error
            ? error.message
            : 'Generation failed. Check your connection and try again.',
      );
    }
  };

  const handleGenerateKeyDown = (event: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
      event.preventDefault();
      handleGenerate();
    }
  };

  const composerSummary = {
    artboard: artboardSize ?? undefined,
    languageLabel,
    pageCount,
    prompt,
  };

  const handleOpenBlankCanvas = () => {
    const blankArtboard = artboardSize ?? DEFAULT_ARTBOARD;
    onCreateProject(
      withBrandSelection(buildBlankProject(blankArtboard), brandSelection),
      createBlankCanvasDocument(blankArtboard),
    );
  };

  const handlePresetSelect = (preset: ArtboardPreset) => {
    const resolved = resolvePresetSize(preset, DEFAULT_DPI);
    setArtboardSize({ width: resolved.width, height: resolved.height });
  };

  const handleOpenAiDraft = () => {
    if (generatedDraft) {
      onCreateProject(
        withBrandSelection(generatedDraft.project, brandSelection),
        generatedDraft.canvasDocument,
      );
      return;
    }

    onCreateProject(withBrandSelection(buildProjectFromPrompt(composerSummary), brandSelection));
  };

  const applyLikeState = (
    templateId: string,
    likeCount: number,
    likedByMe: boolean,
  ) => {
    setPlazaTemplates((current) =>
      current.map((item) =>
        item.id === templateId ? { ...item, likeCount, likedByMe } : item,
      ),
    );
    setPreviewTemplate((current) =>
      current?.id === templateId ? { ...current, likeCount, likedByMe } : current,
    );
  };

  const handleToggleLike = (template: PlazaTemplateCard) => {
    if (likeBusyId === template.id) {
      return;
    }

    const previous = {
      likeCount: template.likeCount,
      likedByMe: template.likedByMe,
    };
    const likedByMe = !template.likedByMe;
    const likeCount = Math.max(0, template.likeCount + (likedByMe ? 1 : -1));

    // Optimistic UI first; reconcile with server count when the request finishes.
    applyLikeState(template.id, likeCount, likedByMe);
    setLikeBusyId(template.id);

    void togglePlazaTemplateLike(template.id)
      .then((result) => {
        applyLikeState(template.id, result.likeCount, result.likedByMe);
      })
      .catch((error) => {
        applyLikeState(template.id, previous.likeCount, previous.likedByMe);
        setTemplatesError(
          error instanceof Error ? error.message : 'Could not update like.',
        );
      })
      .finally(() => {
        setLikeBusyId((current) => (current === template.id ? null : current));
      });
  };

  const handleUseTemplate = async (
    template: PlazaTemplateCard,
    preloaded?: PlazaTemplateDocumentPayload,
  ) => {
    if (templateBusyId) {
      return;
    }
    setTemplateBusyId(template.id);
    setTemplatesError(null);
    try {
      const payload = preloaded ?? (await fetchPlazaTemplateDocument(template.id));
      const project = buildProjectFromPlazaTemplate({
        accent: payload.accent,
        name: payload.name,
        pageCount: payload.pageCount,
        thumbnail: payload.thumbnail,
        type: payload.type,
      });
      setPreviewTemplate(null);
      onCreateProject(withBrandSelection(project, brandSelection), payload.document);
    } catch (error) {
      setTemplatesError(
        error instanceof Error ? error.message : 'Could not open this template.',
      );
    } finally {
      setTemplateBusyId(null);
    }
  };

  const generatedPageCount = generatedDraft?.canvasDocument.slides.length ?? 0;

  return (
    <div className={styles.page}>
      <input
        accept={MVP_FILE_ACCEPT}
        aria-hidden="true"
        className={styles.hiddenInput}
        multiple
        onChange={handleFilesSelected}
        ref={fileInputRef}
        tabIndex={-1}
        type="file"
      />

      <AppTopbar
        activeItem="compose"
        onGoHome={onBack}
        onOpenCharts={onOpenCharts}
        onOpenCompose={closeDropdown}
        onOpenProjects={onOpenProjects ?? onBack}
        user={user}
      />

      <main className={styles.content}>
        <section className={styles.hero}>
          <h1>Compose a data story</h1>
          <p>Attach metrics, describe the story — AI builds the canvas.</p>
        </section>

        <section className={styles.composer}>
          <div className={styles.composerRow}>
            {attachments.length > 0 ? (
              <div className={styles.attachments}>
                {attachments.map((attachment) => (
                  <AttachmentChip
                    attachment={attachment}
                    key={attachment.id}
                    onRemove={() => removeAttachment(attachment.id)}
                  />
                ))}
              </div>
            ) : null}

            <button
              aria-label="Attach a file"
              className={styles.addAttachment}
              disabled={attachments.length >= MAX_ATTACHMENTS}
              onClick={handleAddFilesClick}
              title={
                attachments.length >= MAX_ATTACHMENTS
                  ? `Up to ${MAX_ATTACHMENTS} files`
                  : 'Attach a file'
              }
              type="button"
            >
              <Paperclip size={18} />
            </button>

            <textarea
              className={styles.promptInput}
              onChange={(event) => {
                setPrompt(event.target.value);
                resizeTextarea();
                clearFeedback();
              }}
              onKeyDown={handleGenerateKeyDown}
              placeholder="Describe the data story you want to create — audience, tone, key numbers..."
              ref={textareaRef}
              rows={1}
              value={prompt}
            />

            <button
              className={styles.generateButton}
              disabled={generationState === 'generating'}
              onClick={handleGenerate}
              type="button"
            >
              {generationState === 'generating' ? (
                <>
                  <Loader2 className={styles.spin} size={16} />
                  Generating…
                </>
              ) : (
                <>
                  <Sparkles size={16} />
                  Generate
                </>
              )}
            </button>
          </div>

          {generationState === 'generating' ? (
            <div className={styles.feedbackProgress} role="status" aria-live="polite">
              <div className={styles.progressMeta}>
                <span>
                  <Loader2 className={styles.spin} size={14} />
                  {generationStageLabel}
                </span>
                <strong>{generationProgress}%</strong>
              </div>
              <div className={styles.progressTrack}>
                <span style={{ width: `${generationProgress}%` }} />
              </div>
              <p className={styles.progressHint}>
                You can leave this page — progress continues in Projects.
              </p>
            </div>
          ) : null}

          {generationState === 'error' ? (
            <p className={styles.feedbackError} role="alert">
              <AlertCircle size={14} />
              {errorMessage}
            </p>
          ) : null}

          {generationState === 'ready' ? (
            <div className={styles.feedbackReady} role="status">
              <span>
                <Check size={14} />
                Successfully generated {generatedPageCount}{' '}
                {generatedPageCount === 1 ? 'page' : 'pages'}. Click to open the canvas to edit or
                export.
              </span>
              <button onClick={handleOpenAiDraft} type="button">
                Open in canvas
                <ArrowRight size={13} />
              </button>
            </div>
          ) : null}

          <div className={styles.optionsRow}>
            <div className={styles.optionsGroup}>
              <ArtboardPresetCascader
                artboardSize={artboardSize}
                dpi={DEFAULT_DPI}
                groups={ARTBOARD_PRESET_GROUPS}
                onSelect={handlePresetSelect}
                placeholder="Layout"
                variant="composer"
              />
              <OptionDropdown
                ariaLabel="Page count"
                icon={FileStack}
                isOpen={openDropdown === 'pageCount'}
                onChange={setPageCount}
                onClose={closeDropdown}
                onToggle={() => toggleDropdown('pageCount')}
                options={pageCountOptions}
                value={pageCount}
              />
              <BrandPicker
                customBrands={customBrands}
                onChange={setBrandSelection}
                presets={brandPresets}
                value={brandSelection}
              />
              <OptionDropdown
                ariaLabel="Output language"
                icon={Globe}
                isOpen={openDropdown === 'language'}
                onChange={setLanguageId}
                onClose={closeDropdown}
                onToggle={() => toggleDropdown('language')}
                options={languageDropdownOptions}
                value={languageId}
              />
            </div>
            <button
              className={styles.blankCanvasButton}
              onClick={handleOpenBlankCanvas}
              type="button"
            >
              + New Blank Page
            </button>
          </div>
        </section>

        <section className={galleryStyles.block}>
          <div className={galleryStyles.toolbar}>
            <h2>Templates</h2>
            <div className={galleryStyles.headerControls}>
              <div aria-label="Template type" className={galleryStyles.typeFilters} role="group">
                {PLAZA_TYPE_FILTER_OPTIONS.map((option) => (
                  <button
                    className={typeFilter === option.value ? galleryStyles.typeActive : undefined}
                    key={option.value}
                    onClick={() => setTypeFilter(option.value)}
                    type="button"
                  >
                    {option.label}
                  </button>
                ))}
              </div>
              <label className={galleryStyles.searchBox}>
                <Search size={16} />
                <input
                  aria-label="Search templates"
                  onChange={(event) => setSearchQuery(event.target.value)}
                  placeholder="Search name or author"
                  value={searchQuery}
                />
              </label>
            </div>
          </div>

          <div className={galleryStyles.section} ref={gallerySectionRef}>
            {templatesError ? (
              <div className={galleryStyles.emptyState}>
                <strong>Could not load templates</strong>
                <span>{templatesError}</span>
              </div>
            ) : null}

            {templatesLoading ? (
              <div className={galleryStyles.emptyState}>
                <strong>Loading templates…</strong>
                <span>Loading template gallery…</span>
              </div>
            ) : plazaTemplates.length > 0 ? (
              <>
                <div className={galleryStyles.justified}>
                  {justifiedRows.map((row, rowIndex) => (
                    <div className={galleryStyles.justifiedRow} key={`row-${rowIndex}`}>
                      {row.items.map((placement) => {
                        const template = templateById.get(placement.id);
                        if (!template) {
                          return null;
                        }
                        return (
                          <TemplateCard
                            height={placement.height}
                            key={template.id}
                            likeBusy={likeBusyId === template.id}
                            onAspectRatio={(templateId, aspectRatio) => {
                              setAspectById((current) => {
                                const next = clampAspectRatio(aspectRatio);
                                if (
                                  current[templateId] &&
                                  Math.abs(current[templateId] - next) < 0.01
                                ) {
                                  return current;
                                }
                                return { ...current, [templateId]: next };
                              });
                            }}
                            onOpen={setPreviewTemplate}
                            onToggleLike={handleToggleLike}
                            template={template}
                            width={placement.width}
                          />
                        );
                      })}
                    </div>
                  ))}
                </div>
                <div className={galleryStyles.loadMoreSentinel} ref={loadMoreRef} />
                {templatesLoadingMore ? (
                  <p className={galleryStyles.loadMoreStatus}>Loading more…</p>
                ) : null}
              </>
            ) : !templatesError ? (
              <div className={galleryStyles.emptyState}>
                <strong>
                  {plazaSearchQuery
                    ? `No templates match “${plazaSearchQuery}”`
                    : 'No templates yet'}
                </strong>
                {plazaSearchQuery ? (
                  <span>Try a different keyword or clear your search.</span>
                ) : null}
              </div>
            ) : null}
          </div>
        </section>


      </main>

      {previewTemplate ? (
        <TemplatePreviewModal
          busy={templateBusyId === previewTemplate.id}
          likeBusy={likeBusyId === previewTemplate.id}
          onClose={() => setPreviewTemplate(null)}
          onToggleLike={handleToggleLike}
          onUse={(next, payload) => {
            void handleUseTemplate(next, payload);
          }}
          template={previewTemplate}
        />
      ) : null}
    </div>
  );
}
