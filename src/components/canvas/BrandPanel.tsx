import { Copy, Plus, Save, Trash2 } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { BrandPicker } from '../brand/BrandPicker';
import { ConfirmDialog } from '../ConfirmDialog';
import {
  appendUniqueBrandColors,
  type BrandFont,
  type BrandSelection,
  type ResolvedBrand,
} from '../../lib/brandModel';
import {
  createBrand,
  deleteBrand,
  duplicateBrand,
  updateBrand,
  type BrandDraft,
} from '../../lib/brandStore';
import { BrandEditor } from './BrandEditor';
import styles from './BrandPanel.module.css';

type BrandPanelProps = {
  activeBrand: ResolvedBrand | null;
  customBrands: ResolvedBrand[];
  onApply: () => void;
  onChange: (selection: BrandSelection | null) => void;
  onReloadBrands: () => Promise<ResolvedBrand[]>;
  presets: ResolvedBrand[];
  selection: BrandSelection | null;
};

function draftFromBrand(brand: ResolvedBrand): BrandDraft {
  return {
    brandColors: [...brand.brandColors],
    chartExtensionColors: [...brand.chartExtensionColors],
    chartFonts: { ...brand.chartFonts },
    defaultFontId: brand.defaultFont?.id ?? null,
    guidelines: structuredClone(brand.guidelines),
    name: brand.name,
    shapeColor: brand.shapeColor,
    textColor: brand.textColor,
    mapAreaColor: brand.mapAreaColor,
    mapBorderColor: brand.mapBorderColor,
  };
}

function emptyDraft(): BrandDraft {
  return {
    brandColors: [],
    chartExtensionColors: [],
    chartFonts: {},
    defaultFontId: null,
    guidelines: {},
    name: 'Untitled brand',
    shapeColor: null,
    textColor: null,
    mapAreaColor: null,
    mapBorderColor: null,
  };
}

function Swatches({ colors }: { colors: string[] }) {
  if (colors.length === 0) {
    return <span className={styles.notSet}>Not set</span>;
  }

  return (
    <div className={styles.swatches}>
      {colors.slice(0, 10).map((color) => (
        <span key={color} style={{ background: color }} title={color} />
      ))}
    </div>
  );
}

export function BrandPanel({
  activeBrand,
  customBrands,
  onApply,
  onChange,
  onReloadBrands,
  presets,
  selection,
}: BrandPanelProps) {
  const [draft, setDraft] = useState<BrandDraft>(() =>
    activeBrand ? draftFromBrand(activeBrand) : emptyDraft(),
  );
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [applyConfirmOpen, setApplyConfirmOpen] = useState(false);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  /** Local fonts list so uploads appear immediately; cleared when server reload catches up. */
  const [fontsOverride, setFontsOverride] = useState<BrandFont[] | null>(null);
  const syncedBrandId = useRef(activeBrand?.id ?? null);

  useEffect(() => {
    if (activeBrand?.id === syncedBrandId.current) {
      return;
    }
    syncedBrandId.current = activeBrand?.id ?? null;
    setDraft(activeBrand ? draftFromBrand(activeBrand) : emptyDraft());
    setFontsOverride(null);
    setMessage('');
  }, [activeBrand]);

  useEffect(() => {
    if (!fontsOverride || !activeBrand) {
      return;
    }
    // Only drop the optimistic list once the server reload includes every font id.
    if (fontsOverride.every((font) => activeBrand.fonts.some((item) => item.id === font.id))) {
      setFontsOverride(null);
    }
  }, [activeBrand, fontsOverride]);

  const editorBrand = useMemo(() => {
    if (!activeBrand) {
      return null;
    }
    if (!fontsOverride) {
      return activeBrand;
    }
    const byId = new Map<string, BrandFont>();
    for (const font of activeBrand.fonts) {
      byId.set(font.id, font);
    }
    for (const font of fontsOverride) {
      byId.set(font.id, font);
    }
    return { ...activeBrand, fonts: [...byId.values()] };
  }, [activeBrand, fontsOverride]);

  const isCustom = activeBrand?.kind === 'custom';
  const dirty = useMemo(
    () =>
      Boolean(activeBrand) &&
      isCustom &&
      JSON.stringify(draft) !== JSON.stringify(draftFromBrand(activeBrand!)),
    [activeBrand, draft, isCustom],
  );

  const preview = useMemo<ResolvedBrand | null>(() => {
    if (!activeBrand) {
      return null;
    }
    if (!isCustom) {
      return activeBrand;
    }
    const fonts = editorBrand?.fonts ?? activeBrand.fonts;
    return {
      ...activeBrand,
      ...draft,
      fonts,
      defaultFont: fonts.find((font) => font.id === draft.defaultFontId) ?? null,
    };
  }, [activeBrand, draft, editorBrand, isCustom]);

  const runTask = async (task: () => Promise<void>) => {
    setBusy(true);
    setMessage('');
    try {
      await task();
      await onReloadBrands();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Something went wrong.');
    } finally {
      setBusy(false);
    }
  };

  const handleCreate = () =>
    runTask(async () => {
      const brand = await createBrand(emptyDraft());
      syncedBrandId.current = brand.id;
      setDraft(draftFromBrand(brand));
      onChange({ id: brand.id, kind: 'custom' });
    });

  const handleSave = () =>
    runTask(async () => {
      if (!activeBrand || !draft.name.trim()) {
        throw new Error('Brand name is required.');
      }
      const brand = await updateBrand(activeBrand.id, draft);
      setDraft(draftFromBrand(brand));
      setMessage('Changes saved.');
    });

  const handleDuplicate = () =>
    runTask(async () => {
      if (!preview) {
        return;
      }
      const result = await duplicateBrand(preview);
      syncedBrandId.current = result.brand.id;
      setDraft(draftFromBrand(result.brand));
      onChange({ id: result.brand.id, kind: 'custom' });
      if (result.skippedUploadedFonts) {
        setMessage('Uploaded fonts were not copied.');
      }
    });

  const handleDelete = () => {
    if (!activeBrand) {
      return;
    }
    setDeleteConfirmOpen(false);
    void runTask(async () => {
      await deleteBrand(activeBrand.id);
      onChange(presets[0] ? { id: presets[0].id, kind: 'preset' } : null);
    });
  };

  return (
    <div className={styles.panel}>
      {applyConfirmOpen ? (
        <ConfirmDialog
          cancelLabel="Cancel"
          confirmLabel="Apply"
          message="Applying this brand will restyle everything on the canvas. Continue?"
          onCancel={() => setApplyConfirmOpen(false)}
          onConfirm={() => {
            setApplyConfirmOpen(false);
            onApply();
          }}
          title="Apply brand"
        />
      ) : null}

      {deleteConfirmOpen && activeBrand ? (
        <ConfirmDialog
          cancelLabel="Cancel"
          confirmLabel="Delete"
          danger
          message={`Delete "${activeBrand.name}"?`}
          onCancel={() => setDeleteConfirmOpen(false)}
          onConfirm={handleDelete}
          title="Delete brand"
        />
      ) : null}

      <div className={styles.pickerRow}>
        <BrandPicker
          customBrands={customBrands}
          onChange={onChange}
          presets={presets}
          value={selection}
          variant="panel"
        />
        <button
          className={styles.newBrandButton}
          disabled={busy}
          onClick={() => void handleCreate()}
          type="button"
        >
          <Plus size={14} />
          New
        </button>
      </div>

      {preview ? (
        <>
          <section className={styles.specimen}>
            <span className={styles.kind}>{preview.kind === 'preset' ? 'Preset' : 'My brand'}</span>
            <strong
              className={styles.specimenName}
              style={{ fontFamily: preview.defaultFont?.value }}
            >
              {preview.name || 'Untitled brand'}
            </strong>
            <div className={styles.specimenRow}>
              <span>Font</span>
              <span className={styles.specimenFont}>
                {preview.defaultFont?.family ?? 'No default font'}
              </span>
            </div>
            <div className={styles.specimenRow}>
              <span>Brand</span>
              <Swatches colors={preview.brandColors} />
            </div>
            <div className={styles.specimenRow}>
              <span>Chart</span>
              <Swatches
                colors={appendUniqueBrandColors(
                  preview.brandColors,
                  preview.chartExtensionColors,
                )}
              />
            </div>
          </section>

          <button
            className={styles.applyButton}
            disabled={busy || dirty}
            onClick={() => setApplyConfirmOpen(true)}
            type="button"
          >
            Apply to canvas
          </button>
          <p className={styles.hint}>
            {dirty
              ? 'Save your changes before applying them to the canvas.'
              : 'New elements use this brand automatically.'}
          </p>

          <div className={styles.actions}>
            <button
              className={styles.actionButton}
              disabled={busy}
              onClick={() => void handleDuplicate()}
              type="button"
            >
              <Copy size={14} />
              Duplicate
            </button>
            {isCustom ? (
              <>
                <button
                  className={styles.actionButton}
                  disabled={busy}
                  onClick={() => setDeleteConfirmOpen(true)}
                  type="button"
                >
                  <Trash2 size={14} />
                  Delete
                </button>
                <button
                  className={styles.saveButton}
                  disabled={busy || !dirty}
                  onClick={() => void handleSave()}
                  type="button"
                >
                  <Save size={14} />
                  Save
                </button>
              </>
            ) : null}
          </div>

          {message ? <p className={styles.message}>{message}</p> : null}

          {isCustom && editorBrand ? (
            <>
              <label className={styles.nameField}>
                <span>Brand name</span>
                <input
                  onChange={(event) =>
                    setDraft((current) => ({ ...current, name: event.target.value }))
                  }
                  value={draft.name}
                />
              </label>
              <BrandEditor
                brand={editorBrand}
                busy={busy}
                draft={draft}
                onDraftChange={setDraft}
                onFontsChange={setFontsOverride}
                runTask={runTask}
              />
            </>
          ) : (
            <p className={styles.readonly}>
              Presets are read-only. Duplicate this brand to edit its fonts and colors.
            </p>
          )}
        </>
      ) : (
        <div className={styles.empty}>
          <strong>Select a brand</strong>
          <span>New text, shapes, and charts will use its defaults.</span>
        </div>
      )}
    </div>
  );
}
