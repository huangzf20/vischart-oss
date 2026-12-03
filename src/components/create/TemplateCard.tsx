import { Heart } from 'lucide-react';
import { PROJECT_TYPE_LABELS } from '../../lib/projectCatalog';
import type { PlazaTemplateCard } from '../../lib/plazaTemplatesClient';
import { TemplateArt } from './TemplateArt';
import styles from './TemplateGallery.module.css';

type TemplateCardProps = {
  height: number;
  likeBusy?: boolean;
  onOpen: (template: PlazaTemplateCard) => void;
  onToggleLike: (template: PlazaTemplateCard) => void;
  onAspectRatio?: (templateId: string, aspectRatio: number) => void;
  template: PlazaTemplateCard;
  width: number;
};

/**
 * Justified-gallery card: click opens preview; hover shows type, like, title/author.
 * Author: Mike
 */

export function TemplateCard({
  height,
  likeBusy = false,
  onAspectRatio,
  onOpen,
  onToggleLike,
  template,
  width,
}: TemplateCardProps) {
  const typeLabel = PROJECT_TYPE_LABELS[template.projectType] ?? template.tag;

  return (
    <div
      aria-label={`Preview ${template.title}`}
      className={styles.card}
      onClick={() => onOpen(template)}
      onKeyDown={(event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          onOpen(template);
        }
      }}
      role="button"
      style={{ width: `${width}px`, height: `${height}px` }}
      tabIndex={0}
    >
      <div className={styles.thumb}>
        {template.previewUrl ? (
          <img
            alt=""
            className={styles.previewImage}
            draggable={false}
            onLoad={(event) => {
              const img = event.currentTarget;
              if (img.naturalWidth > 0 && img.naturalHeight > 0) {
                onAspectRatio?.(template.id, img.naturalWidth / img.naturalHeight);
              }
            }}
            src={template.previewUrl}
          />
        ) : (
          <TemplateArt template={template} />
        )}

        <span className={styles.typeBadge}>{typeLabel}</span>

        <button
          aria-label={template.likedByMe ? 'Unlike template' : 'Like template'}
          aria-pressed={template.likedByMe}
          className={`${styles.likeButton}${template.likedByMe ? ` ${styles.likeButtonActive}` : ''}`}
          aria-busy={likeBusy || undefined}
          onClick={(event) => {
            event.preventDefault();
            event.stopPropagation();
            if (likeBusy) {
              return;
            }
            onToggleLike(template);
          }}
          type="button"
        >
          <Heart
            aria-hidden="true"
            fill={template.likedByMe ? 'currentColor' : 'none'}
            size={14}
          />
          <span>{template.likeCount}</span>
        </button>

        <div className={styles.hoverMeta}>
          <strong>{template.title}</strong>
          <span>{template.authorName}</span>
        </div>
      </div>
    </div>
  );
}
