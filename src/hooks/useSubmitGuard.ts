import { useCallback, useRef, useState } from 'react';

/**
 * Single-flight guard for handlers that spend credits.
 *
 * An `isSubmitting` state alone cannot stop a double submit: React has not
 * re-rendered by the time a second click arrives, so the handler still reads
 * the stale value and fires a second paid request. The ref flips synchronously
 * inside the click; the state exists only to drive the UI.
 *
 * Author: Mike
 */
export function useSubmitGuard(): {
  isSubmitting: boolean;
  /** Starts `task` unless one is already running. Returns false when skipped. */
  run: (task: () => Promise<void>) => boolean;
} {
  const inFlight = useRef(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const run = useCallback((task: () => Promise<void>): boolean => {
    if (inFlight.current) {
      return false;
    }
    inFlight.current = true;
    setIsSubmitting(true);

    void (async () => {
      try {
        await task();
      } finally {
        inFlight.current = false;
        setIsSubmitting(false);
      }
    })();

    return true;
  }, []);

  return { isSubmitting, run };
}
