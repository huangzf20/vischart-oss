import { X } from 'lucide-react';
import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { createPortal } from 'react-dom';
import { submitFeedback } from '../../lib/submitFeedback';
import { supabase } from '../../lib/supabase';
import styles from './FeedbackModal.module.css';

/**
 * In-app feedback form. Visual chrome mirrors CreditHistoryModal.
 * Author: Mike
 */

const SUCCESS_CLOSE_MS = 1500;

type FeedbackModalProps = {
  defaultEmail?: string;
  onClose: () => void;
};

export function FeedbackModal({ defaultEmail = '', onClose }: FeedbackModalProps) {
  const titleId = useId();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [email, setEmail] = useState(defaultEmail);
  const [content, setContent] = useState('');
  const [attachment, setAttachment] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [succeeded, setSucceeded] = useState(false);

  useEffect(() => {
    if (defaultEmail || !supabase) {
      return;
    }
    let cancelled = false;
    void supabase.auth.getUser().then(({ data }) => {
      if (!cancelled && data.user?.email) {
        setEmail((current) => current || data.user!.email!);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [defaultEmail]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  useEffect(() => {
    if (!succeeded) {
      return;
    }
    const timer = window.setTimeout(() => {
      onClose();
    }, SUCCESS_CLOSE_MS);
    return () => window.clearTimeout(timer);
  }, [onClose, succeeded]);

async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (isSubmitting || succeeded) {
      return;
    }
    setError(null);
    setIsSubmitting(true);
    try {
      await submitFeedback({ email, content, attachment });
      setSucceeded(true);
    } catch (thrown: unknown) {
      setError(thrown instanceof Error ? thrown.message : 'Could not submit feedback.');
    } finally {
      setIsSubmitting(false);
    }
  }

  return createPortal(
    <div className={styles.backdrop} onClick={onClose} role="presentation">
      <section
        aria-labelledby={titleId}
        aria-modal="true"
        className={styles.modal}
        onClick={(event) => event.stopPropagation()}
        role="dialog"
      >
        <header className={styles.header}>
          <h2 id={titleId}>Send feedback</h2>
          <button aria-label="Close" onClick={onClose} type="button">
            <X size={16} />
          </button>
        </header>

        {succeeded ? (
          <div className={styles.body}>
            <div className={styles.success}>
              <strong>Thank you!</strong>
              <p>Your feedback helps us improve VisChart.</p>
            </div>
          </div>
        ) : (
          <form onSubmit={(event) => void handleSubmit(event)}>
            <div className={styles.body}>
              <div className={styles.form}>
                <div className={styles.field}>
                  <label htmlFor="feedback-email">Email</label>
                  <input
                    autoComplete="email"
                    disabled={isSubmitting}
                    id="feedback-email"
                    onChange={(event) => setEmail(event.target.value)}
                    placeholder="Your email address, so we can follow up"
                    required
                    type="email"
                    value={email}
                  />
                </div>

                <div className={styles.field}>
                  <label htmlFor="feedback-content">Message</label>
                  <textarea
                    disabled={isSubmitting}
                    id="feedback-content"
                    onChange={(event) => setContent(event.target.value)}
                    placeholder="Any issues and suggestions"
                    required
                    value={content}
                  />
                </div>

                <div className={styles.field}>
                  <label htmlFor="feedback-attachment">Attachment (optional)</label>
                  <div className={styles.fileRow}>
                    <button
                      className={styles.fileButton}
                      disabled={isSubmitting}
                      onClick={() => fileInputRef.current?.click()}
                      type="button"
                    >
                      Choose file
                    </button>
                    <input
                      accept="*/*"
                      hidden
                      id="feedback-attachment"
                      onChange={(event) => {
                        const next = event.target.files?.[0] ?? null;
                        setAttachment(next);
                        setError(null);
                      }}
                      ref={fileInputRef}
                      type="file"
                    />
                    {attachment ? (
                      <>
                        <span className={styles.fileName}>{attachment.name}</span>
                        <button
                          className={styles.clearFile}
                          disabled={isSubmitting}
                          onClick={() => {
                            setAttachment(null);
                            if (fileInputRef.current) {
                              fileInputRef.current.value = '';
                            }
                          }}
                          type="button"
                        >
                          Remove
                        </button>
                      </>
                    ) : (
                      <span className={styles.fileName}>No file selected</span>
                    )}
                  </div>
                  <p className={styles.hint}>One file, up to 10 MB.</p>
                </div>

                {error ? (
                  <p className={styles.error} role="alert">
                    {error}
                  </p>
                ) : null}
              </div>
            </div>

            <footer className={styles.footer}>
              <button className={styles.submit} disabled={isSubmitting} type="submit">
                {isSubmitting ? 'Sending…' : 'Send feedback'}
              </button>
            </footer>
          </form>
        )}
      </section>
    </div>,
    document.body,
  );
}
