// Mesmo motivo de __tests__/constants/motion.test.ts: o mock global do reanimated quebra aqui.
jest.mock('react-native-reanimated', () => ({ Easing: { bezier: () => () => 0 } }));

import { createUndoSlot } from '../undo-slot';

describe('createUndoSlot (7d)', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  function setup() {
    const seen: (string | null)[] = [];
    const slot = createUndoSlot<string>((e) => seen.push(e));
    const last = () => seen[seen.length - 1] ?? null;
    return { slot, seen, last };
  }

  it('keeps the bar for exactly 5 s', () => {
    const { slot, last } = setup();
    slot.offer('Feijão');
    expect(last()).toBe('Feijão');
    jest.advanceTimersByTime(4999);
    expect(last()).toBe('Feijão');
    jest.advanceTimersByTime(1);
    expect(last()).toBeNull();
  });

  it('removing another restarts the 5 s and names the last; the previous is gone for good', () => {
    const { slot, last } = setup();
    slot.offer('Feijão');
    jest.advanceTimersByTime(3000);
    slot.offer('Leite');
    expect(last()).toBe('Leite');
    jest.advanceTimersByTime(4999);
    expect(last()).toBe('Leite');
    expect(slot.take()).toBe('Leite');
    // Nothing left to undo: the first removal is not stacked behind the second.
    expect(slot.take()).toBeNull();
  });

  it('desfazer takes the entry once and stops the clock', () => {
    const { slot, seen } = setup();
    slot.offer('Feijão');
    expect(slot.take()).toBe('Feijão');
    const count = seen.length;
    jest.advanceTimersByTime(10_000);
    expect(seen.length).toBe(count);
  });

  it('drop only clears its own entry', () => {
    const { slot, last } = setup();
    slot.offer('Feijão');
    slot.offer('Leite');
    slot.drop('Feijão');
    expect(last()).toBe('Leite');
    slot.drop('Leite');
    expect(last()).toBeNull();
  });

  it('leaving the screen cancels the clock without restoring anything', () => {
    const { slot, seen } = setup();
    slot.offer('Feijão');
    const count = seen.length;
    slot.cancel();
    jest.advanceTimersByTime(10_000);
    expect(seen.length).toBe(count);
  });
});
