import { Copy, Loader2, RefreshCw, Trash2 } from 'lucide-react';
import type { WorkspaceProject } from '../../lib/projectCatalog';
import { ThumbnailContent } from './ThumbnailContent';

type ProjectCardProps = {
  busy?: boolean;
  onCopy?: () => void;
  onDelete: () => void;
  onOpen: () => void;
  onRegenerate?: () => void;
  progressLabel?: string;
  project: WorkspaceProject;
};

export function ProjectCard({
  busy = false,
  onCopy,
  onDelete,
  onOpen,
  onRegenerate,
  progressLabel,
  project,
}: ProjectCardProps) {
  const isGenerating = project.status === 'generating';
  const isFailed = project.status === 'failed';
  const canRegenerate = isFailed && Boolean(onRegenerate);
  const canOpen = !isGenerating && !isFailed;
  const canActivate = canOpen || canRegenerate;
  const pageLabel = `${project.pageCount} ${project.pageCount === 1 ? 'page' : 'pages'}`;
  const originLabel = project.source === 'ai' ? 'AI' : 'Manual';
  const failureReason = project.generationError?.trim() || 'Generation failed.';

  const activate = () => {
    if (canRegenerate) {
      onRegenerate?.();
      return;
    }
    if (canOpen) {
      onOpen();
    }
  };

  return (
    <article
      aria-disabled={!canActivate}
      aria-label={
        isGenerating
          ? `${project.name} generating`
          : isFailed
            ? `${project.name} failed: ${failureReason}`
            : `Open ${project.name}`
      }
      className={`project-card${isGenerating ? ' is-generating' : ''}${isFailed ? ' is-failed' : ''}${canRegenerate ? ' is-retryable' : ''}`}
      onClick={() => {
        if (canActivate) {
          activate();
        }
      }}
      onKeyDown={(event) => {
        if (!canActivate) {
          return;
        }
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          activate();
        }
      }}
      role="button"
      tabIndex={canActivate ? 0 : -1}
    >
      <div
        className={`project-thumb ${project.thumbnail}`}
        style={{ '--accent': project.accent } as React.CSSProperties}
      >
        <span
          className={`project-origin-badge${project.source === 'ai' ? ' is-ai' : ' is-manual'}`}
        >
          {originLabel}
        </span>
        {project.previewUrl ? (
          <img
            alt=""
            className="project-preview-image"
            draggable={false}
            src={project.previewUrl}
          />
        ) : (
          <ThumbnailContent project={project} />
        )}
        {isGenerating ? (
          <div className="project-progress-overlay">
            <Loader2 className="spin" size={18} />
            <strong>{project.generationProgress ?? 0}%</strong>
            <span>{progressLabel ?? 'Generating…'}</span>
          </div>
        ) : null}
        {isFailed ? (
          <div className="project-progress-overlay is-failed">
            <strong>Failed</strong>
            <span>{failureReason}</span>
          </div>
        ) : null}
        <div className="project-meta">
          <div className="project-meta-text">
            <strong>{project.name}</strong>
            <small>
              {pageLabel} · {project.editedAt}
            </small>
          </div>
          <div className="project-actions">
            {canRegenerate ? (
              <button
                aria-label={`Regenerate ${project.name}`}
                disabled={busy}
                onClick={(event) => {
                  event.stopPropagation();
                  onRegenerate?.();
                }}
                type="button"
              >
                <RefreshCw size={15} />
              </button>
            ) : null}
            {!isFailed && onCopy ? (
              <button
                aria-label={`Copy ${project.name}`}
                disabled={busy}
                onClick={(event) => {
                  event.stopPropagation();
                  onCopy();
                }}
                type="button"
              >
                <Copy size={15} />
              </button>
            ) : null}
            <button
              aria-label={`Delete ${project.name}`}
              disabled={busy}
              onClick={(event) => {
                event.stopPropagation();
                onDelete();
              }}
              type="button"
            >
              <Trash2 size={15} />
            </button>
          </div>
        </div>
      </div>
    </article>
  );
}
