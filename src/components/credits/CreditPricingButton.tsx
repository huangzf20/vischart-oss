import { Check, ChevronDown, Gem, LoaderCircle, Sparkles, X, Zap } from 'lucide-react';
import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { authHeaders } from '../../lib/apiAuth';
import { PRICING_LINK, PRIVACY_ROUTE, REFUND_POLICY_ROUTE, TERMS_ROUTE } from '../../lib/appRoutes';
import {
  CREDIT_COSTS,
  CREDIT_PACKS,
  isTopupId,
  TOPUP_RETURN_PARAM,
  type CreditPack,
  type TopupMode,
} from '../../lib/creditPricing';
import { refreshCredits } from '../../lib/creditsStore';
import { CREDIT_COST_LABELS, CREDIT_COST_ORDER } from './creditLabels';
import { CreditsBadge } from './CreditsBadge';
import styles from './CreditPricingButton.module.css';

const number = new Intl.NumberFormat('en-US');
const usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
const featureLabels = {
  ...CREDIT_COST_LABELS,
  image_edit: 'Image edit, enhance, expand or restyle',
  image_utility: 'Remove background, vectorize or upscale',
};

type Props = {
  compact?: boolean;
  onSignIn?: () => void;
  signedIn: boolean;
};

type CheckoutStatus = 'pending' | 'paid' | 'partially_refunded' | 'refunded';
type PaymentReceipt = { status: Exclude<CheckoutStatus, 'pending'>; credits: number; balance: number | null };
const packIcons = { starter: Sparkles, standard: Zap, value: Gem };

const RETURN_STORAGE_KEY = 'vischart:credit-topup-return';

function getReturnId(signedIn: boolean) {
  const id = new URL(window.location.href).searchParams.get(TOPUP_RETURN_PARAM)
    ?? (signedIn ? window.sessionStorage.getItem(RETURN_STORAGE_KEY) : null);
  return isTopupId(id) ? id : null;
}

export function CreditPricingButton({ compact, onSignIn, signedIn }: Props) {
  const [returnId, setReturnId] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<PaymentReceipt | null>(null);
  const [returnHidden, setReturnHidden] = useState(false);
  const [open, setOpen] = useState(() =>
    typeof window !== 'undefined' && `${window.location.pathname}${window.location.hash}` === PRICING_LINK,
  );
  const titleId = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const id = getReturnId(signedIn);
    if (id) {
      window.sessionStorage.setItem(RETURN_STORAGE_KEY, id);
      setReturnId(id);
      setOpen(false);
    }
  }, [signedIn]);

  useEffect(() => {
    if (!open || !dialog.current) return;
    const element = dialog.current;
    element.showModal();
    return () => element.close();
  }, [open]);

  function close() {
    dialog.current?.close();
    trigger.current?.focus();
    setOpen(false);
    if (window.location.hash === '#pricing') {
      window.history.replaceState(window.history.state, '', window.location.pathname + window.location.search);
    }
  }

  const clearReturn = useCallback(() => {
    const url = new URL(window.location.href);
    url.searchParams.delete(TOPUP_RETURN_PARAM);
    if (url.hash === '#pricing') url.hash = '';
    window.history.replaceState(window.history.state, '', url);
    window.sessionStorage.removeItem(RETURN_STORAGE_KEY);
    setReturnId(null);
  }, []);

  const paymentSettled = useCallback((result: PaymentReceipt) => {
    if (!returnHidden) {
      dialog.current?.close();
      setOpen(false);
      setReceipt(result);
    }
    clearReturn();
  }, [clearReturn, returnHidden]);

  useEffect(() => {
    if (!signedIn) setReceipt(null);
  }, [signedIn]);

  function signInForPayment() {
    if (returnId) window.sessionStorage.setItem(RETURN_STORAGE_KEY, returnId);
    dialog.current?.close();
    setOpen(false);
    onSignIn?.();
  }

  return (
    <div className={styles.control}>
      {signedIn && <CreditsBadge compact={compact} buttonRef={trigger} onClick={() => { setReceipt(null); if (returnId) setReturnHidden(true); setOpen(true); }} />}
      {returnId && (
        <PaymentStatus
          id={returnId}
          onSignIn={onSignIn ? signInForPayment : undefined}
          signedIn={signedIn}
          onSettled={paymentSettled}
          hidden={returnHidden}
          onDismiss={() => setReturnHidden(true)}
        />
      )}
      {receipt && (
        <div className={styles.paymentNotification}>
          <span className={styles.receiptIcon}><Check aria-hidden="true" size={20} /></span>
          <div role="status">
            <strong>{receipt.status === 'paid' ? `${number.format(receipt.credits)} credits added` : receipt.status === 'partially_refunded' ? 'Payment partially refunded' : 'Payment refunded'}</strong>
            <p>{receipt.balance === null ? 'Your payment has been confirmed.' : `Balance: ${number.format(receipt.balance)} credits`}</p>
          </div>
          <button aria-label="Dismiss payment notification" className={styles.close} onClick={() => setReceipt(null)} type="button"><X aria-hidden="true" size={17} /></button>
        </div>
      )}
      {open && (
        <dialog
          aria-labelledby={titleId}
          className={styles.dialog}
          onCancel={(event) => {
            event.preventDefault();
            close();
          }}
          ref={dialog}
        >
          <div className={styles.header}>
            <div>
              <h2 id={titleId}>Add credits</h2>
              <p>One-time purchase. Use across all AI tools.</p>
            </div>
            <button aria-label="Close pricing" className={styles.close} onClick={close} type="button">
              <X aria-hidden="true" size={20} />
            </button>
          </div>
          <CreditPacks
            onSignIn={onSignIn ? signInForPayment : undefined}
            signedIn={signedIn}
          />
          <details className={styles.usage}>
            <summary>Credit usage <ChevronDown aria-hidden="true" size={16} /></summary>
            <table>
              <thead>
                <tr>
                  <th scope="col">Feature</th>
                  <th scope="col">Credits</th>
                </tr>
              </thead>
              <tbody>
                {CREDIT_COST_ORDER.map((type) => {
                  const cost = CREDIT_COSTS[type];
                  return (
                    <tr key={type}>
                      <th scope="row">{featureLabels[type]}</th>
                      <td>{cost}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <p>Compose is charged per page. Other tools are charged per use.</p>
          </details>
          <footer className={styles.purchasePolicy}>
            <a href={REFUND_POLICY_ROUTE} target="_blank" rel="noopener noreferrer">7-day refunds for unused packs</a>
            <div>
              <a href={TERMS_ROUTE} target="_blank" rel="noopener noreferrer">Terms</a>
              <a href={PRIVACY_ROUTE} target="_blank" rel="noopener noreferrer">Privacy</a>
            </div>
          </footer>
        </dialog>
      )}
    </div>
  );
}

function CreditPacks({ onSignIn, signedIn }: Pick<Props, 'onSignIn' | 'signedIn'>) {
  const [mode, setMode] = useState<TopupMode | null | undefined>(undefined);
  const [pending, setPending] = useState<CreditPack['id'] | null>(null);
  const request = useRef<AbortController | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    fetch('/api/credits/checkout', { signal: controller.signal })
      .then(async (response) => {
        const result = response.ok ? await response.json() as { mode: TopupMode | null } : null;
        if (!controller.signal.aborted) setMode(result?.mode ?? null);
      })
      .catch(() => {
        if (!controller.signal.aborted) setMode(null);
      });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    function resetAfterReturn(event: PageTransitionEvent) {
      if (!event.persisted) return;
      request.current?.abort();
      request.current = null;
      setPending(null);
    }
    window.addEventListener('pageshow', resetAfterReturn);
    return () => {
      window.removeEventListener('pageshow', resetAfterReturn);
      request.current?.abort();
      request.current = null;
    };
  }, []);

  async function choose(pack: CreditPack) {
    if (request.current) return;
    if (!signedIn) {
      onSignIn?.();
      return;
    }
    const controller = new AbortController();
    request.current = controller;
    setPending(pack.id);
    setError(null);
    const timeout = window.setTimeout(() => controller.abort(), 15_000);
    try {
      const response = await fetch('/api/credits/checkout', {
        method: 'POST',
        headers: await authHeaders({ 'content-type': 'application/json' }),
        body: JSON.stringify({ packId: pack.id }),
        signal: controller.signal,
      });
      const result = await response.json() as { checkoutUrl?: string; message?: string };
      if (request.current !== controller) return;
      if (!response.ok || !result.checkoutUrl) {
        setError(result.message ?? 'Could not open checkout. Try again.');
        return;
      }
      window.location.assign(result.checkoutUrl);
    } catch {
      if (request.current === controller) {
        setError('Could not open checkout. Please try again.');
      }
    } finally {
      window.clearTimeout(timeout);
      if (request.current === controller) {
        request.current = null;
        setPending(null);
      }
    }
  }

  return (
    <section aria-label="Credit packs" className={styles.packsSection}>
      {mode === 'test' && <p className={styles.notice}>Test checkout · no real payment</p>}
      {mode === null && <p className={styles.notice}>Credit top-ups are currently unavailable.</p>}
      <div className={styles.packs}>
        {CREDIT_PACKS.map((pack) => {
          const Icon = packIcons[pack.id];
          return (
          <div className={styles.pack} key={pack.id}>
            <div className={styles.packHeading}>
              <span className={styles.packIcon}><Icon aria-hidden="true" size={21} strokeWidth={1.8} /></span>
              <h3>{pack.name}</h3>
            </div>
            <p className={styles.quantity}>{number.format(pack.credits)}<small>credits</small></p>
            <p className={styles.unitPrice}>{usd.format(pack.priceCents / pack.credits)} / 100 credits</p>
            <button
              aria-label={signedIn ? `Buy ${number.format(pack.credits)} credits for ${usd.format(pack.priceCents / 100)}` : `Sign in to buy ${pack.name}`}
              disabled={!mode || pending !== null}
              onClick={() => void choose(pack)}
              type="button"
            >
              {pending === pack.id
                ? <><LoaderCircle aria-hidden="true" className={styles.spinner} size={15} />Opening…</>
                : <span className={styles.buyLabel}>Buy for <strong className={styles.buyAmount}>{usd.format(pack.priceCents / 100)}</strong></span>}
            </button>
          </div>
          );
        })}
      </div>
      <p className={styles.taxNote}>Prices in USD. Taxes calculated at checkout.</p>
      {error && <p className={styles.error} role="alert">{error}</p>}
    </section>
  );
}

function PaymentStatus({ id, onSignIn, signedIn, onSettled, onDismiss, hidden }: {
  id: string;
  onSignIn?: () => void;
  signedIn: boolean;
  onSettled: (receipt: PaymentReceipt) => void;
  onDismiss: () => void;
  hidden: boolean;
}) {
  const [message, setMessage] = useState('Checking payment confirmation…');

  useEffect(() => {
    if (!signedIn) return;
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;

    async function check(attempt: number) {
      try {
        const response = await fetch(`/api/credits/checkout?id=${id}`, {
          headers: await authHeaders(),
          signal: controller.signal,
        });
        if (controller.signal.aborted) return;
        if (response.status === 404) {
          setMessage('This checkout was not found in the signed-in account.');
          return;
        }
        if (response.ok) {
          const result = await response.json() as { status: CheckoutStatus; credits: number };
          if (controller.signal.aborted) return;
          if (result.status === 'paid' || result.status === 'refunded' || result.status === 'partially_refunded') {
            const balance = await refreshCredits({ fresh: true });
            if (!controller.signal.aborted) onSettled({ status: result.status, credits: result.credits, balance });
            return;
          }
        }
      } catch {
        if (controller.signal.aborted) return;
      }

      if (attempt < 10) {
        timer = setTimeout(() => void check(attempt + 1), 2_000);
      } else {
        setMessage('Still waiting for payment confirmation. Refresh this page to check again.');
      }
    }

    void check(1);
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [id, signedIn, onSettled]);

  if (hidden) return null;
  return (
    <div className={styles.paymentNotification}>
      <span role="status">{signedIn ? message : 'Sign in to check the status of your payment.'}</span>
      {!signedIn && onSignIn && (
        <button className={styles.statusSignIn} onClick={onSignIn} type="button">Sign in</button>
      )}
      <button aria-label="Dismiss payment notification" className={styles.close} onClick={onDismiss} type="button"><X aria-hidden="true" size={17} /></button>
    </div>
  );
}
