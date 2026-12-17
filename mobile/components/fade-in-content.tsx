import type { ReactNode } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import Animated, { FadeIn, ReduceMotion } from 'react-native-reanimated';
import { motion } from '../constants/motion';

// Content arriving over a skeleton (prancha 5b/5e): opacity only, motion.suave,
// nothing slides. A pure opacity fade keeps running under "Reduzir movimento"
// (prancha 9a), hence ReduceMotion.Never.
const entering = FadeIn.duration(motion.suave.duration).easing(motion.suave.easing).reduceMotion(ReduceMotion.Never);

export function FadeInContent({ animate, style, children }: { animate: boolean; style?: StyleProp<ViewStyle>; children: ReactNode }) {
  return (
    <Animated.View style={style} entering={animate ? entering : undefined}>
      {children}
    </Animated.View>
  );
}
