import { X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  CREDIT_LOGS_PAGE_SIZE,
  fetchCreditLogs,
  totalCreditLogPages,
  type AiRequestLog,
} from '../../lib/creditLogs';
import { CREDIT_LOG_LABELS } from './creditLabels';
import styles from './CreditHistoryModal.module.css';

/**
 * Paginated list of AI requests and what each one cost.
 * Author: Mike
 */
function formatType(log: AiRequestLog): string {
  const label = CREDIT_LOG_LABELS[log.type] ?? log.type;
  return log.type === 'compose_pages' && log.quantity > 0
    ? `${label} · ${log.quantity} page${log.quantity === 1 ? '' : 's'}`
    : label;
}

function formatTime(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString();
}

type CreditHistoryModalProps = {
  onClose: () => void;
};

export function CreditHistoryModal({ onClose }: CreditHistoryModalProps) {
  const [page, setPage] = useState(1);
  const [items, setItems] = useState<AiRequestLog[]>([]);
  const [total, setTotal] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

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
    let isMounted = true;
    setIsLoading(true);
    setError(null);

    fetchCreditLogs(page)
      .then((result) => {
        if (!isMounted) return;
        setItems(result.items);
        setTotal(result.total);
      })
      .catch((thrown: unknown) => {
        if (!isMounted) return;
        setError(thrown instanceof Error ? thrown.message : 'Could not load credit history.');
      })
      .finally(() => {
        if (isMounted) setIsLoading(false);
      });

    return () => {
      isMounted = false;
    };
  }, [page]);

  const totalPages = totalCreditLogPages(total, CREDIT_LOGS_PAGE_SIZE);

  return createPortal(
    <div className={styles.backdrop} onClick={onClose} role="presentation">
      <section
        aria-labelledby="credit-history-title"
        aria-modal="true"
        className={styles.modal}
        onClick={(event) => event.stopPropagation()}
        role="dialog"
      >
        <header className={styles.header}>
          <h2 id="credit-history-title">Credit history</h2>
          <button aria-label="Close" onClick={onClose} type="button">
            <X size={16} />
          </button>
        </header>

        <div className={styles.body}>
          {error ? <p className={styles.message}>{error}</p> : null}
          {!error && isLoading && items.length === 0 ? (
            <p className={styles.message}>Loading…</p>
          ) : null}
          {!error && !isLoading && items.length === 0 ? (
            <p className={styles.message}>No AI requests yet.</p>
          ) : null}

          {items.length > 0 ? (
            <table className={styles.table}>
              <thead>
                <tr>
                  <th scope="col">Time</th>
                  <th scope="col">Type</th>
                  <th scope="col">Status</th>
                  <th className={styles.numeric} scope="col">
                    Credits
                  </th>
                </tr>
              </thead>
              <tbody>
                {items.map((log) => (
                  <tr key={log.id}>
                    <td>{formatTime(log.createdAt)}</td>
                    <td>{formatType(log)}</td>
                    <td>
                      <span
                        className={
                          log.status === 'succeeded' ? styles.succeeded : styles.failed
                        }
                      >
                        {log.status === 'succeeded' ? 'Succeeded' : 'Failed'}
                      </span>
                    </td>
                    <td className={styles.numeric}>{log.creditsSpent}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : null}
        </div>

        <footer className={styles.footer}>
          <span>
            {total} request{total === 1 ? '' : 's'}
          </span>
          <nav aria-label="Credit history pages" className={styles.pagination}>
            <button
              disabled={page <= 1 || isLoading}
              onClick={() => setPage((current) => Math.max(1, current - 1))}
              type="button"
            >
              Previous
            </button>
            <span>
              Page {page} of {totalPages}
            </span>
            <button
              disabled={page >= totalPages || isLoading}
              onClick={() => setPage((current) => Math.min(totalPages, current + 1))}
              type="button"
            >
              Next
            </button>
          </nav>
        </footer>
      </section>
    </div>,
    document.body,
  );
}
