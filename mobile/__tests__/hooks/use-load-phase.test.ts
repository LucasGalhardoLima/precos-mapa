// O mock global do reanimated carrega react-native-worklets nativo e quebra aqui;
// constants/motion só precisa de um Easing.bezier de mentira.
jest.mock('react-native-reanimated', () => ({ Easing: { bezier: () => () => 0 } }));

import { derivePhase, initLoadState, loadReducer, startLoadClock, type LoadEvent, type LoadState } from '../../lib/load-phase';

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

// Same wiring as hooks/use-load-phase.ts (reducer + one clock per load/cycle),
// without a React renderer (react-test-renderer is not installed).
function harness(initialLoading: boolean, skeletonAfter?: number) {
  let state: LoadState = initLoadState(initialLoading);
  let cancel: (() => void) | null = null;
  const send = (e: LoadEvent) => {
    const before = state;
    state = loadReducer(state, e);
    const restarted = state.cycle !== before.cycle;
    if (state.loading !== before.loading || restarted) {
      cancel?.();
      cancel = state.loading ? startLoadClock(send, skeletonAfter) : null;
    }
  };
  if (initialLoading) cancel = startLoadClock(send, skeletonAfter);
  return {
    get: () => derivePhase(state),
    setLoading: (value: boolean) => send({ type: 'loading', value }),
    restart: () => send({ type: 'restart' }),
    settle: () => send({ type: 'settled' }),
  };
}

describe('load phase — regras de tempo (prancha 5e)', () => {
  it('0–300 ms: nothing changes (waiting, no skeleton)', () => {
    const h = harness(true);
    expect(h.get().phase).toBe('waiting');
    jest.advanceTimersByTime(299);
    expect(h.get().phase).toBe('waiting');
  });

  it('at 300 ms the skeleton appears', () => {
    const h = harness(true);
    jest.advanceTimersByTime(300);
    expect(h.get().phase).toBe('skeleton');
  });

  it('content that arrives before 300 ms appears directly, without skeleton or fade', () => {
    const h = harness(true);
    jest.advanceTimersByTime(250);
    h.setLoading(false);
    expect(h.get()).toEqual({ phase: 'ready', fadeIn: false });
    jest.advanceTimersByTime(10_000);
    expect(h.get()).toEqual({ phase: 'ready', fadeIn: false });
  });

  it('content that replaces the skeleton fades in', () => {
    const h = harness(true);
    jest.advanceTimersByTime(1000);
    h.setLoading(false);
    expect(h.get()).toEqual({ phase: 'ready', fadeIn: true });
  });

  it('at 8 s with no answer it turns into "Sem conexão"', () => {
    const h = harness(true);
    jest.advanceTimersByTime(7999);
    expect(h.get().phase).toBe('skeleton');
    jest.advanceTimersByTime(1);
    expect(h.get().phase).toBe('offline');
  });

  it('a new load starts over at waiting, never reusing the previous skeleton', () => {
    const h = harness(true);
    jest.advanceTimersByTime(500);
    h.setLoading(false);
    h.setLoading(true);
    expect(h.get()).toEqual({ phase: 'waiting', fadeIn: false });
    jest.advanceTimersByTime(300);
    expect(h.get().phase).toBe('skeleton');
  });

  it('a timer that fires after the load ended does not change the content', () => {
    const state = loadReducer(initLoadState(false), { type: 'due', stage: 'skeleton' });
    expect(derivePhase(state)).toEqual({ phase: 'ready', fadeIn: false });
  });

  it('the fade belongs to one arrival: once settled, a remount does not fade again', () => {
    const h = harness(true);
    jest.advanceTimersByTime(500);
    h.setLoading(false);
    expect(h.get().fadeIn).toBe(true);
    h.settle();
    expect(h.get()).toEqual({ phase: 'ready', fadeIn: false });
  });

  it('settled is ignored while a load is still running', () => {
    const h = harness(true);
    jest.advanceTimersByTime(500);
    h.settle();
    expect(h.get().phase).toBe('skeleton');
  });

  it('not loading at mount is ready, with no fade', () => {
    expect(harness(false).get()).toEqual({ phase: 'ready', fadeIn: false });
  });

  it('restart() resets the clock while the same load is still pending', () => {
    const h = harness(true);
    jest.advanceTimersByTime(8000);
    expect(h.get().phase).toBe('offline');
    h.restart();
    expect(h.get().phase).toBe('waiting');
    jest.advanceTimersByTime(300);
    expect(h.get().phase).toBe('skeleton');
    jest.advanceTimersByTime(7699);
    expect(h.get().phase).toBe('skeleton');
    jest.advanceTimersByTime(1);
    expect(h.get().phase).toBe('offline');
  });

  it('search keeps its old rows for wait.staleRowsInSearch before the skeleton', () => {
    const h = harness(true, 300);
    jest.advanceTimersByTime(299);
    expect(h.get().phase).toBe('waiting');
    jest.advanceTimersByTime(1);
    expect(h.get().phase).toBe('skeleton');
  });
});
