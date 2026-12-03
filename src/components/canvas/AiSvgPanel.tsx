import { Sparkles } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import {
  AI_SVG_MAX_PROMPT_CHARS,
  AI_SVG_MODELS,
  DEFAULT_AI_SVG_MODEL,
  aspectRatiosForSvgModel,
  type AiSvgAssetType,
  type AiSvgModel,
  type AiSvgStyle,
} from '../../lib/aiSvgOptions';
import { useSubmitGuard } from '../../hooks/useSubmitGuard';
import { themeColorsFromBrand } from '../../lib/aiThemeColors';
import { AI_PROMPT_OPTIMIZE_MIN_CHARS } from '../../lib/aiPromptOptimize';
import type { ResolvedBrand } from '../../lib/brandModel';
import { generateSvgUserAsset } from '../../lib/generateSvgUserAsset';
import { optimizeUserPrompt } from '../../lib/optimizeUserPrompt';
import { AiImageOptionPicker } from './AiImageOptionPicker';
import {
  AiImageRatioPicker,
  aspectRatioFromValue,
  ratioValueFromAspect,
} from './AiImageRatioPicker';
import { AiThemeColorsField } from './AiThemeColorsField';
import { AiPromptField } from './AiPromptField';
import styles from './AiImagePanel.module.css';

const STYLE_OPTIONS: Array<{ label: string; value: AiSvgStyle }> = [
  { label: 'Auto', value: 'auto' },
  { label: 'Minimal', value: 'minimal' },
  { label: 'Outline', value: 'outline' },
  { label: 'Filled', value: 'filled' },
  { label: 'Geometric', value: 'geometric' },
  { label: 'Flat', value: 'flat' },
  { label: 'Editorial', value: 'editorial' },
  { label: 'Organic', value: 'organic' },
];

const MODEL_OPTIONS: Array<{ label: string; value: AiSvgModel }> = AI_SVG_MODELS.map(
  ({ label, value }) => ({ label, value }),
);

type AiSvgPanelProps = {
  activeBrand?: ResolvedBrand | null;
  onGenerated: () => Promise<void>;
  onInsertImage: (payload: { alt: string; src: string }) => void;
};

/** Dedicated SVG-model controls for the third AI Image tab. Author: Mike */
export function AiSvgPanel({
  activeBrand = null,
  onGenerated,
  onInsertImage,
}: AiSvgPanelProps) {
  const [prompt, setPrompt] = useState('');
  const [model, setModel] = useState<AiSvgModel>(DEFAULT_AI_SVG_MODEL);
  const [assetType, setAssetType] = useState<AiSvgAssetType>('icon');
  const [style, setStyle] = useState<AiSvgStyle>('auto');
  const [aspectRatio, setAspectRatio] = useState('1:1');
  const [themeColors, setThemeColors] = useState(() => themeColorsFromBrand(activeBrand));
  const { isSubmitting: submitting, run: runSubmit } = useSubmitGuard();
  const [optimizingPrompt, setOptimizingPrompt] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  useEffect(() => {
    setThemeColors(themeColorsFromBrand(activeBrand));
  }, [activeBrand?.id, activeBrand?.kind]);

  const availableRatios = useMemo(() => aspectRatiosForSvgModel(model), [model]);

  useEffect(() => {
    setAspectRatio((current) => (availableRatios.includes(current) ? current : '1:1'));
  }, [availableRatios]);

  function handleSubmit() {
    const trimmed = prompt.trim();
    if (trimmed.length < AI_PROMPT_OPTIMIZE_MIN_CHARS || optimizingPrompt) {
      return;
    }

    runSubmit(async () => {
      setSubmitError(null);
      try {
        const generated = await generateSvgUserAsset({
          prompt: trimmed,
          model,
          assetType,
          style,
          aspectRatio: assetType === 'icon' ? '1:1' : aspectRatio,
          ...(themeColors.length ? { brandColors: themeColors } : {}),
        });
        onInsertImage({ alt: trimmed, src: generated.src });
        try {
          await onGenerated();
        } catch (error) {
          console.error('[AiSvgPanel] Could not refresh assets', error);
        }
      } catch (error) {
        setSubmitError(error instanceof Error ? error.message : 'SVG generation failed.');
      }
    });
  }

  async function handleOptimizePrompt() {
    if (optimizingPrompt || submitting) {
      return;
    }
    setOptimizingPrompt(true);
    setSubmitError(null);
    try {
      const optimized = await optimizeUserPrompt({ kind: 'svg', prompt });
      setPrompt(optimized);
    } catch (error) {
      setSubmitError(error instanceof Error ? error.message : 'Prompt optimization failed.');
    } finally {
      setOptimizingPrompt(false);
    }
  }

  return (
    <div className={styles.form}>
      <AiPromptField
        ariaLabel="SVG description"
        disabled={submitting}
        maxLength={AI_SVG_MAX_PROMPT_CHARS}
        onChange={setPrompt}
        onOptimize={() => void handleOptimizePrompt()}
        optimizing={optimizingPrompt}
        placeholder="Describe an icon or vector illustration…"
        value={prompt}
      />

      <div aria-label="SVG model and type" className={styles.svgModelRow} role="group">
        <label className={styles.controlField}>
          <span>Model</span>
          <AiImageOptionPicker
            ariaLabel="SVG model"
            disabled={submitting}
            onChange={setModel}
            options={MODEL_OPTIONS}
            value={model}
          />
        </label>
        {(
          [
            ['icon', 'Icon'],
            ['illustration', 'Illustration'],
          ] as const
        ).map(([value, label]) => (
          <div className={styles.controlField} key={value}>
            {/* Keep the label row so the button lines up with Model / Style / Ratio */}
            <span aria-hidden="true">&nbsp;</span>
            <button
              aria-label={label}
              aria-pressed={assetType === value}
              className={
                assetType === value
                  ? `${styles.svgTypeButton} ${styles.svgTypeButtonActive}`
                  : styles.svgTypeButton
              }
              disabled={submitting}
              onClick={() => setAssetType(value)}
              type="button"
            >
              {label}
            </button>
          </div>
        ))}
      </div>

      <div className={styles.svgControls}>
        <label className={styles.controlField}>
          <span>Style</span>
          <AiImageOptionPicker
            ariaLabel="SVG style"
            disabled={submitting}
            onChange={setStyle}
            options={STYLE_OPTIONS}
            value={style}
          />
        </label>
        <label className={styles.controlField}>
          <span>Ratio</span>
          {assetType === 'icon' ? (
            <AiImageRatioPicker
              ariaLabel="SVG ratio locked to 1:1"
              disabled
              onChange={() => undefined}
              value={ratioValueFromAspect('1:1')}
            />
          ) : (
            <AiImageRatioPicker
              ariaLabel="SVG aspect ratio"
              disabled={submitting}
              onChange={(value) => setAspectRatio(aspectRatioFromValue(value))}
              ratios={availableRatios}
              value={ratioValueFromAspect(aspectRatio)}
            />
          )}
        </label>
        <div className={styles.controlField}>
          <span>Colors</span>
          <AiThemeColorsField
            colors={themeColors}
            disabled={submitting}
            onChange={setThemeColors}
          />
        </div>
      </div>

      {submitError ? <p className={styles.error}>{submitError}</p> : null}
      <button
        className={styles.submitButton}
        disabled={
          prompt.trim().length < AI_PROMPT_OPTIMIZE_MIN_CHARS ||
          submitting ||
          optimizingPrompt
        }
        onClick={() => void handleSubmit()}
        type="button"
      >
        {submitting ? null : <Sparkles aria-hidden="true" size={15} />}
        {submitting ? 'Generating...' : 'Generate SVG'}
      </button>
    </div>
  );
}
