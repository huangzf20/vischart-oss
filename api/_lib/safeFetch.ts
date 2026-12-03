import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';

/**
 * Outbound fetch for URLs supplied by clients.
 *
 * Every hop is resolved and checked against private/reserved address space
 * before the request goes out, redirects are followed manually so a public
 * host cannot bounce us into the internal network, and the body is capped
 * while streaming instead of after buffering.
 *
 * Residual risk: DNS may return a different address between our check and the
 * socket connect (rebinding). Closing that fully needs a pinned-IP dispatcher,
 * which undici does not expose through global `fetch`.
 *
 * Author: Mike
 */

const MAX_REDIRECTS = 3;

/**
 * Known public image CDNs. Local Fake-IP proxies (Clash/Surge) resolve these to
 * 198.18.0.0/15, which our private-address check would otherwise reject.
 * Exact hostnames only — no suffix matching — so redirects stay constrained.
 */
const TRUSTED_IMAGE_HOSTS = new Set(['images.unsplash.com', 'plus.unsplash.com']);

/** Message handed back to clients; never includes upstream status or host. */
export const OUTBOUND_FETCH_ERROR = 'The image URL could not be fetched.';

/** True for product-used image CDN hostnames that may skip DNS private checks. */
export function isTrustedImageHost(hostname: string): boolean {
  return TRUSTED_IMAGE_HOSTS.has(hostname.trim().toLowerCase());
}

export class OutboundFetchError extends Error {
  constructor(message = OUTBOUND_FETCH_ERROR) {
    super(message);
    this.name = 'OutboundFetchError';
  }
}

function parseIpv4(address: string): number[] | null {
  const parts = address.split('.');
  if (parts.length !== 4) {
    return null;
  }
  const bytes: number[] = [];
  for (const part of parts) {
    if (!/^\d{1,3}$/.test(part)) {
      return null;
    }
    const value = Number(part);
    if (value > 255) {
      return null;
    }
    bytes.push(value);
  }
  return bytes;
}

function parseIpv6(address: string): number[] | null {
  const zoneless = address.split('%')[0] ?? '';
  const [head, tail, ...rest] = zoneless.split('::');
  if (rest.length > 0) {
    return null;
  }

  const expand = (segment: string | undefined): number[] | null => {
    if (!segment) {
      return [];
    }
    const bytes: number[] = [];
    const groups = segment.split(':');
    for (let index = 0; index < groups.length; index += 1) {
      const group = groups[index]!;
      // A trailing dotted-quad encodes the last four bytes (::ffff:1.2.3.4).
      if (group.includes('.')) {
        if (index !== groups.length - 1) {
          return null;
        }
        const v4 = parseIpv4(group);
        if (!v4) {
          return null;
        }
        bytes.push(...v4);
        continue;
      }
      if (!/^[0-9a-f]{1,4}$/i.test(group)) {
        return null;
      }
      const value = Number.parseInt(group, 16);
      bytes.push((value >> 8) & 0xff, value & 0xff);
    }
    return bytes;
  };

  const headBytes = expand(head);
  if (!headBytes) {
    return null;
  }

  if (tail === undefined) {
    return headBytes.length === 16 ? headBytes : null;
  }

  const tailBytes = expand(tail);
  if (!tailBytes || headBytes.length + tailBytes.length > 16) {
    return null;
  }
  const gap = new Array<number>(16 - headBytes.length - tailBytes.length).fill(0);
  return [...headBytes, ...gap, ...tailBytes];
}

function isPrivateIpv4(bytes: number[]): boolean {
  const [a = 0, b = 0] = bytes;
  return (
    a === 0 || // 0.0.0.0/8 "this network"
    a === 10 || // private
    a === 127 || // loopback
    (a === 100 && b >= 64 && b <= 127) || // carrier-grade NAT
    (a === 169 && b === 254) || // link-local, covers cloud metadata
    (a === 172 && b >= 16 && b <= 31) || // private
    (a === 192 && b === 0) || // IETF protocol assignments
    (a === 192 && b === 168) || // private
    (a === 198 && (b === 18 || b === 19)) || // benchmarking
    a >= 224 // multicast + reserved
  );
}

/** True for loopback, link-local, private, multicast and reserved ranges. */
export function isPrivateAddress(address: string): boolean {
  const version = isIP(address);

  if (version === 4) {
    const bytes = parseIpv4(address);
    return bytes ? isPrivateIpv4(bytes) : true;
  }

  if (version === 6) {
    const bytes = parseIpv6(address);
    if (!bytes) {
      return true;
    }
    // IPv4-mapped (::ffff:a.b.c.d) and IPv4-compatible forms reuse the v4 rules.
    const mappedPrefix = bytes.slice(0, 10).every((byte) => byte === 0);
    if (mappedPrefix && bytes[10] === 0xff && bytes[11] === 0xff) {
      return isPrivateIpv4(bytes.slice(12));
    }
    if (bytes.every((byte) => byte === 0)) {
      return true; // ::
    }
    if (bytes.slice(0, 15).every((byte) => byte === 0) && bytes[15] === 1) {
      return true; // ::1
    }
    const first = bytes[0] ?? 0;
    const second = bytes[1] ?? 0;
    return (
      (first & 0xfe) === 0xfc || // fc00::/7 unique local
      (first === 0xfe && (second & 0xc0) === 0x80) || // fe80::/10 link-local
      first === 0xff // ff00::/8 multicast
    );
  }

  return true;
}

/** Rejects non-http(s) URLs and anything resolving into private address space. */
async function assertPublicUrl(url: URL): Promise<void> {
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new OutboundFetchError();
  }

  const hostname = url.hostname.replace(/^\[|\]$/g, '');
  // Trusted CDNs still must be https/http above; Fake-IP DNS is ignored for them.
  if (isTrustedImageHost(hostname)) {
    return;
  }

  if (isIP(hostname)) {
    if (isPrivateAddress(hostname)) {
      throw new OutboundFetchError();
    }
    return;
  }

  let resolved: Array<{ address: string }>;
  try {
    resolved = await lookup(hostname, { all: true });
  } catch {
    throw new OutboundFetchError();
  }

  if (resolved.length === 0 || resolved.some((entry) => isPrivateAddress(entry.address))) {
    throw new OutboundFetchError();
  }
}

async function readCappedBody(response: Response, maxBytes: number): Promise<Buffer> {
  const declared = Number(response.headers.get('content-length'));
  if (Number.isFinite(declared) && declared > maxBytes) {
    throw new OutboundFetchError();
  }

  const body = response.body;
  if (!body) {
    throw new OutboundFetchError();
  }

  const chunks: Buffer[] = [];
  let total = 0;
  const reader = body.getReader();
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) {
        break;
      }
      total += value.byteLength;
      if (total > maxBytes) {
        throw new OutboundFetchError();
      }
      chunks.push(Buffer.from(value));
    }
  } finally {
    await reader.cancel().catch(() => {});
  }

  return Buffer.concat(chunks, total);
}

export type SafeImageFetchResult = {
  bytes: Buffer;
  contentType: string;
};

/**
 * Fetch a client-supplied image URL. Throws `OutboundFetchError` with a generic
 * message for every failure so upstream status codes cannot be probed.
 */
export async function fetchExternalImage(
  rawUrl: string,
  options: { maxBytes: number; timeoutMs: number },
): Promise<SafeImageFetchResult> {
  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    throw new OutboundFetchError();
  }

  const deadline = AbortSignal.timeout(options.timeoutMs);

  for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
    await assertPublicUrl(url);

    let response: Response;
    try {
      response = await fetch(url, { redirect: 'manual', signal: deadline });
    } catch {
      throw new OutboundFetchError();
    }

    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get('location');
      await response.body?.cancel().catch(() => {});
      if (!location || hop === MAX_REDIRECTS) {
        throw new OutboundFetchError();
      }
      try {
        url = new URL(location, url);
      } catch {
        throw new OutboundFetchError();
      }
      continue;
    }

    if (!response.ok) {
      await response.body?.cancel().catch(() => {});
      throw new OutboundFetchError();
    }

    const contentType = (response.headers.get('content-type') ?? '').toLowerCase();
    if (!contentType.startsWith('image/')) {
      await response.body?.cancel().catch(() => {});
      throw new OutboundFetchError();
    }

    const bytes = await readCappedBody(response, options.maxBytes);
    if (bytes.byteLength === 0) {
      throw new OutboundFetchError();
    }
    return { bytes, contentType: contentType.split(';')[0]!.trim() };
  }

  throw new OutboundFetchError();
}
