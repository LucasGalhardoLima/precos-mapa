import { useCallback, useEffect, useReducer } from 'react';
import { wait } from '../constants/motion';
import { derivePhase, initLoadState, loadReducer, startLoadClock } from '../lib/load-phase';

export type { LoadPhase } from '../lib/load-phase';

// Prancha 5e for one screen or sheet: waiting → skeleton (300 ms) → offline
// (8 s); `fadeIn` says whether the arriving content replaces a skeleton.
export function useLoadPhase(loading: boolean, skeletonAfter: number = wait.skeleton) {
  const [state, dispatch] = useReducer(loadReducer, loading, initLoadState);

  // Synced during render, not in an effect: an effect would let the first
  // render of a new load reuse the previous load's 'skeleton' for one frame.
  if (state.loading !== loading) dispatch({ type: 'loading', value: loading });

  useEffect(() => {
    if (!loading) return;
    return startLoadClock(dispatch, skeletonAfter);
  }, [loading, state.cycle, skeletonAfter]);

  useEffect(() => {
    if (!loading && state.stage !== 'none') dispatch({ type: 'settled' });
  }, [loading, state.stage]);

  const restart = useCallback(() => dispatch({ type: 'restart' }), []);

  return { ...derivePhase(state), restart };
}
