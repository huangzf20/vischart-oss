// @vitest-environment happy-dom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { TopupHistoryModal } from './TopupHistoryModal';

vi.mock('../../lib/apiAuth', () => ({ authHeaders: async () => ({ authorization: 'Bearer buyer-token' }) }));
let root: Root;
let container: HTMLDivElement;
let fetchResult: (url: string) => Response;
const first = { id: 'one', packName: 'Starter', credits: 1000, amountCents: 899, refundedCents: 0, paidAt: '2026-11-12T02:00:00Z', status: 'paid' };

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  fetchResult = () => Response.json({ items: [first], page: 1, pageSize: 10, total: 1 });
  vi.stubGlobal('fetch', (url: string) => Promise.resolve(fetchResult(url)));
  container = document.createElement('div'); document.body.append(container); root = createRoot(container);
});
afterEach(async () => {
  await act(async () => root.unmount()); container.remove(); vi.unstubAllGlobals();
});
function button(text: string) {
  return Array.from(document.querySelectorAll('button')).find((item) => item.textContent === text)!;
}

it('shows purchased credits and converts cents to USD while retaining refund details', async () => {
  fetchResult = () => Response.json({ items: [first, { ...first, id: 'partial', status: 'partially_refunded', refundedCents: 100 }, { ...first, id: 'full', status: 'refunded', refundedCents: 899 }], page: 1, pageSize: 10, total: 3 });
  await act(async () => root.render(<TopupHistoryModal onClose={() => {}} />));
  const dialog = document.querySelector('dialog')!;
  expect(dialog.open).toBe(true);
  expect(dialog.textContent).toContain('1,000');
  expect(dialog.textContent).toContain('$8.99');
  expect(dialog.textContent).toContain('Partially refunded');
  expect(dialog.textContent).toContain('$1.00 refunded');
  expect(dialog.textContent).toContain('Refunded');
});

it('loads the next page instead of continuing to show the prior purchase', async () => {
  fetchResult = (url) => Response.json({ items: [{ ...first, packName: url.includes('page=2') ? 'Standard' : 'Starter' }], page: url.includes('page=2') ? 2 : 1, pageSize: 10, total: 11 });
  await act(async () => root.render(<TopupHistoryModal onClose={() => {}} />));
  await act(async () => button('Next').click());
  expect(document.querySelector('dialog')!.textContent).toContain('Standard');
  expect(document.querySelector('dialog')!.textContent).not.toContain('Starter');
  expect(button('Next').disabled).toBe(true);
  expect(button('Previous').disabled).toBe(false);
});

it('allows a failed history load to retry and then displays the empty state', async () => {
  fetchResult = () => Response.json({ message: 'Could not load top-up history.' }, { status: 500 });
  await act(async () => root.render(<TopupHistoryModal onClose={() => {}} />));
  expect(document.querySelector('[role="alert"]')?.textContent).toContain('Could not load');
  fetchResult = () => Response.json({ items: [], page: 1, pageSize: 10, total: 0 });
  await act(async () => button('Try again').click());
  expect(document.querySelector('dialog')!.textContent).toContain('No top-ups yet');
});
