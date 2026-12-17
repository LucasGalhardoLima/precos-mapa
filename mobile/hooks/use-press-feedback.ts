import { useCallback } from 'react';
import { ReduceMotion, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { motion } from '../constants/motion';
import { pressTarget, type PressKind } from '../lib/press-feedback';
import { useReduceMotion } from './use-reduce-motion';

// Prancha 7a: acende na hora do toque (sem animação) e volta em motion.toque.
// O estilo vai num filho Animated (ou num Pressable animado com style em array
// estático), nunca no style-função do Pressable, que o NativeWind descarta.
export function usePressFeedback(kind: PressKind) {
  const reduce = useReduceMotion();
  const { prop, value } = pressTarget(kind, reduce);
  const progress = useSharedValue(0);

  const onPressIn = useCallback(() => {
    progress.value = 1;
  }, [progress]);
  // A volta é só opacidade ou escala de 100 ms; sob "Reduzir movimento" o que
  // sobra é opacidade, que continua (prancha 9a).
  const onPressOut = useCallback(() => {
    progress.value = withTiming(0, { ...motion.toque, reduceMotion: ReduceMotion.Never });
  }, [progress]);

  const style = useAnimatedStyle(() => {
    const v = 1 + (value - 1) * progress.value;
    return prop === 'scale' ? { transform: [{ scale: v }] } : { opacity: v };
  });

  return { onPressIn, onPressOut, style };
}
