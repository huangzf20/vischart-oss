/** Author: Mike */

import { getIconData } from '@iconify/utils/lib/icon-set/get-icon';
import { iconToSVG } from '@iconify/utils/lib/svg/build';
import { iconToHTML } from '@iconify/utils/lib/svg/html';
import type { IconifyJSON } from '@iconify/types';
import { isIconifyIconSrc } from './iconifyIcons';

type PendingIcon = { name: string; resolve: (markup: string | null) => void };
type Batch = { prefix: string; icons: PendingIcon[] };

const API = 'https://api.iconify.design';
const cache = new Map<string, string>();
const pending = new Map<string, Promise<string | null>>();
const queued = new Map<string, PendingIcon[]>();
const batches: Batch[] = [];
let flushScheduled = false;
let activeRequests = 0;

function batchUrl(prefix: string, names: string[]): string {
  const url = new URL(`/${prefix}.json`, API);
  url.searchParams.set('icons', names.join(','));
  return url.href;
}

async function fetchBatch({ prefix, icons }: Batch): Promise<void> {
  const results = new Map<string, string>();
  try {
    const response = await fetch(batchUrl(prefix, icons.map(({ name }) => name)), {
      signal: AbortSignal.timeout(10_000),
    });
    if (response.ok) {
      const data = (await response.json()) as IconifyJSON;
      if (data.prefix === prefix && data.icons) {
        for (const { name } of icons) {
          const icon = getIconData(data, name);
          if (icon) {
            // Iconify's utilities preserve inherited dimensions and alias transforms.
            const svg = iconToSVG(icon, { width: 'auto', height: 'auto' });
            results.set(name, iconToHTML(svg.body, svg.attributes));
          }
        }
      }
    }
  } catch {
    // No SVG fallback: that endpoint has much tighter rate limits.
  } finally {
    for (const { name, resolve } of icons) {
      const key = `${prefix}:${name}`;
      const markup = results.get(name) ?? null;
      pending.delete(key);
      if (markup) {
        cache.set(key, markup);
        if (cache.size > 512) cache.delete(cache.keys().next().value!);
      }
      resolve(markup);
    }
  }
}

function runBatches(): void {
  while (activeRequests < 4 && batches.length) {
    const batch = batches.shift()!;
    activeRequests += 1;
    void fetchBatch(batch).finally(() => {
      activeRequests -= 1;
      runBatches();
    });
  }
}

function flushQueue(): void {
  flushScheduled = false;
  for (const [prefix, icons] of queued) {
    let batch: PendingIcon[] = [];
    for (const icon of icons.sort((a, b) => a.name.localeCompare(b.name))) {
      // Keep URLs within Iconify's recommended 500-character limit.
      if (batch.length && batchUrl(prefix, [...batch, icon].map(({ name }) => name)).length > 500) {
        batches.push({ prefix, icons: batch });
        batch = [];
      }
      batch.push(icon);
    }
    if (batch.length) batches.push({ prefix, icons: batch });
  }
  queued.clear();
  runBatches();
}

/** Shared JSON loader for previews, canvas painting, color inspection and export. */
export function fetchIconifySvg(src: string): Promise<string | null> {
  if (!isIconifyIconSrc(src)) return Promise.resolve(null);
  const match = /^\/([a-z0-9-]+)\/([a-z0-9-]+)\.svg$/.exec(new URL(src).pathname);
  if (!match) return Promise.resolve(null);
  const [, prefix, name] = match;
  const key = `${prefix}:${name}`;
  const cached = cache.get(key);
  if (cached) {
    cache.delete(key);
    cache.set(key, cached);
    return Promise.resolve(cached);
  }
  const existing = pending.get(key);
  if (existing) return existing;

  const request = new Promise<string | null>((resolve) => {
    const icons = queued.get(prefix) ?? [];
    icons.push({ name, resolve });
    queued.set(prefix, icons);
  });
  pending.set(key, request);
  if (!flushScheduled) {
    flushScheduled = true;
    setTimeout(flushQueue, 0);
  }
  return request;
}
