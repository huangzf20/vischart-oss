import { FileSpreadsheet, FileText, Image as ImageIcon, Paperclip, X } from 'lucide-react';
import type { AttachmentKind, ComposerAttachment } from '../../lib/attachments';
import styles from '../../pages/CreatePage.module.css';

const iconByKind = {
  file: Paperclip,
  image: ImageIcon,
  json: FileText,
  markdown: FileText,
  pdf: FileText,
  spreadsheet: FileSpreadsheet,
  text: FileText,
  word: FileText,
} as const;

const paletteByKind: Record<AttachmentKind, { bg: string; fg: string }> = {
  file: { bg: '#f1f3f4', fg: '#5f6368' },
  image: { bg: '#e8f0fe', fg: '#1a73e8' },
  json: { bg: '#fff4e5', fg: '#b06000' },
  markdown: { bg: '#eef2ff', fg: '#4f46e5' },
  pdf: { bg: '#fdecec', fg: '#c5221f' },
  spreadsheet: { bg: '#e6f4ea', fg: '#1e8e3e' },
  text: { bg: '#f1f3f4', fg: '#475569' },
  word: { bg: '#e8f0fe', fg: '#185abc' },
};

type AttachmentChipProps = {
  attachment: ComposerAttachment;
  onRemove: () => void;
};

export function AttachmentChip({ attachment, onRemove }: AttachmentChipProps) {
  const Icon = iconByKind[attachment.kind];
  const palette = paletteByKind[attachment.kind];

  return (
    <div
      className={styles.attachmentChip}
      style={{ '--chip-bg': palette.bg, '--chip-fg': palette.fg } as React.CSSProperties}
      title={attachment.name}
    >
      <Icon size={16} />
      <button
        aria-label={`Remove ${attachment.name}`}
        className={styles.attachmentRemove}
        onClick={onRemove}
        type="button"
      >
        <X size={14} />
      </button>
    </div>
  );
}
