// @vitest-environment happy-dom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { CreditPricingButton } from './CreditPricingButton';
import { refreshCredits } from '../../lib/creditsStore';

vi.mock('../../lib/apiAuth', () => ({ authHeaders: async (headers = {}) => headers }));
vi.mock('../../lib/creditsStore', () => ({
  refreshCredits: vi.fn(async () => 10020),
  useCredits: () => ({ balance: 10020, costs: null }),
}));

let container: HTMLDivElement;
let root: Root;
let purchases: string[];
let finishCheckout: (response: Response) => void;
let navigate: ReturnType<typeof vi.spyOn>;

beforeEach(async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  window.history.replaceState({}, '', '/');
  window.sessionStorage.clear();
  vi.mocked(refreshCredits).mockResolvedValue(10020);
  purchases = [];
  navigate = vi.spyOn(window.location, 'assign').mockImplementation(() => {});
  vi.stubGlobal('fetch', async (_url: string, init?: RequestInit) => {
    if (init?.method !== 'POST') return Response.json({ mode: 'prod' });
    purchases.push(JSON.parse(String(init.body)).packId);
    return new Promise<Response>((resolve) => { finishCheckout = resolve; });
  });
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
  await act(async () => root.render(<CreditPricingButton signedIn />));
  await act(async () => container.querySelector<HTMLButtonElement>('button[aria-label="Add credits. Balance: 10,020 credits"]')!.click());
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function buyButton() {
  return container.querySelector<HTMLButtonElement>('[aria-label="Credit packs"] button')!;
}

it('opens a newly created checkout immediately and creates another after returning', async () => {
  await act(async () => { buyButton().click(); buyButton().click(); });
  expect(purchases).toEqual(['starter']);
  expect(buyButton().disabled).toBe(true);
  await act(async () => finishCheckout(Response.json({ checkoutUrl: 'https://pancake.waffo.ai/store/vischart/checkout/first' })));
  expect(navigate).toHaveBeenLastCalledWith('https://pancake.waffo.ai/store/vischart/checkout/first');
  await act(async () => window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })));
  await act(async () => buyButton().click());
  expect(purchases).toEqual(['starter', 'starter']);
  await act(async () => finishCheckout(Response.json({ checkoutUrl: 'https://pancake.waffo.ai/store/vischart/checkout/second' })));
  expect(navigate).toHaveBeenLastCalledWith('https://pancake.waffo.ai/store/vischart/checkout/second');
});

it('lets the buyer retry when checkout creation fails', async () => {
  await act(async () => buyButton().click());
  await act(async () => finishCheckout(Response.json({ message: 'Please try again.' }, { status: 503 })));
  expect(container.querySelector('[role="alert"]')?.textContent).toContain('Please try again.');
  expect(buyButton().disabled).toBe(false);
  expect(navigate).not.toHaveBeenCalled();
  await act(async () => buyButton().click());
  expect(purchases).toEqual(['starter', 'starter']);
});

it('does not redirect after the buyer closes the dialog during a request', async () => {
  await act(async () => buyButton().click());
  await act(async () => container.querySelector<HTMLButtonElement>('button[aria-label="Close pricing"]')!.click());
  await act(async () => finishCheckout(Response.json({ checkoutUrl: 'https://pancake.waffo.ai/store/vischart/checkout/late' })));
  expect(navigate).not.toHaveBeenCalled();
});

it('preserves the returning order when signing in to check payment', async () => {
  const intent = 'fe9b539b-b273-4217-b25f-eef138a303fb';
  const onSignIn = vi.fn();
  window.history.replaceState({}, '', '/?credit_topup=' + intent);
  await act(async () => root.render(<CreditPricingButton signedIn={false} onSignIn={onSignIn} />));
  await act(async () => Array.from(container.querySelectorAll('button')).find(button => button.textContent === 'Sign in')!.click());
  expect(onSignIn).toHaveBeenCalledOnce();
  expect(window.sessionStorage.getItem('vischart:credit-topup-return')).toBe(intent);
  window.sessionStorage.clear();
});

it('remembers the payment when sign-in starts outside the payment notification', async () => {
  const intent = 'fe9b539b-b273-4217-b25f-eef138a303fb';
  window.history.replaceState({}, '', '/?credit_topup=' + intent);
  await act(async () => root.render(<CreditPricingButton signedIn={false} />));
  expect(window.sessionStorage.getItem('vischart:credit-topup-return')).toBe(intent);
  window.history.replaceState({}, '', '/');
  vi.stubGlobal('fetch', async () => Response.json({ status: 'paid', credits: 1000 }));
  await act(async () => root.render(<CreditPricingButton signedIn />));
  expect(container.querySelector('[role="status"]')?.textContent).toContain('1,000 credits added');
});

async function returnFromPayment(status: string) {
  await act(async () => root.unmount());
  window.history.replaceState({}, '', '/?credit_topup=fe9b539b-b273-4217-b25f-eef138a303fb');
  vi.stubGlobal('fetch', async () => Response.json({ status, credits: 1000 }));
  root = createRoot(container);
  await act(async () => root.render(<CreditPricingButton signedIn />));
}

it('uses the formatted balance as the only top-up trigger', () => {
  expect(container.querySelector('button[aria-label="Pricing"]')).toBeNull();
  expect(container.querySelector('button[aria-haspopup="dialog"]')?.textContent).toContain('10,020');
});

it('closes the purchase dialog and shows the added credits and refreshed balance after payment', async () => {
  await returnFromPayment('paid');
  expect(container.querySelector('dialog')).toBeNull();
  expect(container.querySelector('[role="status"]')?.textContent).toContain('1,000 credits added');
  expect(container.querySelector('[role="status"]')?.textContent).toContain('Balance: 10,020 credits');
  expect(window.location.search).toBe('');
  expect(window.sessionStorage.getItem('vischart:credit-topup-return')).toBeNull();
});

it('never calls a pending or partially refunded payment a successful top-up', async () => {
  await returnFromPayment('pending');
  expect(container.querySelector('dialog')).toBeNull();
  expect(container.querySelector('[role="status"]')?.textContent).toContain('Checking payment');
  await returnFromPayment('partially_refunded');
  expect(container.querySelector('[role="status"]')?.textContent).toContain('partially refunded');
  expect(container.textContent).not.toContain('credits added');
});

it('does not present an old balance when the balance refresh fails', async () => {
  vi.mocked(refreshCredits).mockResolvedValue(null);
  await returnFromPayment('paid');
  expect(container.querySelector('[role="status"]')?.textContent).toContain('1,000 credits added');
  expect(container.querySelector('[role="status"]')?.textContent).not.toContain('Balance:');
});

it('keeps a new checkout open when an earlier returned payment settles late', async () => {
  await act(async () => root.unmount());
  window.history.replaceState({}, '', '/?credit_topup=fe9b539b-b273-4217-b25f-eef138a303fb');
  let settlePrevious!: (response: Response) => void;
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    if (url.includes('?id=')) return new Promise<Response>(resolve => { settlePrevious = resolve; });
    if (init?.method === 'POST') return new Promise<Response>(resolve => { finishCheckout = resolve; });
    return Response.json({ mode: 'prod' });
  });
  root = createRoot(container);
  await act(async () => root.render(<CreditPricingButton signedIn />));
  await act(async () => container.querySelector<HTMLButtonElement>('button[aria-haspopup="dialog"]')!.click());
  await act(async () => buyButton().click());
  await act(async () => settlePrevious(Response.json({ status: 'paid', credits: 1000 })));
  expect(container.querySelector('dialog')).not.toBeNull();
  await act(async () => finishCheckout(Response.json({ checkoutUrl: 'https://pancake.waffo.ai/store/vischart/checkout/new' })));
  expect(navigate).toHaveBeenCalledWith('https://pancake.waffo.ai/store/vischart/checkout/new');
});

it('lets the buyer retry after canceling the canvas unsaved-changes navigation prompt', async () => {
  await act(async () => buyButton().click());
  await act(async () => finishCheckout(Response.json({ checkoutUrl: 'https://pancake.waffo.ai/store/vischart/checkout/canceled' })));
  expect(navigate).toHaveBeenCalledOnce();
  expect(buyButton().disabled).toBe(false);
  await act(async () => buyButton().click());
  expect(purchases).toEqual(['starter', 'starter']);
});

it('keeps an active checkout when the initial page load finishes', async () => {
  await act(async () => buyButton().click());
  await act(async () => window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: false })));
  await act(async () => finishCheckout(Response.json({ checkoutUrl: 'https://pancake.waffo.ai/store/vischart/checkout/active' })));
  expect(navigate).toHaveBeenCalledOnce();
});
