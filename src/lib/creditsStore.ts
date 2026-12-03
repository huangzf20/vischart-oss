import { useSyncExternalStore } from 'react';
import { authHeaders } from './apiAuth';
import type { AiRequestType } from './creditPricing';
export type { AiRequestType } from './creditPricing';

/**
 * Shared credit balance for the topbars. AI endpoints report the post-request
 * balance through a response header, so the badge updates without a refetch.
 * Author: Mike
 */
export const CREDITS_BALANCE_HEADER = 'x-credits-balance';

export type CreditCosts = Record<AiRequestType, number>;

export type CreditsState = {
  balance: number | null;
  costs: CreditCosts | null;
};

let state: CreditsState = { balance: null, costs: null };
let inflight: Promise<number | null> | null = null;
let accountGeneration = 0;
const listeners = new Set<() => void>();

function setState(next: Partial<CreditsState>): void {
  state = { ...state, ...next };
  for (const listener of listeners) {
    listener();
  }
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function getSnapshot(): CreditsState {
  return state;
}

export function useCredits(): CreditsState {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}

export function setCreditBalance(balance: number): void {
  if (state.balance !== balance) {
    setState({ balance });
  }
}

export function clearCredits(): void {
  accountGeneration++;
  inflight = null;
  setState({ balance: null, costs: null });
}

/** Reads the balance an AI endpoint reported alongside its result. */
export function applyCreditsHeader(response: Response): void {
  const raw = response.headers.get(CREDITS_BALANCE_HEADER);
  if (raw === null) {
    return;
  }
  const balance = Number(raw);
  if (Number.isFinite(balance)) {
    setCreditBalance(balance);
  }
}

export async function refreshCredits({ fresh = false }: { fresh?: boolean } = {}): Promise<number | null> {
  const generation = accountGeneration;
  if (inflight) {
    const balance = await inflight;
    if (generation !== accountGeneration) return null;
    return fresh ? refreshCredits() : balance;
  }

  inflight = (async () => {
    try {
      const response = await fetch('/api/credits/summary', {
        headers: await authHeaders(),
      });
      if (!response.ok) {
        return null;
      }
      const payload = (await response.json()) as Partial<CreditsState>;
      if (generation === accountGeneration && typeof payload.balance === 'number') {
        setState({ balance: payload.balance, costs: payload.costs ?? state.costs });
        return payload.balance;
      }
    } catch (error) {
      console.error('[credits] Could not load balance', error);
    } finally {
      if (generation === accountGeneration) inflight = null;
    }
    return null;
  })();

  return inflight;
}
