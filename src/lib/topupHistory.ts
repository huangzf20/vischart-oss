import { authHeaders } from './apiAuth';

export const TOPUP_HISTORY_PAGE_SIZE = 10;

export type TopupHistoryItem = {
  id: string;
  packName: string;
  credits: number;
  amountCents: number;
  refundedCents: number;
  paidAt: string;
  status: 'paid' | 'partially_refunded' | 'refunded';
};

export type TopupHistoryPage = {
  items: TopupHistoryItem[];
  page: number;
  pageSize: number;
  total: number;
};

export async function fetchTopupHistory(page: number, signal: AbortSignal): Promise<TopupHistoryPage> {
  const query = new URLSearchParams({ page: String(page), pageSize: String(TOPUP_HISTORY_PAGE_SIZE) });
  const response = await fetch(`/api/credits/topups?${query}`, {
    headers: await authHeaders(), signal, cache: 'no-store',
  });
  const payload = await response.json() as TopupHistoryPage & { message?: string };
  if (!response.ok) throw new Error(payload.message ?? 'Could not load top-up history.');
  return payload;
}
