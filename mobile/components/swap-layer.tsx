import { useEffect, useRef, useState, type ReactNode } from 'react';
import { StyleSheet } from 'react-native';
import Animated, { FadeIn, ReduceMotion, runOnJS, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { motion } from '../constants/motion';
import { RESULTADO_ENTER_DELAY_MS } from '../lib/transitions';

type Mode = 'fade' | 'cut';

interface SwapLayerProps {
  visible: boolean;
  // Lidos no momento em que a camada entra / sai: quem decide é a tela (ver resultadoSwap).
  enter: Mode;
  enterDelay?: boolean;
  exit: Mode;
  children: ReactNode;
}

// Uma das duas camadas da área abaixo do cabeçalho da Raiz (6g): frase + itens,
// ou Resultado. Fica montada por motion.saida depois de `visible` virar false,
// porque a saída depende de a resposta já ter chegado, e isso só se sabe quando
// a troca acontece, não quando a camada nasce (o `exiting` do Reanimated é
// fixado antes). Opacidade com ReduceMotion.Never: "Reduzir movimento" já pede
// aparecer suave, então os fades continuam (prancha 9a).
export function SwapLayer({ visible, enter, enterDelay = false, exit, children }: SwapLayerProps) {
  const [present, setPresent] = useState(visible);
  const opacity = useSharedValue(1);
  // Saída com fade em andamento: voltar a `visible` nesse intervalo retoma de onde está.
  const fading = useRef(false);
  // Congela o conteúdo enquanto sai: ao limpar a busca a lista já está vazia, e
  // não pode piscar "Nenhum produto com ''" durante os 150 ms.
  const frozen = useRef(children);
  if (visible) frozen.current = children;
  // A primeira montagem da tela não é uma troca: sem fade de entrada.
  const initial = useRef(true);
  useEffect(() => {
    initial.current = false;
  }, []);

  if (visible && !present) setPresent(true);

  const finishExit = () => {
    fading.current = false;
    setPresent(false);
  };

  useEffect(() => {
    if (visible) {
      // Camada que acabou de (re)nascer entra pelo fade de `entering`, não pelo da opacidade externa.
      opacity.value = fading.current ? withTiming(1, { ...motion.suave, reduceMotion: ReduceMotion.Never }) : 1;
      fading.current = false;
      return;
    }
    if (!present) return;
    if (exit === 'cut') {
      setPresent(false);
      return;
    }
    fading.current = true;
    opacity.value = withTiming(0, { ...motion.saida, reduceMotion: ReduceMotion.Never }, (finished) => {
      if (finished) runOnJS(finishExit)();
    });
    // `exit` é o valor do render da troca; mudar depois dela não deve refazer a saída.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  const style = useAnimatedStyle(() => ({ opacity: opacity.value }));

  if (!present) return null;

  let entering;
  if (!initial.current && enter === 'fade') {
    const base = FadeIn.duration(motion.suave.duration).easing(motion.suave.easing).reduceMotion(ReduceMotion.Never);
    entering = enterDelay ? base.delay(RESULTADO_ENTER_DELAY_MS) : base;
  }

  return (
    <Animated.View style={[StyleSheet.absoluteFill, style]} pointerEvents={visible ? 'auto' : 'none'}>
      <Animated.View style={styles.fill} entering={entering}>
        {visible ? children : frozen.current}
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
});
