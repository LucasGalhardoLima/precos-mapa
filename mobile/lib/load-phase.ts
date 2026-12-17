import { wait } from '../constants/motion';

// Timing rules of prancha 5e, kept free of React so they run under jest
// without a renderer.
// 'waiting': 0–300 ms, nothing on screen changes (search keeps its old rows).
// 'skeleton': from 300 ms, the skeleton replaces the body in a hard cut.
// 'offline': from 8 s with no answer, the screen's existing "Sem conexão".
// 'ready': not loading.
export type LoadPhase = 'waiting' | 'skeleton' | 'offline' | 'ready';

type Stage = 'none' | 'skeleton' | 'offline';

export interface LoadState {
  loading: boolean;
  stage: Stage;
  // Bumped by restart(): "tentar de novo" while the first request still hangs
  // never turns `loading` off, so the clock needs its own reset signal.
  cycle: number;
}

export type LoadEvent =
  | { type: 'loading'; value: boolean }
  | { type: 'due'; stage: Exclude<Stage, 'none'> }
  | { type: 'restart' }
  // The content has mounted: the fade belongs to that one arrival, not to
  // every later remount (e.g. Raiz coming back after a search).
  | { type: 'settled' };

export function initLoadState(loading: boolean): LoadState {
  return { loading, stage: 'none', cycle: 0 };
}

export function loadReducer(state: LoadState, event: LoadEvent): LoadState {
  switch (event.type) {
    case 'loading':
      if (event.value === state.loading) return state;
      // A new load starts from zero; a finished one keeps its stage so the
      // content knows whether it is replacing a skeleton.
      return event.value ? { ...state, loading: true, stage: 'none' } : { ...state, loading: false };
    case 'due':
      // A late timer from a finished load must not touch the content.
      if (!state.loading) return state;
      return { ...state, stage: event.stage };
    case 'restart':
      return { ...state, stage: 'none', cycle: state.cycle + 1 };
    case 'settled':
      return state.loading || state.stage === 'none' ? state : { ...state, stage: 'none' };
  }
}

// `fadeIn` only when the content replaces a skeleton (or "Sem conexão"):
// content that arrives inside the first 300 ms appears in a hard cut.
export function derivePhase(state: LoadState): { phase: LoadPhase; fadeIn: boolean } {
  if (!state.loading) return { phase: 'ready', fadeIn: state.stage !== 'none' };
  return { phase: state.stage === 'none' ? 'waiting' : state.stage, fadeIn: false };
}

// The two waits (not animations, per prancha 9a). Returns the cancel.
export function startLoadClock(send: (event: LoadEvent) => void, skeletonAfter: number = wait.skeleton): () => void {
  const toSkeleton = setTimeout(() => send({ type: 'due', stage: 'skeleton' }), skeletonAfter);
  const toOffline = setTimeout(() => send({ type: 'due', stage: 'offline' }), wait.offline);
  return () => {
    clearTimeout(toSkeleton);
    clearTimeout(toOffline);
  };
}
