import { Pressable, type GestureResponderEvent, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';
import Animated from 'react-native-reanimated';
import { usePressFeedback } from '../hooks/use-press-feedback';
import type { PressKind } from '../lib/press-feedback';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

interface PressableFeedbackProps extends Omit<PressableProps, 'style'> {
  feedback: PressKind;
  style?: StyleProp<ViewStyle>;
}

// Pressable com o estado pressionado da prancha 7a. Sem android_ripple: o
// Pressable não tem ripple a menos que se peça, e aqui nunca se pede.
export function PressableFeedback({ feedback, style, onPressIn, onPressOut, ...rest }: PressableFeedbackProps) {
  const fb = usePressFeedback(feedback);
  return (
    <AnimatedPressable
      {...rest}
      onPressIn={(e: GestureResponderEvent) => {
        fb.onPressIn();
        onPressIn?.(e);
      }}
      onPressOut={(e: GestureResponderEvent) => {
        fb.onPressOut();
        onPressOut?.(e);
      }}
      style={[style, fb.style]}
    />
  );
}
