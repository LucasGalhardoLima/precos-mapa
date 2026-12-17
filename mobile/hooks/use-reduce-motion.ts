import { useEffect, useState } from 'react';
import { AccessibilityInfo } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';

// "Reduzir movimento" (prancha 9a). useReducedMotion() do Reanimated é síncrono
// mas lido uma vez; o AccessibilityInfo acompanha a troca com o app aberto.
export function useReduceMotion(): boolean {
  const [reduce, setReduce] = useState(useReducedMotion());

  useEffect(() => {
    let alive = true;
    AccessibilityInfo.isReduceMotionEnabled().then((v) => alive && setReduce(v));
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduce);
    return () => {
      alive = false;
      sub.remove();
    };
  }, []);

  return reduce;
}
