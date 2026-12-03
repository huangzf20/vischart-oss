import { describe, expect, it } from 'vitest';
import { shouldShowAiAssistantForElement } from './aiAssistantVisibility';
import {
  createDefaultChartElement,
  createDefaultImageElement,
  createDefaultShapeElement,
  createDefaultTextElement,
} from './canvasModel';

describe('shouldShowAiAssistantForElement', () => {
  it('hides AI assistant for shapes', () => {
    expect(shouldShowAiAssistantForElement(createDefaultShapeElement('s1'))).toBe(false);
  });

  it('hides AI assistant for Iconify icons', () => {
    const icon = createDefaultImageElement('i1');
    icon.src = 'https://api.iconify.design/mdi/home.svg';
    expect(shouldShowAiAssistantForElement(icon)).toBe(false);
  });

  it('hides AI assistant for OpenMoji emoji', () => {
    const emoji = createDefaultImageElement('e1');
    emoji.src = '/icons/openmoji/color/1F600.svg';
    expect(shouldShowAiAssistantForElement(emoji)).toBe(false);
  });

  it('hides AI assistant for empty selection (background)', () => {
    expect(shouldShowAiAssistantForElement(null)).toBe(false);
  });

  it('shows AI assistant for photos, text, and charts', () => {
    expect(shouldShowAiAssistantForElement(createDefaultTextElement('t1'))).toBe(true);
    expect(shouldShowAiAssistantForElement(createDefaultChartElement('c1'))).toBe(true);
    expect(shouldShowAiAssistantForElement(createDefaultImageElement('p1'))).toBe(true);
  });
});
