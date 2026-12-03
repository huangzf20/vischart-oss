import { HOME_ROUTE } from '../lib/appRoutes';
import styles from './AppCrashScreen.module.css';

/** Last-resort screen when a render error escapes every other boundary. Author: Mike */
export function AppCrashScreen({ error, onRetry }: { error: Error; onRetry: () => void }) {
  return (
    <div className={styles.root}>
      <div className={styles.card}>
        <h1>Something went wrong</h1>
        <p>
          This page stopped responding. Your saved work is not affected — try again, or head back
          to your projects.
        </p>
        {error.message ? <div className={styles.detail}>{error.message}</div> : null}
        <div className={styles.actions}>
          <button className={styles.primary} onClick={onRetry} type="button">
            Try again
          </button>
          <button
            onClick={() => {
              globalThis.location.assign(HOME_ROUTE);
            }}
            type="button"
          >
            Go home
          </button>
        </div>
      </div>
    </div>
  );
}
