import { createContext, useCallback, useContext, useRef, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { ReduceMotion, useAnimatedStyle, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import * as SplashScreen from 'expo-splash-screen';
import { usePathname } from 'expo-router';
import { colors } from '../constants/tokens';
import { motion } from '../constants/motion';
import { FIRST_SCREEN_ENTER_DELAY_MS, splashWaitsForScreen } from '../lib/transitions';

const FirstScreenReady = createContext<() => void>(() => {});

// Passagem do splash para a primeira tela (prancha 4c). O splash fica até a
// primeira tela desenhar o layout (não até os dados), então quem o tira é a
// tela, pelo onLayout. Daí: splash some em motion.saida (opções nativas) e a
// pilha aparece em motion.suave aos 100 ms. Só opacidade, sobre o mesmo fundo
// do splash: a raiz nativa é branca, então o fundo fica aqui, fora do fade.
// "Reduzir movimento" é igual (já é aparecer suave): ReduceMotion.Never.
export function FirstScreenReveal({ children }: { children: ReactNode }) {
  const opacity = useSharedValue(0);
  const revealed = useRef(false);
  const initialPathname = useRef(usePathname()).current;

  const reveal = useCallback(() => {
    if (revealed.current) return;
    revealed.current = true;
    SplashScreen.hide();
    opacity.value = withDelay(
      FIRST_SCREEN_ENTER_DELAY_MS,
      withTiming(1, { ...motion.suave, reduceMotion: ReduceMotion.Never }),
      ReduceMotion.Never,
    );
  }, [opacity]);

  const style = useAnimatedStyle(() => ({ opacity: opacity.value }));

  return (
    <View style={styles.background}>
      <Animated.View style={[styles.fill, style]} onLayout={splashWaitsForScreen(initialPathname) ? undefined : reveal}>
        <FirstScreenReady.Provider value={reveal}>{children}</FirstScreenReady.Provider>
      </Animated.View>
    </View>
  );
}

// onLayout da primeira tela pronta. Chamar de novo (outra tela, outra montagem) não faz nada.
export function useFirstScreenReady(): () => void {
  return useContext(FirstScreenReady);
}

const styles = StyleSheet.create({
  background: { flex: 1, backgroundColor: colors.background },
  fill: { flex: 1 },
});
