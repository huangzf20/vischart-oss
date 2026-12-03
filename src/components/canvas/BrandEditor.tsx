import { Ban, Check, ChevronDown, FileType2, ImageUp, Trash2, Upload, X } from 'lucide-react';
import { useRef, useState } from 'react';
import { useBrandFonts } from '../../hooks/useCanvasFonts';
import {
  appendUniqueBrandColors,
  brandGuidelinesToText,
  normalizeBrandChartFonts,
  replaceBrandFont,
  type BrandChartFontRole,
  type BrandFont,
  type ResolvedBrand,
} from '../../lib/brandModel';
import {
  addPlatformBrandFont,
  removeBrandFont,
  uploadBrandFontFace,
  type BrandDraft,
} from '../../lib/brandStore';
import { canvasFontOptions, defaultCanvasFontFamily, isCanvasSystemFont } from '../../lib/fonts';
import { extractFontFace } from '../../lib/googleFonts';
import { extractDominantColorsFromImage } from '../../lib/imageDominantColors';
import { BrandPickerColorsProvider } from './brandPickerColors';
import { ColorPickerPopover } from './ColorPickerPopover';
import { FontFamilyPicker } from './FontFamilyPicker';
import styles from './BrandEditor.module.css';

const NO_BRAND_COLORS: string[] = [];

const FONT_WEIGHTS = [300, 400, 500, 600, 700, 800, 900];

const GUIDELINES_PLACEHOLDER = [
  'Describe the brand so AI can follow it. For example:',
  'Industry: B2B fintech reporting',
  'Target audience: finance teams at mid-size companies',
  'Values: trustworthy, precise, never overstated',
  'Style: clean geometric layouts, generous whitespace, no stock photos',
].join('\n');

type SectionId = 'chart' | 'colors' | 'fonts' | 'guidelines';
type ColorTarget = 'brandColors' | 'chartExtensionColors';

type BrandEditorProps = {
  brand: ResolvedBrand;
  busy: boolean;
  draft: BrandDraft;
  onDraftChange: (updater: (current: BrandDraft) => BrandDraft) => void;
  /** Keep the Fonts list in sync before/without waiting on a full brand reload. */
  onFontsChange: (fonts: BrandFont[]) => void;
  runTask: (task: () => Promise<void>) => Promise<void>;
};

function formatBytes(bytes: number): string {
  return bytes >= 1024 * 1024
    ? `${(bytes / (1024 * 1024)).toFixed(1)} MB`
    : `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

/** System stacks have no quoted family, so match the catalog before parsing. */
function familyFromFontValue(value: string): string {
  return (
    canvasFontOptions.find((option) => option.value === value)?.face ??
    extractFontFace(value) ??
    'System UI'
  );
}

function Section({
  children,
  onToggle,
  open,
  summary,
  title,
}: {
  children: React.ReactNode;
  onToggle: () => void;
  open: boolean;
  summary: string;
  title: string;
}) {
  return (
    <section className={styles.section}>
      <button
        aria-expanded={open}
        className={styles.sectionHead}
        onClick={onToggle}
        type="button"
      >
        <span className={styles.sectionTitle}>{title}</span>
        <span className={styles.sectionSummary}>{summary}</span>
        <ChevronDown className={open ? styles.chevronOpen : styles.chevron} size={15} />
      </button>
      {open ? <div className={styles.sectionBody}>{children}</div> : null}
    </section>
  );
}

function ColorField({
  colors,
  imageError,
  imageLoading,
  label,
  onAdd,
  onImageUpload,
  onRemove,
  pickerLabel,
  seedColor,
}: {
  colors: string[];
  imageError?: string;
  imageLoading?: boolean;
  label: string;
  onAdd: (colors: string[]) => void;
  onImageUpload: (file: File) => void;
  onRemove: (color: string) => void;
  pickerLabel: string;
  seedColor: string;
}) {
  const imageInputRef = useRef<HTMLInputElement>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickedColor, setPickedColor] = useState(seedColor);
  const pickedColorRef = useRef(seedColor);
  const hasUncommittedColorRef = useRef(false);

  return (
    <div className={styles.field}>
      <span>{label}</span>
      <div className={styles.colorGrid}>
        {colors.map((color) => (
          <span className={styles.colorChip} key={color} style={{ background: color }} title={color}>
            <button
              aria-label={`Remove ${color}`}
              className={styles.colorChipRemove}
              onClick={() => onRemove(color)}
              type="button"
            >
              <X size={10} />
            </button>
          </span>
        ))}
        <ColorPickerPopover
          allowGradient={false}
          label={pickerLabel}
          onChange={(next) => {
            pickedColorRef.current = next;
            hasUncommittedColorRef.current = true;
            setPickedColor(next);
          }}
          onCommit={(color) => {
            hasUncommittedColorRef.current = false;
            onAdd([color]);
          }}
          onOpenChange={(next) => {
            setPickerOpen(next);
            if (!next && hasUncommittedColorRef.current) {
              hasUncommittedColorRef.current = false;
              onAdd([pickedColorRef.current]);
            }
          }}
          open={pickerOpen}
          placeholder
          placeholderIcon="plus"
          triggerClassName={styles.addColorChip}
          value={pickedColor}
        />
        <input
          accept="image/*"
          aria-label={`${label} image`}
          className={styles.hiddenFileInput}
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) {
              onImageUpload(file);
            }
            event.target.value = '';
          }}
          ref={imageInputRef}
          type="file"
        />
        <button
          aria-label="Extract colors from image"
          className={styles.imageColorChip}
          disabled={imageLoading}
          onClick={() => imageInputRef.current?.click()}
          title={imageLoading ? 'Extracting...' : 'From Image'}
          type="button"
        >
          <ImageUp size={14} />
        </button>
      </div>
      {imageError ? <p className={styles.imageError}>{imageError}</p> : null}
    </div>
  );
}

function ColorChoice({
  colors,
  label,
  onChange,
  value,
}: {
  colors: string[];
  label: string;
  onChange: (color: string | null) => void;
  value: string | null;
}) {
  return (
    <div className={styles.field}>
      <span>{label}</span>
      {colors.length === 0 ? (
        <p className={styles.emptyLine}>Add brand colors first.</p>
      ) : (
        <div className={styles.choiceGrid}>
          <button
            aria-label="Not set"
            aria-pressed={value === null}
            className={
              value === null ? `${styles.choiceNone} ${styles.choiceActive}` : styles.choiceNone
            }
            onClick={() => onChange(null)}
            title="Not set"
            type="button"
          >
            <Ban size={13} />
          </button>
          {colors.map((color) => (
            <button
              aria-label={color}
              aria-pressed={value === color}
              className={value === color ? `${styles.choice} ${styles.choiceActive}` : styles.choice}
              key={color}
              onClick={() => onChange(color)}
              style={{ background: color }}
              title={color}
              type="button"
            >
              {value === color ? <Check size={14} /> : null}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function MapColorField({
  label,
  onChange,
  seedColor,
  value,
}: {
  label: string;
  onChange: (color: string | null) => void;
  seedColor: string;
  value: string | null;
}) {
  return (
    <div className={styles.mapColorField}>
      <span>{label}</span>
      <div className={styles.mapColorControl}>
        <ColorPickerPopover
          allowGradient={false}
          compact
          label={label}
          onChange={onChange}
          placeholder={!value}
          triggerClassName={styles.mapColorTrigger}
          value={value ?? seedColor}
        />
        <span className={styles.mapColorValue}>{value ?? 'Not set'}</span>
        {value ? (
          <button
            aria-label={`Clear ${label.toLowerCase()}`}
            className={styles.mapColorClear}
            onClick={() => onChange(null)}
            title="Not set"
            type="button"
          >
            <X size={12} />
          </button>
        ) : null}
      </div>
    </div>
  );
}

const CHART_FONT_FIELDS: ReadonlyArray<{ role: BrandChartFontRole; label: string }> = [
  { role: 'title', label: 'Title' },
  { role: 'valueLabel', label: 'Value labels' },
  { role: 'xAxis', label: 'X axis' },
  { role: 'yAxis', label: 'Y axis' },
  { role: 'legend', label: 'Legend' },
];

function ChartFontField({
  brandFonts,
  fallbackValue,
  label,
  onChange,
  onClear,
  value,
}: {
  brandFonts: BrandFont[];
  fallbackValue: string;
  label: string;
  onChange: (fontFamily: string) => void;
  onClear: () => void;
  value: string | undefined;
}) {
  return (
    <div className={styles.chartFontField}>
      <span>{label}</span>
      <div className={styles.chartFontControl}>
        <FontFamilyPicker
          brandFonts={brandFonts}
          compact
          onChange={onChange}
          value={value ?? fallbackValue}
        />
        {value ? (
          <button
            aria-label={`Clear ${label.toLowerCase()} font`}
            className={styles.mapColorClear}
            onClick={onClear}
            title="Use default font"
            type="button"
          >
            <X size={12} />
          </button>
        ) : null}
      </div>
    </div>
  );
}

export function BrandEditor({
  brand,
  busy,
  draft,
  onDraftChange,
  onFontsChange,
  runTask,
}: BrandEditorProps) {
  const [openSection, setOpenSection] = useState<SectionId | null>('colors');
  const [libraryFontValue, setLibraryFontValue] = useState(() => defaultCanvasFontFamily());
  const [fontFamily, setFontFamily] = useState('');
  const [fontFile, setFontFile] = useState<File | null>(null);
  const [fontWeight, setFontWeight] = useState(400);
  const [fontStyle, setFontStyle] = useState<'italic' | 'normal'>('normal');
  const [fontUploadError, setFontUploadError] = useState('');
  const [extractingColorTarget, setExtractingColorTarget] = useState<ColorTarget | null>(null);
  useBrandFonts(brand.fonts);
  const [imageColorErrors, setImageColorErrors] = useState<
    Partial<Record<ColorTarget, string>>
  >({});
  const fileInputRef = useRef<HTMLInputElement>(null);
  const chartFontFallback =
    brand.fonts.find((font) => font.id === draft.defaultFontId)?.value ??
    defaultCanvasFontFamily();

  const toggleSection = (section: SectionId) =>
    setOpenSection((current) => (current === section ? null : section));

  const addColors = (target: ColorTarget, colors: string[]) =>
    onDraftChange((current) => ({
      ...current,
      [target]: appendUniqueBrandColors(current[target], colors),
    }));

  const removeColor = (target: ColorTarget, color: string) =>
    onDraftChange((current) => ({
      ...current,
      [target]: current[target].filter((item) => item !== color),
      shapeColor:
        target === 'brandColors' && current.shapeColor === color ? null : current.shapeColor,
      textColor: target === 'brandColors' && current.textColor === color ? null : current.textColor,
    }));

  const clearFontFile = () => {
    setFontFile(null);
    setFontUploadError('');
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const setDefaultFontId = (fontId: string) => {
    onDraftChange((current) =>
      current.defaultFontId === fontId ? current : { ...current, defaultFontId: fontId },
    );
  };

  const handleAddLibraryFont = (fontValue: string) => {
    setLibraryFontValue(fontValue);
    const family = familyFromFontValue(fontValue);
    const existing = brand.fonts.find(
      (font) => font.value === fontValue || font.family === family,
    );
    if (existing) {
      setDefaultFontId(existing.id);
      return;
    }
    void runTask(async () => {
      const created = await addPlatformBrandFont({
        brandId: brand.id,
        family,
        source: isCanvasSystemFont(family) ? 'system' : 'google',
        value: fontValue,
      });
      onFontsChange(replaceBrandFont(brand.fonts, created));
      setDefaultFontId(created.id);
    });
  };

  const handleUploadFont = () =>
    runTask(async () => {
      if (!fontFile || !fontFamily.trim()) {
        return;
      }
      setFontUploadError('');
      const family = fontFamily.trim();
      const sameFamily = brand.fonts.find((font) => font.family === family);
      if (sameFamily && sameFamily.source !== 'upload') {
        const message = `"${family}" is already in this brand. Choose a different family name.`;
        setFontUploadError(message);
        throw new Error(message);
      }
      try {
        const created = await uploadBrandFontFace({
          brandId: brand.id,
          existingFont: sameFamily?.source === 'upload' ? sameFamily : undefined,
          family,
          file: fontFile,
          style: fontStyle,
          value: `"${family}", sans-serif`,
          weight: fontWeight,
        });
        onFontsChange(replaceBrandFont(brand.fonts, created));
        clearFontFile();
        setDefaultFontId(created.id);
      } catch (error) {
        setFontUploadError(
          error instanceof Error ? error.message : 'Failed to upload brand font.',
        );
        throw error;
      }
    });

  const handleRemoveFont = (font: BrandFont) =>
    runTask(async () => {
      await removeBrandFont(font.id);
      onFontsChange(brand.fonts.filter((item) => item.id !== font.id));
      onDraftChange((current) =>
        current.defaultFontId === font.id ? { ...current, defaultFontId: null } : current,
      );
    });

  const handleImageColorUpload = async (file: File, target: ColorTarget) => {
    setExtractingColorTarget(target);
    setImageColorErrors((current) => ({ ...current, [target]: '' }));
    try {
      const colors = await extractDominantColorsFromImage(file, 5);
      if (colors.length === 0) {
        setImageColorErrors((current) => ({
          ...current,
          [target]: 'No non-white colors found in this image.',
        }));
        return;
      }
      addColors(target, colors);
    } catch (error) {
      setImageColorErrors((current) => ({
        ...current,
        [target]:
          error instanceof Error ? error.message : 'Could not extract colors from this image.',
      }));
    } finally {
      setExtractingColorTarget(null);
    }
  };

  const guidelinesText = brandGuidelinesToText(draft.guidelines);

  return (
    // Editing a brand: the picker must not echo the active brand's own colors back.
    <BrandPickerColorsProvider value={NO_BRAND_COLORS}>
    <div className={styles.editor}>
      <Section
        onToggle={() => toggleSection('guidelines')}
        open={openSection === 'guidelines'}
        summary={guidelinesText ? 'Set' : 'Empty'}
        title="Guidelines"
      >
        <textarea
          aria-label="Guidelines"
          className={styles.guidelines}
          onChange={(event) =>
            onDraftChange((current) => ({
              ...current,
              guidelines: { notes: event.target.value },
            }))
          }
          placeholder={GUIDELINES_PLACEHOLDER}
          rows={8}
          value={guidelinesText}
        />
      </Section>

      <Section
        onToggle={() => toggleSection('fonts')}
        open={openSection === 'fonts'}
        summary={brand.fonts.length > 0 ? `${brand.fonts.length}` : 'Empty'}
        title="Fonts"
      >
        {brand.fonts.length > 0 ? (
          <ul className={styles.fontList}>
            {brand.fonts.map((font) => (
              <li className={styles.fontRow} key={font.id}>
                <button
                  aria-pressed={draft.defaultFontId === font.id}
                  className={
                    draft.defaultFontId === font.id
                      ? `${styles.fontPick} ${styles.fontPickActive}`
                      : styles.fontPick
                  }
                  onClick={() => onDraftChange((current) => ({ ...current, defaultFontId: font.id }))}
                  type="button"
                >
                  <span className={styles.fontSample} style={{ fontFamily: font.value }}>
                    {font.family}
                  </span>
                  <span className={styles.fontTag}>
                    {draft.defaultFontId === font.id ? 'Default' : 'Set Default'}
                  </span>
                </button>
                <button
                  aria-label={`Remove ${font.family}`}
                  className={styles.iconButton}
                  disabled={busy}
                  onClick={() => void handleRemoveFont(font)}
                  type="button"
                >
                  <Trash2 size={13} />
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className={styles.emptyLine}>No fonts yet.</p>
        )}

        <div className={styles.field}>
          <span>Add from library</span>
          <FontFamilyPicker onChange={handleAddLibraryFont} value={libraryFontValue} />
        </div>

        <div className={styles.field}>
          <span>Add from local</span>
          <div className={styles.uploadBox}>
            <span className={styles.uploadTitle}>
              <Upload size={14} />
              Upload a font
            </span>

            <label className={styles.field}>
              <span>Font Family Name</span>
              <input
                className={styles.input}
                onChange={(event) => setFontFamily(event.target.value)}
                placeholder="e.g. Acme Grotesk"
                value={fontFamily}
              />
            </label>

            <input
              accept=".woff2,.woff,.ttf,.otf"
              aria-label="Font file"
              className={styles.hiddenFileInput}
              onChange={(event) => {
                setFontUploadError('');
                setFontFile(event.target.files?.[0] ?? null);
              }}
              ref={fileInputRef}
              type="file"
            />
            {fontFile ? (
              <div className={styles.filePicked}>
                <FileType2 className={styles.fileIcon} size={15} />
                <span className={styles.fileName}>{fontFile.name}</span>
                <span className={styles.fileSize}>{formatBytes(fontFile.size)}</span>
                <button
                  aria-label="Remove selected file"
                  className={styles.iconButton}
                  onClick={clearFontFile}
                  type="button"
                >
                  <X size={13} />
                </button>
              </div>
            ) : (
              <button
                className={styles.fileDrop}
                onClick={() => fileInputRef.current?.click()}
                onDragOver={(event) => event.preventDefault()}
                onDrop={(event) => {
                  event.preventDefault();
                  const dropped = event.dataTransfer.files?.[0];
                  if (dropped) {
                    setFontUploadError('');
                    setFontFile(dropped);
                  }
                }}
                type="button"
              >
                <Upload size={16} />
                <strong>Choose a font file</strong>
                <small>Drop it here · WOFF2, WOFF, TTF, OTF · up to 10MB</small>
              </button>
            )}

            <div className={styles.inlineRow}>
              <select
                aria-label="Font weight"
                className={styles.select}
                onChange={(event) => setFontWeight(Number(event.target.value))}
                value={fontWeight}
              >
                {FONT_WEIGHTS.map((weight) => (
                  <option key={weight} value={weight}>
                    {weight}
                  </option>
                ))}
              </select>
              <select
                aria-label="Font style"
                className={styles.select}
                onChange={(event) => setFontStyle(event.target.value as 'italic' | 'normal')}
                value={fontStyle}
              >
                <option value="normal">Normal</option>
                <option value="italic">Italic</option>
              </select>
            </div>

            <button
              className={styles.ghostButton}
              disabled={!fontFile || !fontFamily.trim() || busy}
              onClick={() => void handleUploadFont()}
              type="button"
            >
              <Upload size={13} />
              Upload font
            </button>
            {fontUploadError ? <p className={styles.uploadError}>{fontUploadError}</p> : null}
          </div>
        </div>
      </Section>

      <Section
        onToggle={() => toggleSection('colors')}
        open={openSection === 'colors'}
        summary={draft.brandColors.length > 0 ? `${draft.brandColors.length}` : 'Empty'}
        title="Colors"
      >
        <ColorField
          colors={draft.brandColors}
          imageError={imageColorErrors.brandColors}
          imageLoading={extractingColorTarget !== null}
          label="Brand colors"
          onAdd={(colors) => addColors('brandColors', colors)}
          onImageUpload={(file) => void handleImageColorUpload(file, 'brandColors')}
          onRemove={(color) => removeColor('brandColors', color)}
          pickerLabel="New brand color"
          seedColor="#3157f6"
        />
        <ColorChoice
          colors={draft.brandColors}
          label="Default text color"
          onChange={(color) => onDraftChange((current) => ({ ...current, textColor: color }))}
          value={draft.textColor}
        />
        <ColorChoice
          colors={draft.brandColors}
          label="Default shape color"
          onChange={(color) => onDraftChange((current) => ({ ...current, shapeColor: color }))}
          value={draft.shapeColor}
        />
      </Section>

      <Section
        onToggle={() => toggleSection('chart')}
        open={openSection === 'chart'}
        summary={
          draft.chartExtensionColors.length > 0
            ? `${draft.chartExtensionColors.length}`
            : draft.mapAreaColor ||
                draft.mapBorderColor ||
                Object.keys(draft.chartFonts).length > 0
              ? 'Set'
              : 'Empty'
        }
        title="Chart"
      >
        <ColorField
          colors={draft.chartExtensionColors}
          imageError={imageColorErrors.chartExtensionColors}
          imageLoading={extractingColorTarget !== null}
          label="Series Colors"
          onAdd={(colors) => addColors('chartExtensionColors', colors)}
          onImageUpload={(file) => void handleImageColorUpload(file, 'chartExtensionColors')}
          onRemove={(color) => removeColor('chartExtensionColors', color)}
          pickerLabel="New series color"
          seedColor="#34a853"
        />
        <p className={styles.hint}>
          Charts use brand colors first, then these. Series beyond the palette fall back to
          generated colors.
        </p>
        <div className={styles.subgroup}>
          <span className={styles.subgroupTitle}>Typography</span>
          <div className={styles.chartFontList}>
            {CHART_FONT_FIELDS.map(({ role, label }) => (
              <ChartFontField
                brandFonts={brand.fonts}
                fallbackValue={chartFontFallback}
                key={role}
                label={label}
                onChange={(fontFamily) =>
                  onDraftChange((current) => ({
                    ...current,
                    chartFonts: normalizeBrandChartFonts({
                      ...current.chartFonts,
                      [role]: fontFamily,
                    }),
                  }))
                }
                onClear={() =>
                  onDraftChange((current) => {
                    const next = { ...current.chartFonts };
                    delete next[role];
                    return { ...current, chartFonts: next };
                  })
                }
                value={draft.chartFonts[role]}
              />
            ))}
          </div>
          <p className={styles.hint}>
            Optional overrides. Unset roles use the brand default font when applying.
          </p>
        </div>
        <div className={styles.subgroup}>
          <span className={styles.subgroupTitle}>Map</span>
          <div className={styles.mapColorRow}>
            <MapColorField
              label="Fill color"
              onChange={(color) =>
                onDraftChange((current) => ({ ...current, mapAreaColor: color }))
              }
              seedColor="#e8eef8"
              value={draft.mapAreaColor}
            />
            <MapColorField
              label="Border color"
              onChange={(color) =>
                onDraftChange((current) => ({ ...current, mapBorderColor: color }))
              }
              seedColor="#9aadc8"
              value={draft.mapBorderColor}
            />
          </div>
        </div>
      </Section>
    </div>
    </BrandPickerColorsProvider>
  );
}
