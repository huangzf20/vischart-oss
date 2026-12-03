// @vitest-environment happy-dom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { expect, it, vi } from 'vitest';
import { clearCredits, refreshCredits, useCredits } from './creditsStore';

vi.mock('./apiAuth', () => ({ authHeaders: async () => ({}) }));

it('refreshes the confirmed balance after an older in-flight balance read', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  const reads: Array<(response: Response) => void> = [];
  vi.stubGlobal('fetch', () => new Promise<Response>((resolve) => reads.push(resolve)));
  function Balance() { return <span>{useCredits().balance}</span>; }
  const container = document.createElement('div');
  const root = createRoot(container);
  try {
    clearCredits();
    await act(async () => root.render(<Balance />));
    const old = refreshCredits();
    await vi.waitFor(() => expect(reads).toHaveLength(1));
    const paid = refreshCredits({ fresh: true });
    await act(async () => { reads[0](Response.json({ balance: 100 })); await old; });
    await vi.waitFor(() => expect(reads).toHaveLength(2), { timeout: 200 });
    await act(async () => { reads[1](Response.json({ balance: 1100 })); await paid; });
    expect(container.textContent).toBe('1100');
  } finally {
    await act(async () => root.unmount());
    clearCredits();
    vi.unstubAllGlobals();
  }
});

it('keeps the new account balance when a previous account response arrives late', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  const reads: Array<(response: Response) => void> = [];
  vi.stubGlobal('fetch', () => new Promise<Response>((resolve) => reads.push(resolve)));
  function Balance() { return <span>{useCredits().balance}</span>; }
  const container = document.createElement('div');
  const root = createRoot(container);
  try {
    clearCredits();
    await act(async () => root.render(<Balance />));
    const previousAccount = refreshCredits();
    await vi.waitFor(() => expect(reads).toHaveLength(1));
    await act(async () => clearCredits());
    const currentAccount = refreshCredits();
    await vi.waitFor(() => expect(reads).toHaveLength(2));
    await act(async () => { reads[1](Response.json({ balance: 700 })); await currentAccount; });
    await act(async () => { reads[0](Response.json({ balance: 100 })); await previousAccount; });
    expect(container.textContent).toBe('700');
  } finally {
    await act(async () => root.unmount());
    clearCredits();
    vi.unstubAllGlobals();
  }
});
