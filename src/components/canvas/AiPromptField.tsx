import { LoaderCircle, WandSparkles } from 'lucide-react';
import {
  AI_PROMPT_OPTIMIZE_MIN_CHARS,
} from '../../lib/aiPromptOptimize';
import styles from './AiPromptField.module.css';

type AiPromptFieldProps = {
  ariaLabel: string;
  disabled?: boolean;
  maxLength: number;
  onChange: (value: string) => void;
  onOptimize: () => void;
  optimizing: boolean;
  placeholder: string;
  rows?: number;
  value: string;
};

/** Shared prompt textarea with an inline AI optimization action. Author: Mike */
export function AiPromptField({
  ariaLabel,
  disabled = false,
  maxLength,
  onChange,
  onOptimize,
  optimizing,
  placeholder,
  rows = 4,
  value,
}: AiPromptFieldProps) {
  const optimizeDisabled =
    disabled || optimizing || value.trim().length < AI_PROMPT_OPTIMIZE_MIN_CHARS;

  return (
    <div className={styles.field}>
      <textarea
        aria-label={ariaLabel}
        className={styles.textarea}
        disabled={disabled || optimizing}
        maxLength={maxLength}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        rows={rows}
        value={value}
      />
      <button
        aria-label="Optimize prompt"
        className={styles.optimizeButton}
        disabled={optimizeDisabled}
        onClick={onOptimize}
        title="Optimize prompt"
        type="button"
      >
        {optimizing ? (
          <LoaderCircle aria-hidden="true" className={styles.spinner} size={15} />
        ) : (
          <WandSparkles aria-hidden="true" size={15} />
        )}
      </button>
    </div>
  );
}
