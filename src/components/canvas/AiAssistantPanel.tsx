import { Loader2, Sparkles } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import {
  appendEditVersion,
  createOriginalEditVersion,
  resolveActiveEditVersionId,
  type AiImageEditVersion,
} from '../../lib/aiImageEditHistory';
import {
  AI_CHART_ASSISTANT_MAX_PROMPT_CHARS,
  type AiChartAssistantResult,
} from '../../lib/aiChartAssistant';
import {
  AI_TEXT_REWRITE_MAX_CHARS,
  type AiTextRewriteResult,
} from '../../lib/aiTextRewrite';
import { aiImageEditActionLabel, isRecraftUtilityAction } from '../../lib/aiImageOptions';
import type { CanvasElement } from '../../lib/canvasModel';
import { extractFontFace } from '../../lib/googleFonts';
import { rewriteUserText } from '../../lib/rewriteUserText';
import { runChartAssistant } from '../../lib/runChartAssistant';
import { parseAssetSrc } from '../../lib/userAssetSrc';
import { assistantSuggestions } from './canvasToolPanelContent';
import { AiImageEditForm } from './AiImageEditForm';
import styles from './AiAssistantPanel.module.css';

type AiAssistantPanelProps = {
  element: CanvasElement | null;
  /** Signed / absolute URL for the selected image (needed as edit reference). */
  imageDisplaySrc?: string;
  onReplaceChart?: (patch: AiChartAssistantResult) => void | Promise<void>;
  onReplaceImage?: (payload: {
    alt: string;
    src: string;
  }) => void | Promise<void | { preview?: string }>;
  onReplaceText?: (patch: AiTextRewriteResult) => void | Promise<void>;
};

const elementTypeLabels: Record<CanvasElement['type'], string> = {
  chart: 'chart',
  image: 'image',
  shape: 'shape',
  text: 'text',
};

export function AiAssistantPanel({
  element,
  imageDisplaySrc,
  onReplaceChart,
  onReplaceImage,
  onReplaceText,
}: AiAssistantPanelProps) {
  const [prompt, setPrompt] = useState('');
  const [isGenerating, setIsGenerating] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [editVersions, setEditVersions] = useState<AiImageEditVersion[]>([]);
  const seededElementIdRef = useRef<string | null>(null);
  const timeoutRef = useRef<number | undefined>(undefined);
  const targetKey = element?.id ?? 'background';
  const isImageTarget = element?.type === 'image';
  const isTextTarget = element?.type === 'text';
  const isChartTarget = element?.type === 'chart';
  const maxPromptChars = isChartTarget
    ? AI_CHART_ASSISTANT_MAX_PROMPT_CHARS
    : AI_TEXT_REWRITE_MAX_CHARS;

  useEffect(
    () => () => {
      window.clearTimeout(timeoutRef.current);
    },
    [],
  );

  useEffect(() => {
    setPrompt('');
    setStatusMessage(null);
    setIsGenerating(false);
  }, [targetKey]);

  // Frontend-only history: seed original once per selected image element.
  useEffect(() => {
    if (!element || element.type !== 'image') {
      seededElementIdRef.current = null;
      setEditVersions([]);
      return;
    }

    const readyDisplaySrc =
      imageDisplaySrc && !parseAssetSrc(imageDisplaySrc) ? imageDisplaySrc : null;
    if (!readyDisplaySrc) {
      return;
    }

    if (seededElementIdRef.current === element.id) {
      return;
    }

    seededElementIdRef.current = element.id;
    setEditVersions([
      createOriginalEditVersion({
        src: element.src,
        preview: readyDisplaySrc,
      }),
    ]);
  }, [element, imageDisplaySrc]);

  if (isImageTarget && element?.type === 'image') {
    // Only http(s)/data URLs are usable as edit references; unsigned asset: refs are not.
    const readyDisplaySrc =
      imageDisplaySrc && !parseAssetSrc(imageDisplaySrc) ? imageDisplaySrc : null;
    const editSource = readyDisplaySrc
      ? {
          preview: readyDisplaySrc,
          url: readyDisplaySrc,
          label: element.alt || element.name,
        }
      : null;
    const activeVersionId = resolveActiveEditVersionId(editVersions, element.src);

    return (
      <div className={styles.panel}>
        <div className={styles.intro}>
          <Sparkles size={18} />
          <p>What would you like to do with the current image?</p>
        </div>
        <AiImageEditForm
          activeVersionId={activeVersionId}
          showSourcePicker={false}
          source={editSource}
          versions={editVersions}
          onResult={async (generated, action) => {
            const result = await onReplaceImage?.({
              alt: generated.prompt,
              src: generated.src,
            });
            const preview =
              result && typeof result === 'object' && result.preview
                ? result.preview
                : generated.src;
            // Utility results are named after the tool; generative edits stay "Edit N".
            const label = isRecraftUtilityAction(action)
              ? aiImageEditActionLabel(action)
              : undefined;
            setEditVersions((current) =>
              appendEditVersion(current, { label, src: generated.src, preview }),
            );
          }}
          onSelectVersion={(version) => {
            void onReplaceImage?.({
              alt: element.alt || element.name || version.label,
              src: version.src,
            });
          }}
        />
      </div>
    );
  }

  const suggestions = element
    ? assistantSuggestions[element.type]
    : assistantSuggestions.background;
  const typeLabel = element ? elementTypeLabels[element.type] : 'background';
  const intro = element
    ? `What would you like to do with the current ${typeLabel}?`
    : 'What would you like to do with the slide background?';
  const trimmedPrompt = prompt.trim();
  const canApplyText =
    (isTextTarget || isChartTarget) && trimmedPrompt.length > 0 && !isGenerating;

  const handlePromptChange = (value: string) => {
    setPrompt(value.slice(0, maxPromptChars));
    setStatusMessage(null);
  };

  const handleGenerate = () => {
    if (isGenerating) {
      return;
    }

    if (isTextTarget && element?.type === 'text') {
      if (!trimmedPrompt) {
        setStatusMessage('Enter instructions for the rewrite.');
        return;
      }

      setIsGenerating(true);
      setStatusMessage(null);
      void rewriteUserText({
        prompt: trimmedPrompt,
        content: element.content,
        currentStyle: {
          color: element.color,
          fontFamily: extractFontFace(element.fontFamily) ?? element.fontFamily ?? 'Inter',
          fontSize: element.fontSize,
          fontWeight: element.fontWeight,
          curveAmount: element.curveAmount ?? 0,
        },
      })
        .then(async (patch) => {
          await onReplaceText?.(patch);
          setStatusMessage(null);
        })
        .catch((error: unknown) => {
          setStatusMessage(
            error instanceof Error ? error.message : 'Text rewrite failed.',
          );
        })
        .finally(() => {
          setIsGenerating(false);
        });
      return;
    }

    if (isChartTarget && element?.type === 'chart') {
      if (!trimmedPrompt) {
        setStatusMessage('Enter instructions for the chart edit.');
        return;
      }

      setIsGenerating(true);
      setStatusMessage(null);
      void runChartAssistant({
        prompt: trimmedPrompt,
        chart: {
          chartType: element.chartType,
          title: element.title,
          seriesLabel: element.seriesLabel,
          palette: element.palette,
          data: element.data,
          chartSettings: element.chartSettings,
        },
      })
        .then(async (patch) => {
          await onReplaceChart?.(patch);
          setStatusMessage(null);
        })
        .catch((error: unknown) => {
          setStatusMessage(
            error instanceof Error ? error.message : 'Chart edit failed.',
          );
        })
        .finally(() => {
          setIsGenerating(false);
        });
      return;
    }

    setIsGenerating(true);
    setStatusMessage(null);
    timeoutRef.current = window.setTimeout(() => {
      setIsGenerating(false);
      setStatusMessage('AI editing is under development. Stay tuned!');
    }, 900);
  };

  return (
    <div className={styles.panel}>
      <div className={styles.intro}>
        <Sparkles size={18} />
        <p>{intro}</p>
      </div>

      <div className={styles.promptBlock}>
        <textarea
          aria-label="AI edit prompt"
          className={styles.promptInput}
          maxLength={maxPromptChars}
          onChange={(event) => handlePromptChange(event.target.value)}
          placeholder={
            isTextTarget
              ? 'Describe the copy or artistic text style you want...'
              : isChartTarget
                ? 'Describe how to change the chart data, type, or styling...'
                : 'Describe the creative effect you want...'
          }
          rows={4}
          value={prompt}
        />
        {isTextTarget || isChartTarget ? (
          <span className={styles.promptCount}>
            {prompt.length}/{maxPromptChars}
          </span>
        ) : null}
      </div>

      <div className={styles.suggestions}>
        <div className={styles.suggestionsHeader}>
          <span>Try these</span>
        </div>
        <div className={styles.chipList}>
          {suggestions.map((suggestion) => (
            <button
              className={styles.chip}
              key={suggestion}
              onClick={() => handlePromptChange(suggestion)}
              type="button"
            >
              {suggestion}
            </button>
          ))}
        </div>
      </div>

      {statusMessage ? (
        <p className={styles.demoMessage} role="status">
          {statusMessage}
        </p>
      ) : null}

      <button
        className={styles.generateButton}
        disabled={isTextTarget || isChartTarget ? !canApplyText : isGenerating}
        onClick={handleGenerate}
        type="button"
      >
        {isGenerating ? (
          <>
            <Loader2 className={styles.spin} size={16} />
            Generating…
          </>
        ) : (
          <>
            <Sparkles size={16} />
            Apply changes
          </>
        )}
      </button>
    </div>
  );
}
