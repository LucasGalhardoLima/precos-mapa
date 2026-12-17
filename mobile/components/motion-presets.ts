import { FadeIn, FadeOut, LinearTransition, ReduceMotion } from 'react-native-reanimated';
import { ease, motion, spring } from '../constants/motion';

// Entradas/saídas de layout feitas dos tokens da prancha 9a, para não montar
// o mesmo builder em cada tela. Fades de opacidade continuam sob "Reduzir
// movimento" (ReduceMotion.Never); a mola de altura não, e quem usa passa
// `undefined` nesse caso (corte seco).
export const appear = FadeIn.duration(motion.suave.duration).easing(motion.suave.easing).reduceMotion(ReduceMotion.Never);
// O que entra no lugar de algo que sai: começa depois da saída (motion.saida),
// para os dois textos não se sobreporem no mesmo lugar (7c).
export const appearAfterVanish = FadeIn.duration(motion.suave.duration)
  .easing(motion.suave.easing)
  .delay(motion.saida.duration)
  .reduceMotion(ReduceMotion.Never);
export const vanish = FadeOut.duration(motion.saida.duration).easing(ease.saida).reduceMotion(ReduceMotion.Never);
export const layoutSpring = LinearTransition.springify()
  .damping(spring.layout.damping)
  .stiffness(spring.layout.stiffness)
  .mass(spring.layout.mass)
  .overshootClamping(1);
