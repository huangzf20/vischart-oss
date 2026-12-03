/** Author: Mike */

import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const source = readFileSync(new URL('./IconAssetSearch.tsx', import.meta.url), 'utf8');

describe('IconAssetSearch CC BY attribution', () => {
  it('uses a portal hover card with clickable credit links instead of title', () => {
    expect(source).toContain('createPortal');
    expect(source).toContain('computeAnchoredPopoverPosition');
    expect(source).toContain('getIconifyCcByAttributionLinks');
    expect(source).toContain('title={attribution ? undefined : iconId}');
    expect(source).not.toContain('Icons by');
    expect(source).toContain('hoveredAttribution.authorUrl');
    expect(source).toContain('hoveredAttribution.collectionUrl');
    expect(source).toContain('hoveredAttribution.licenseUrl');
  });
});
