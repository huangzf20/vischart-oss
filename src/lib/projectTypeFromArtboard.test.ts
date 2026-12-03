import { describe, expect, it } from 'vitest';
import {
  isPresentationType,
  projectTypeFromArtboard,
} from './projectTypeFromArtboard';

describe('projectTypeFromArtboard', () => {
  it('maps catalog sizes to preset groups', () => {
    expect(projectTypeFromArtboard({ width: 794, height: 1123 }, 96)).toBe('poster');
    expect(projectTypeFromArtboard({ width: 1920, height: 1080 }, 96)).toBe(
      'presentation',
    );
    expect(projectTypeFromArtboard({ width: 1080, height: 1920 }, 96)).toBe(
      'instagram',
    );
    expect(projectTypeFromArtboard({ width: 1280, height: 720 }, 96)).toBe('youtube');
    expect(projectTypeFromArtboard({ width: 1600, height: 900 }, 96)).toBe('x');
    expect(projectTypeFromArtboard({ width: 1200, height: 1500 }, 96)).toBe('x');
  });

  it('returns others for custom sizes', () => {
    expect(projectTypeFromArtboard({ width: 721, height: 901 }, 96)).toBe('others');
  });

  it('identifies presentation type', () => {
    expect(isPresentationType('presentation')).toBe(true);
    expect(isPresentationType('poster')).toBe(false);
  });
});
