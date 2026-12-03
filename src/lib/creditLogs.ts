import { authHeaders } from './apiAuth';
import type { AiRequestType } from './creditsStore';

/**
 * Paginated AI request history behind the account menu.
 * Author: Mike
 */
export const CREDIT_LOGS_PAGE_SIZE = 10;

export type AiRequestLog = {
  createdAt: string;
  creditsSpent: number;
  id: string;
  quantity: number;
  status: 'failed' | 'succeeded';
  type: AiRequestType;
};

export type CreditLogPage = {
  items: AiRequestLog[];
  page: number;
  pageSize: number;
  total: number;
};

export async function fetchCreditLogs(
  page: number,
  pageSize: number = CREDIT_LOGS_PAGE_SIZE,
): Promise<CreditLogPage> {
  const query = new URLSearchParams({ page: String(page), pageSize: String(pageSize) });
  const response = await fetch(`/api/credits/logs?${query.toString()}`, {
    headers: await authHeaders(),
  });

  const payload = (await response.json()) as Partial<CreditLogPage> & { message?: string };
  if (!response.ok) {
    throw new Error(payload.message ?? 'Could not load credit history.');
  }

  return {
    items: payload.items ?? [],
    page: payload.page ?? page,
    pageSize: payload.pageSize ?? pageSize,
    total: payload.total ?? 0,
  };
}

export function totalCreditLogPages(total: number, pageSize: number): number {
  return Math.max(1, Math.ceil(total / Math.max(1, pageSize)));
}
