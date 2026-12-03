import { ArrowDownLeft, Check, ReceiptText, X } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { fetchTopupHistory, TOPUP_HISTORY_PAGE_SIZE, type TopupHistoryItem } from '../../lib/topupHistory';
import styles from './TopupHistoryModal.module.css';

const number = new Intl.NumberFormat('en-US');
const usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
const statusLabels = { paid: 'Paid', partially_refunded: 'Partially refunded', refunded: 'Refunded' };

export function TopupHistoryModal({ onClose }: { onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const [page, setPage] = useState(1);
  const [retry, setRetry] = useState(0);
  const [items, setItems] = useState<TopupHistoryItem[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => element?.close();
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    setItems([]);
    void fetchTopupHistory(page, controller.signal)
      .then((result) => {
        if (controller.signal.aborted) return;
        setItems(result.items);
        setTotal(result.total);
      })
      .catch((thrown: unknown) => {
        if (!controller.signal.aborted) setError(thrown instanceof Error ? thrown.message : 'Could not load top-up history.');
      })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [page, retry]);

  const totalPages = Math.max(1, Math.ceil(total / TOPUP_HISTORY_PAGE_SIZE));

  return createPortal(
    <dialog
      aria-labelledby={titleId}
      className={styles.dialog}
      onCancel={(event) => { event.preventDefault(); onClose(); }}
      ref={dialog}
    >
      <header className={styles.header}>
        <div className={styles.headingIcon}><ReceiptText aria-hidden="true" size={22} /></div>
        <div><h2 id={titleId}>Top-up history</h2><p>Your credit purchases and refunds.</p></div>
        <button aria-label="Close top-up history" className={styles.close} onClick={onClose} type="button"><X aria-hidden="true" size={18} /></button>
      </header>
      <div aria-busy={loading} className={styles.body}>
        {loading && <p className={styles.message} role="status">Loading purchases…</p>}
        {error && <div className={styles.message} role="alert"><p>{error}</p><button className={styles.retry} onClick={() => setRetry((value) => value + 1)} type="button">Try again</button></div>}
        {!loading && !error && items.length === 0 && <div className={styles.message}><ReceiptText aria-hidden="true" size={30} /><p>No top-ups yet.</p><span>Completed purchases will appear here.</span></div>}
        {items.length > 0 && <ul className={styles.list}>
          {items.map((item) => <li className={styles.purchase} key={item.id}>
            <div className={styles.pack}>
              <strong>{item.packName}</strong>
              <span>{number.format(item.credits)} credits</span>
              <time dateTime={item.paidAt}>{new Date(item.paidAt).toLocaleString()}</time>
            </div>
            <div className={styles.payment}>
              <strong>{usd.format(item.amountCents / 100)}</strong>
              <span className={item.status === 'paid' ? styles.paid : styles.refunded}>
                {item.status === 'paid' ? <Check aria-hidden="true" size={12} /> : <ArrowDownLeft aria-hidden="true" size={12} />}
                {statusLabels[item.status]}
              </span>
              {item.refundedCents > 0 && <small>{usd.format(item.refundedCents / 100)} refunded</small>}
            </div>
          </li>)}
        </ul>}
      </div>
      <footer className={styles.footer}>
        <span>{total} purchase{total === 1 ? '' : 's'} · USD</span>
        <nav aria-label="Top-up history pages" className={styles.pagination}>
          <button disabled={page <= 1 || loading} onClick={() => setPage((value) => value - 1)} type="button">Previous</button>
          <span>{page} / {totalPages}</span>
          <button disabled={page >= totalPages || loading || !!error} onClick={() => setPage((value) => value + 1)} type="button">Next</button>
        </nav>
      </footer>
    </dialog>, document.body,
  );
}
