import { describe, expect, it } from 'vitest';
import { fallbackDisplayName } from './profileClient';

describe('fallbackDisplayName', () => {
  it('prefers full name, then name, then email local-part', () => {
    expect(
      fallbackDisplayName({
        email: 'mike@example.com',
        fullName: 'Mike Chen',
        name: 'mike',
      }),
    ).toBe('Mike Chen');
    expect(
      fallbackDisplayName({
        email: 'mike@example.com',
        fullName: null,
        name: 'mike',
      }),
    ).toBe('mike');
    expect(
      fallbackDisplayName({
        email: 'mike@example.com',
        fullName: '  ',
        name: null,
      }),
    ).toBe('mike');
  });
});
