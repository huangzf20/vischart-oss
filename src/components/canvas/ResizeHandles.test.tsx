import { Children, isValidElement, type ReactElement } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { ResizeHandles } from './ResizeHandles';

describe('ResizeHandles', () => {
  it('stops the click generated after releasing a resize handle', () => {
    const tree = ResizeHandles({ onPointerDown: vi.fn() });
    const handles = Children.toArray(
      (tree as ReactElement<{ children: React.ReactNode }>).props.children,
    ).filter(isValidElement);
    const stopPropagation = vi.fn();

    for (const handle of handles) {
      const onClick = (handle.props as { onClick?: (event: { stopPropagation(): void }) => void })
        .onClick;
      expect(onClick).toBeTypeOf('function');
      onClick?.({ stopPropagation });
    }

    expect(stopPropagation).toHaveBeenCalledTimes(handles.length);
  });

  it('inverse-scales handles so size stays constant on screen', () => {
    const tree = ResizeHandles({ onPointerDown: vi.fn(), zoomScale: 0.5 }) as ReactElement<{
      style?: { ['--handle-scale']?: string };
    }>;
    expect(tree.props.style?.['--handle-scale']).toBe('2');
  });
});
