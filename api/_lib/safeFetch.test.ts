import { describe, expect, it } from 'vitest';
import { isPrivateAddress, isTrustedImageHost } from './safeFetch';

describe('isPrivateAddress', () => {
  it('blocks IPv4 loopback, private and link-local ranges', () => {
    for (const address of [
      '0.0.0.0',
      '10.1.2.3',
      '100.64.0.1',
      '127.0.0.1',
      '169.254.169.254', // cloud metadata
      '172.16.0.1',
      '172.31.255.255',
      '192.168.1.1',
      '198.18.0.1',
      '224.0.0.1',
      '255.255.255.255',
    ]) {
      expect(isPrivateAddress(address), address).toBe(true);
    }
  });

  it('allows public IPv4', () => {
    for (const address of ['8.8.8.8', '1.1.1.1', '172.32.0.1', '99.255.255.255', '104.18.0.1']) {
      expect(isPrivateAddress(address), address).toBe(false);
    }
  });

  it('blocks IPv6 loopback, unique-local, link-local and multicast', () => {
    for (const address of [
      '::',
      '::1',
      'fc00::1',
      'fd12:3456::1',
      'fe80::1',
      'ff02::1',
      '::ffff:127.0.0.1', // IPv4-mapped loopback
      '::ffff:169.254.169.254',
      'fe80::1%eth0',
    ]) {
      expect(isPrivateAddress(address), address).toBe(true);
    }
  });

  it('allows public IPv6', () => {
    for (const address of ['2001:4860:4860::8888', '2606:4700:4700::1111', '::ffff:8.8.8.8']) {
      expect(isPrivateAddress(address), address).toBe(false);
    }
  });

  it('treats unparseable input as private', () => {
    for (const address of ['', 'not-an-ip', '999.1.1.1', '1.2.3', 'fe80::gggg']) {
      expect(isPrivateAddress(address), address).toBe(true);
    }
  });
});

describe('isTrustedImageHost', () => {
  it('allows the Unsplash image hosts used by the product', () => {
    expect(isTrustedImageHost('images.unsplash.com')).toBe(true);
    expect(isTrustedImageHost('IMAGES.UNSPLASH.COM')).toBe(true);
    expect(isTrustedImageHost('plus.unsplash.com')).toBe(true);
  });

  it('rejects lookalikes and unrelated hosts', () => {
    for (const hostname of [
      'unsplash.com',
      'evil.images.unsplash.com',
      'images.unsplash.com.evil.example',
      'cdn.example',
      '127.0.0.1',
      '',
    ]) {
      expect(isTrustedImageHost(hostname), hostname).toBe(false);
    }
  });
});
