import type { ReactNode } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';
import { useReanimatedKeyboardAnimation } from 'react-native-keyboard-controller';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { keyboardAvoidPadding } from '../lib/keyboard';

// A área encolhe junto com o teclado, quadro a quadro, na curva e duração do
// próprio sistema (prancha 7f): o valor vem do react-native-keyboard-controller
// na thread de UI, sem passar pelo JS. Nada nosso por cima do teclado.
export function KeyboardAvoidingArea({ style, children }: { style?: StyleProp<ViewStyle>; children: ReactNode }) {
  const { height } = useReanimatedKeyboardAnimation();
  const { bottom } = useSafeAreaInsets();
  // height é negativo com o teclado aberto.
  const animated = useAnimatedStyle(() => ({ paddingBottom: keyboardAvoidPadding(-height.value, bottom) }), [bottom]);
  return <Animated.View style={[style, animated]}>{children}</Animated.View>;
}
