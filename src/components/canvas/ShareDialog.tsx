import { useEffect, useState } from 'react';
import {
  clearProjectShareClient,
  createOrUpdateProjectShare,
  fetchProjectShareStatus,
  setProjectPlazaShared,
  type ShareExpiresIn,
} from '../../lib/projectShareClient';
import styles from './ShareDialog.module.css';

/**
 * Share popover: public link + template gallery flag (independent).
 * Author: Mike
 */

type ShareDialogProps = {
  projectId: string;
  onClose: () => void;
  /** Persist the canvas before minting a link; a link needs document_path. */
  onBeforeShare: () => Promise<void>;
};

const EXPIRY_OPTIONS: Array<{ label: string; value: ShareExpiresIn }> = [
  { label: '1 day', value: '1d' },
  { label: '7 days', value: '7d' },
  { label: '30 days', value: '30d' },
  { label: 'Forever', value: 'forever' },
];

function formatExpiryLabel(expiresAt: string | null): string {
  if (!expiresAt) {
    return 'Never expires';
  }
  try {
    return `Expires ${new Date(expiresAt).toLocaleString()}`;
  } catch {
    return `Expires ${expiresAt}`;
  }
}

export function ShareDialog({ projectId, onClose, onBeforeShare }: ShareDialogProps) {
  const [expiresIn, setExpiresIn] = useState<ShareExpiresIn>('7d');
  const [enabled, setEnabled] = useState(false);
  const [url, setUrl] = useState<string | null>(null);
  const [expiresAt, setExpiresAt] = useState<string | null>(null);
  const [sharedToPlaza, setSharedToPlaza] = useState(false);
  const [loading, setLoading] = useState(true);
  const [linkBusy, setLinkBusy] = useState(false);
  const [plazaBusy, setPlazaBusy] = useState(false);
  const [linkStatus, setLinkStatus] = useState<{ kind: 'ok' | 'error'; message: string } | null>(
    null,
  );
  const [plazaStatus, setPlazaStatus] = useState<{ kind: 'ok' | 'error'; message: string } | null>(
    null,
  );

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setLinkStatus(null);
    setPlazaStatus(null);

    void (async () => {
      try {
        const status = await fetchProjectShareStatus(projectId);
        if (cancelled) {
          return;
        }
        setEnabled(status.enabled);
        setUrl(status.url);
        setExpiresAt(status.expiresAt);
        setSharedToPlaza(status.sharedToPlaza);
        setExpiresIn(status.expiresIn ?? '7d');
      } catch (error) {
        if (!cancelled) {
          setLinkStatus({
            kind: 'error',
            message: error instanceof Error ? error.message : 'Could not load share status.',
          });
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [projectId]);

  const handleCopyLink = async () => {
    setLinkBusy(true);
    setLinkStatus(null);
    try {
      await onBeforeShare();
      const result = await createOrUpdateProjectShare(projectId, expiresIn);
      setEnabled(true);
      setUrl(result.url);
      setExpiresAt(result.expiresAt);
      try {
        await navigator.clipboard.writeText(result.url);
        setLinkStatus({ kind: 'ok', message: 'Link copied.' });
      } catch {
        setLinkStatus({
          kind: 'error',
          message: 'Copy failed — select the link below and copy it manually.',
        });
      }
    } catch (error) {
      setLinkStatus({
        kind: 'error',
        message: error instanceof Error ? error.message : 'Could not create share link.',
      });
    } finally {
      setLinkBusy(false);
    }
  };

  const handleTurnOff = async () => {
    setLinkBusy(true);
    setLinkStatus(null);
    try {
      await clearProjectShareClient(projectId);
      setEnabled(false);
      setUrl(null);
      setExpiresAt(null);
      setLinkStatus({ kind: 'ok', message: 'Sharing turned off.' });
    } catch (error) {
      setLinkStatus({
        kind: 'error',
        message: error instanceof Error ? error.message : 'Could not turn off sharing.',
      });
    } finally {
      setLinkBusy(false);
    }
  };

  const handlePlazaChange = async (next: boolean) => {
    const previous = sharedToPlaza;
    setSharedToPlaza(next);
    setPlazaBusy(true);
    setPlazaStatus(null);
    try {
      const result = await setProjectPlazaShared(projectId, next);
      setSharedToPlaza(result.sharedToPlaza);
      setPlazaStatus({
        kind: 'ok',
        message: next ? 'Thank you for sharing!' : 'Removed from the template gallery.',
   
      });
    } catch (error) {
      setSharedToPlaza(previous);
      setPlazaStatus({
        kind: 'error',
        message: error instanceof Error ? error.message : 'Could not update gallery sharing.',
      });
    } finally {
      setPlazaBusy(false);
    }
  };

  return (
    <section
      aria-labelledby="share-menu-title"
      aria-modal="false"
      className={styles.menu}
      role="dialog"
    >
      <header className={styles.header}>
        <h2 id="share-menu-title">Share</h2>
        <button
          aria-label="Close share menu"
          className={styles.close}
          onClick={onClose}
          type="button"
        >
          ×
        </button>
      </header>

      <div className={styles.body}>
        <div className={styles.section}>
          <p className={styles.fieldLabel}>Share link</p>
          <p className={styles.hint}>
            Anyone with the link can view a read-only live copy of this canvas.
          </p>
          <div aria-label="Link expiry" className={styles.expiryRow} role="group">
            {EXPIRY_OPTIONS.map((option) => (
              <button
                className={expiresIn === option.value ? styles.expiryActive : undefined}
                disabled={loading || linkBusy}
                key={option.value}
                onClick={() => setExpiresIn(option.value)}
                type="button"
              >
                {option.label}
              </button>
            ))}
          </div>

          {enabled && url ? (
            <div className={styles.linkBox}>
              <p className={styles.linkUrl}>{url}</p>
              <p className={styles.expiryText}>{formatExpiryLabel(expiresAt)}</p>
            </div>
          ) : null}

          <div className={styles.actions}>
            <button
              className={styles.primary}
              disabled={loading || linkBusy}
              onClick={() => {
                void handleCopyLink();
              }}
              type="button"
            >
              {linkBusy ? 'Working…' : 'Copy link'}
            </button>
            {enabled ? (
              <button
                className={styles.secondary}
                disabled={loading || linkBusy}
                onClick={() => {
                  void handleTurnOff();
                }}
                type="button"
              >
                Turn off
              </button>
            ) : null}
          </div>
          {linkStatus ? (
            <p
              className={`${styles.status} ${
                linkStatus.kind === 'ok' ? styles.statusOk : styles.statusError
              }`}
            >
              {linkStatus.message}
            </p>
          ) : null}
        </div>

        <div className={styles.divider} />

        <div className={styles.section}>
          <p className={styles.fieldLabel}>Share as template</p>
          <div className={styles.plazaRow}>
            <div className={styles.plazaCopy}>
              <p className={styles.plazaHint}>Let others use it for free.</p>
              <p className={styles.hint}>
                Do not share if your canvas contains sensitive metrics.
              </p>
            </div>
            <button
              aria-checked={sharedToPlaza}
              aria-label="Share as template"
              className={`${styles.switch}${sharedToPlaza ? ` ${styles.switchOn}` : ''}`}
              disabled={loading || plazaBusy}
              onClick={() => {
                void handlePlazaChange(!sharedToPlaza);
              }}
              role="switch"
              type="button"
            >
              <span className={styles.switchKnob} />
            </button>
          </div>
          {plazaStatus ? (
            <p
              className={`${styles.status} ${
                plazaStatus.kind === 'ok' ? styles.statusOk : styles.statusError
              }`}
            >
              {plazaStatus.message}
            </p>
          ) : null}
        </div>
      </div>
    </section>
  );
}
