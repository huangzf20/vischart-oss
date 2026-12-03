import { describe, expect, it, vi } from 'vitest';
import { attachPointerDragEnd } from './attachPointerDragEnd';

function createTarget() {
  const listeners = new Map<string, Set<EventListener>>();

  return {
    addEventListener(type: string, listener: EventListener) {
      const set = listeners.get(type) ?? new Set();
      set.add(listener);
      listeners.set(type, set);
    },
    removeEventListener(type: string, listener: EventListener) {
      listeners.get(type)?.delete(listener);
    },
    dispatch(type: string) {
      for (const listener of listeners.get(type) ?? []) {
        listener(new Event(type));
      }
    },
  };
}

describe('attachPointerDragEnd', () => {
  it('invokes onEnd when pointerup fires on the target', () => {
    const onEnd = vi.fn();
    const target = createTarget();
    const detach = attachPointerDragEnd(onEnd, target);

    target.dispatch('pointerup');

    expect(onEnd).toHaveBeenCalledTimes(1);
    detach();
  });

  it('invokes onEnd when pointercancel fires on the target', () => {
    const onEnd = vi.fn();
    const target = createTarget();
    const detach = attachPointerDragEnd(onEnd, target);

    target.dispatch('pointercancel');

    expect(onEnd).toHaveBeenCalledTimes(1);
    detach();
  });

  it('stops listening after detach', () => {
    const onEnd = vi.fn();
    const target = createTarget();
    const detach = attachPointerDragEnd(onEnd, target);

    detach();
    target.dispatch('pointerup');
    target.dispatch('pointercancel');

    expect(onEnd).not.toHaveBeenCalled();
  });
});
