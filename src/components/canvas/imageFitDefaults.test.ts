import { describe, expect, it } from 'vitest';
import { createBackgroundImageSelection } from './ArtboardInspector';
import { createUnsplashImageInsertPayload } from './UnsplashAssetSearch';
import type { UnsplashPhoto } from '../../lib/unsplash';

const photo: UnsplashPhoto = {
  id: 'photo-1',
  altDescription: 'Mountain lake',
  thumbUrl: '/thumb.jpg',
  regularUrl: '/regular.jpg',
  width: 1200,
  height: 800,
  authorName: 'Mike',
  authorProfileUrl: '/author',
  photoUrl: '/photo',
};

describe('image fit defaults', () => {
  it('defaults ordinary inserted photos to cover', () => {
    expect(createUnsplashImageInsertPayload(photo)).toMatchObject({
      alt: 'Mountain lake',
      src: '/regular.jpg',
      width: 1200,
      height: 800,
      fit: 'cover',
    });
  });

  it('defaults selected background images to cover', () => {
    expect(createBackgroundImageSelection(createUnsplashImageInsertPayload(photo))).toEqual({
      image: {
        src: '/regular.jpg',
        fit: 'cover',
        scale: 1,
        offsetX: 0,
        offsetY: 0,
      },
    });
  });

  it('carries image adjustments and vignette into the background selection', () => {
    expect(
      createBackgroundImageSelection({
        src: '/regular.jpg',
        adjustments: { brightness: 20, blur: 4, temperature: -30 },
        vignette: 40,
      }),
    ).toEqual({
      image: {
        src: '/regular.jpg',
        fit: 'cover',
        scale: 1,
        offsetX: 0,
        offsetY: 0,
        adjustments: { brightness: 20, blur: 4, temperature: -30 },
        vignette: 40,
      },
    });
  });
});
