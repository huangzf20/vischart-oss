import { ChevronDown, FileImage, Presentation } from 'lucide-react';
import { useState } from 'react';
import {
  getExportExtension,
  resolveExportQuality,
  supportsTransparentBackground,
  type ExportBackground,
  type ExportFormat,
  type ExportQuality,
  type ExportRequest,
} from '../../lib/canvasExport';
import styles from './DownloadDialog.module.css';

type DownloadDialogProps = {
  isExporting?: boolean;
  onClose: () => void;
  onExport: (request: ExportRequest) => Promise<void>;
};

const qualityOptions: Array<{ label: string; value: ExportQuality }> = [
  { label: 'Normal', value: 'normal' },
  { label: 'High', value: 'high' },
  { label: 'Quality', value: 'quality' },
];

const formatOptions: Array<{
  format: ExportFormat;
  icon: typeof FileImage;
  label: string;
}> = [
  { format: 'png', icon: FileImage, label: 'PNG' },
  { format: 'jpeg', icon: FileImage, label: 'JPEG' },
  { format: 'pptx', icon: Presentation, label: 'PPT' },
];

export function DownloadDialog({
  isExporting = false,
  onClose,
  onExport,
}: DownloadDialogProps) {
  const [format, setFormat] = useState<ExportFormat>('png');
  const [background, setBackground] = useState<ExportBackground>('transparent');
  const [quality, setQuality] = useState<ExportQuality>('high');
  const [formatMenuOpen, setFormatMenuOpen] = useState(false);

  const currentFormat = formatOptions.find((option) => option.format === format) ?? formatOptions[0];
  const FormatIcon = currentFormat.icon;
  const canChooseBackground = supportsTransparentBackground(format);

  const toggleFormatMenu = () => {
    setFormatMenuOpen((open) => !open);
  };

  const handleExport = async () => {
    await onExport({
      background: canChooseBackground && background === 'transparent' ? 'transparent' : 'opaque',
      format,
      scale: resolveExportQuality(quality),
    });
  };

  return (
    <section
      aria-labelledby="download-menu-title"
      className={styles.menu}
      role="dialog"
      aria-modal="false"
    >
      <header className={styles.header}>
        <h2 id="download-menu-title">Download</h2>
        <button aria-label="Close download menu" className={styles.close} onClick={onClose} type="button">
          ×
        </button>
      </header>

      <div className={styles.body}>
        <p className={styles.fieldLabel}>File type</p>
        <div
          className={
            canChooseBackground ? styles.selectRow : `${styles.selectRow} ${styles.selectRowFull}`
          }
        >
          <div className={styles.selectWrap}>
            <button
              aria-expanded={formatMenuOpen}
              aria-haspopup="listbox"
              className={styles.select}
              onClick={toggleFormatMenu}
              type="button"
            >
              <FormatIcon aria-hidden="true" size={14} />
              <span>{currentFormat.label}</span>
              <ChevronDown aria-hidden="true" size={14} />
            </button>
            {formatMenuOpen ? (
              <ul className={styles.optionMenu} role="listbox">
                {formatOptions.map((option) => {
                  const OptionIcon = option.icon;
                  return (
                    <li key={option.format}>
                      <button
                        className={option.format === format ? styles.optionActive : undefined}
                        onClick={() => {
                          setFormat(option.format);
                          setFormatMenuOpen(false);
                          setBackground(
                            supportsTransparentBackground(option.format)
                              ? 'transparent'
                              : 'opaque',
                          );
                        }}
                        role="option"
                        aria-selected={option.format === format}
                        type="button"
                      >
                        <OptionIcon aria-hidden="true" size={14} />
                        {option.label}
                      </button>
                    </li>
                  );
                })}
              </ul>
            ) : null}
          </div>

          {canChooseBackground ? (
            <label className={styles.transparentRow}>
              <span id="transparent-export-label">Transparent</span>
              <input
                aria-labelledby="transparent-export-label"
                checked={background === 'transparent'}
                onChange={(event) =>
                  setBackground(event.target.checked ? 'transparent' : 'opaque')
                }
                type="checkbox"
              />
            </label>
          ) : null}
        </div>

        {format !== 'pptx' ? (
          <>
            <p className={styles.fieldLabel}>Quality</p>
            <div aria-label="Export quality" className={styles.qualityRow} role="group">
              {qualityOptions.map((option) => (
                <button
                  className={option.value === quality ? styles.qualityActive : undefined}
                  key={option.value}
                  onClick={() => setQuality(option.value)}
                  type="button"
                >
                  {option.label}
                </button>
              ))}
            </div>
          </>
        ) : (
          <p className={styles.pptHint}>
            PPT exports editable text and images. Charts are embedded as high-resolution snapshots.
          </p>
        )}
      </div>

      <button
        aria-label={`Download ${currentFormat.label} file`}
        className={styles.confirm}
        disabled={isExporting}
        onClick={() => {
          void handleExport();
        }}
        type="button"
      >
        {isExporting ? 'Exporting…' : `Download ${getExportExtension(format).toUpperCase()}`}
      </button>
    </section>
  );
}
