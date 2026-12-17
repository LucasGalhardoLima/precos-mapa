import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { Keyboard, Modal, Pressable, StyleSheet, useWindowDimensions, View, type StyleProp, type ViewStyle } from 'react-native';
import { Gesture, GestureDetector, GestureHandlerRootView, type GestureType } from 'react-native-gesture-handler';
import { KeyboardStickyView } from 'react-native-keyboard-controller';
import Animated, { ReduceMotion, runOnJS, useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { colors } from '../constants/tokens';
import { ease, motion, spring } from '../constants/motion';
import { useReduceMotion } from '../hooks/use-reduce-motion';
import { SHEET_BACKDROP_OPACITY, shouldDismissSheet } from '../lib/transitions';

const DragContext = createContext<GestureType | null>(null);

interface SheetProps {
  visible: boolean;
  onClose: () => void;
  // A folha terminou de descer (ou de sumir). O que muda na tela de baixo por
  // causa da folha espera por isto, para o olho ver o que mudou (7c, 7g).
  onClosed?: () => void;
  // A base da folha fica presa à altura animada do teclado (7f): folha e teclado
  // chegam juntos e descem juntos. Só para a folha que tem campo de texto.
  keyboardAware?: boolean;
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
}

// Folha de baixo (prancha 6f): sobe com spring.folha, fecha em 200 ms ease.saida,
// fundo preso à posição, arrasto só para baixo. Modal próprio da plataforma em
// vez de @gorhom/bottom-sheet: o Modal já dá "voltar do Android fecha a folha sem
// desempilhar a tela de baixo" e bloqueia o gesto de borda da tela de baixo.
// Com "Reduzir movimento": opacidade em 200 ms, e o soltar do arrasto em corte seco.
export function Sheet({ visible, onClose, onClosed, keyboardAware = false, style, children }: SheetProps) {
  const { height: windowHeight } = useWindowDimensions();
  const reduce = useReduceMotion();
  const [mounted, setMounted] = useState(visible);
  const translateY = useSharedValue(windowHeight);
  const appear = useSharedValue(1);
  const sheetHeight = useSharedValue(0);
  const dragStart = useSharedValue(0);
  const closedByDrag = useRef(false);
  const onClosedRef = useRef(onClosed);
  onClosedRef.current = onClosed;

  // O conteúdo congela durante a saída: o pai já limpou o item/dados ao fechar
  // e a folha não pode esvaziar enquanto desce.
  const frozen = useRef(children);
  if (visible) frozen.current = children;
  if (visible && !mounted) setMounted(true);

  const offscreen = () => (sheetHeight.value > 0 ? sheetHeight.value : windowHeight);
  const unmount = () => {
    closedByDrag.current = false;
    setMounted(false);
    onClosedRef.current?.();
  };

  useEffect(() => {
    if (visible) {
      closedByDrag.current = false;
      if (reduce) {
        translateY.value = 0;
        appear.value = 0;
        appear.value = withTiming(1, { ...motion.suave, reduceMotion: ReduceMotion.Never });
      } else {
        appear.value = 1;
        translateY.value = windowHeight;
        translateY.value = withSpring(0, spring.folha);
      }
      return;
    }
    if (!mounted || closedByDrag.current) return;
    // Teclado e folha descem juntos (7f): o teclado só começa a descer aqui,
    // no mesmo quadro em que a folha sai; a base presa a ele faz o resto.
    if (keyboardAware) Keyboard.dismiss();
    if (reduce) {
      appear.value = withTiming(0, { ...motion.suave, reduceMotion: ReduceMotion.Never }, (done) => {
        if (done) runOnJS(unmount)();
      });
    } else {
      // Prancha 6f: a folha desce em 200 ms (duração de motion.suave) com a curva de saída;
      // motion.saida (150 ms) é para o que some sem deslocamento.
      translateY.value = withTiming(offscreen(), { duration: motion.suave.duration, easing: ease.saida }, (done) => {
        if (done) runOnJS(unmount)();
      });
    }
    // Só a mudança de `visible` abre ou fecha; o resto é lido no momento.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  // Função própria, não `Keyboard.dismiss` solto: o Worklets serializa o método
  // junto com o objeto KeyboardImpl e derruba a folha ("Cannot copy value of type").
  const dismissKeyboard = () => Keyboard.dismiss();

  const closeFromDrag = (instant: boolean) => {
    closedByDrag.current = true;
    onClose();
    if (instant) unmount();
  };

  const pan = Gesture.Pan()
    .activeOffsetY([-8, 8])
    .onStart(() => {
      dragStart.value = translateY.value;
      runOnJS(dismissKeyboard)();
    })
    .onUpdate((e) => {
      // Só para baixo, 1:1 com o dedo.
      translateY.value = Math.max(0, dragStart.value + e.translationY);
    })
    .onEnd((e) => {
      const height = sheetHeight.value > 0 ? sheetHeight.value : windowHeight;
      const target = height;
      const close = shouldDismissSheet({ translationY: translateY.value, velocityY: e.velocityY, height });
      if (reduce) {
        translateY.value = close ? target : 0;
        if (close) runOnJS(closeFromDrag)(true);
        return;
      }
      if (close) {
        runOnJS(closeFromDrag)(false);
        translateY.value = withSpring(target, { ...spring.folha, velocity: e.velocityY }, (done) => {
          if (done) runOnJS(unmount)();
        });
      } else {
        translateY.value = withSpring(0, { ...spring.folha, velocity: e.velocityY });
      }
    });

  const backdropStyle = useAnimatedStyle(() => {
    const height = sheetHeight.value > 0 ? sheetHeight.value : windowHeight;
    const progress = 1 - Math.min(1, Math.max(0, translateY.value / height));
    return { opacity: SHEET_BACKDROP_OPACITY * progress * appear.value };
  });
  const sheetStyle = useAnimatedStyle(() => ({ opacity: appear.value, transform: [{ translateY: translateY.value }] }));

  return (
    <Modal visible={mounted} transparent animationType="none" onRequestClose={onClose}>
      <GestureHandlerRootView style={styles.fill}>
        <View style={styles.root}>
          <Pressable style={styles.fill} onPress={onClose} accessibilityLabel="Fechar">
            <Animated.View style={[styles.backdrop, backdropStyle]} />
          </Pressable>
          <KeyboardStickyView enabled={keyboardAware} style={styles.sticky}>
            <Animated.View style={[style, sheetStyle]} onLayout={(e) => (sheetHeight.value = e.nativeEvent.layout.height)}>
              <DragContext.Provider value={pan}>{visible ? children : frozen.current}</DragContext.Provider>
            </Animated.View>
          </KeyboardStickyView>
        </View>
      </GestureHandlerRootView>
    </Modal>
  );
}

// A área que arrasta a folha: o cabeçalho (alça, título, "voltar"/"fechar"). O
// corpo rola, e um arrasto ali não pode competir com a rolagem.
export function SheetDragZone({ children }: { children: ReactNode }) {
  const pan = useContext(DragContext);
  if (!pan) return <View>{children}</View>;
  return (
    <GestureDetector gesture={pan}>
      <View>{children}</View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  root: { flex: 1, justifyContent: 'flex-end' },
  // Sem isto a folha alta deixaria de encolher dentro da janela.
  sticky: { flexShrink: 1 },
  // Ink com opacidade animada (de 0 a 40%), a mesma cor de colors.backdrop.
  backdrop: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: colors.ink },
});
