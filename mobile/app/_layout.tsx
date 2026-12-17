import { useEffect } from 'react';
import { Stack, useRouter, type ErrorBoundaryProps } from 'expo-router';
import { useFonts } from 'expo-font';
import { Manrope_500Medium, Manrope_600SemiBold, Manrope_700Bold, Manrope_800ExtraBold } from '@expo-google-fonts/manrope';
import * as SplashScreen from 'expo-splash-screen';
import { View, Text, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { KeyboardProvider } from 'react-native-keyboard-controller';
import { colors, fontFamily, typography, spacing } from '../constants/tokens';
import { FilledButton } from '../components/filled-button';
import { TextLink } from '../components/text-link';
import { clearInheritedLoginOnce } from '../lib/inherited-session';
import { useReduceMotion } from '../hooks/use-reduce-motion';
import { FirstScreenReveal } from '../components/first-screen-reveal';
import {
  SPLASH_HIDE_OPTIONS,
  onboardingScreenOptions,
  productScreenOptions,
  raizScreenOptions,
  scanScreenOptions,
  stackScreenOptions,
} from '../lib/transitions';

SplashScreen.preventAutoHideAsync().catch(() => {});
// 4c: iOS faz um cross-dissolve nativo com esta duração (curva do UIKit, não
// ease.saida); Android ignora `fade` e sempre esmaece, com AccelerateInterpolator.
SplashScreen.setOptions(SPLASH_HIDE_OPTIONS);

export default function RootLayout() {
  // First launch of this build: drop a login inherited from the old app (see lib/inherited-session.ts).
  useEffect(() => {
    clearInheritedLoginOnce();
  }, []);

  const reduceMotion = useReduceMotion();

  const [fontsLoaded] = useFonts({
    Manrope_500Medium,
    Manrope_600SemiBold,
    Manrope_700Bold,
    Manrope_800ExtraBold,
  });

  // O splash segue enquanto a Manrope carrega e só sai quando a primeira tela
  // desenha (FirstScreenReveal, 4c), em vez de splash → spinner → Raiz.
  if (!fontsLoaded) {
    return <View style={{ flex: 1, backgroundColor: colors.background }} />;
  }

  // Transições da prancha 6: empilhar/desempilhar e modal usam a animação nativa
  // (fora dos tokens); "Reduzir movimento" troca todas por aparecer suave.
  // KeyboardProvider (prancha 7f): entrega a altura animada do teclado, quadro a
  // quadro e na curva do sistema, à lista e à folha Acompanhar. "Reduzir movimento"
  // não o desliga: o teclado segue o sistema.
  return (
    <KeyboardProvider>
      <FirstScreenReveal>
        <Stack screenOptions={{ headerShown: false, ...stackScreenOptions(reduceMotion) }}>
          <Stack.Screen name="index" options={raizScreenOptions()} />
          <Stack.Screen name="onboarding" options={onboardingScreenOptions()} />
          <Stack.Screen name="scan" options={scanScreenOptions(reduceMotion)} />
          <Stack.Screen name="product/[id]" options={({ route }) => productScreenOptions(route.params as Record<string, unknown> | undefined, reduceMotion)} />
        </Stack>
      </FirstScreenReveal>
    </KeyboardProvider>
  );
}

// Global error boundary (expo-router convention: a named `ErrorBoundary` export
// from the root layout catches any render error below it). Gray, like every
// other "absence" state: no red/amber (those are for blocking errors / stale
// stores). Two exits, neither a literal "voltar" beyond the button. No data hooks
// beyond the router: whatever broke may be the data layer or analytics.
export function ErrorBoundary({ retry }: ErrorBoundaryProps) {
  const router = useRouter();
  // Renderiza no lugar da pilha, então nenhuma tela vai tirar o splash por ela.
  useEffect(() => {
    SplashScreen.hide();
  }, []);
  return (
    <SafeAreaView style={styles.screen}>
      <View style={styles.body}>
        <Text style={styles.headline}>Algo deu errado</Text>
        <Text style={styles.support}>Não deu para mostrar esta tela. Comece de novo pelo início.</Text>
        <View style={styles.actions}>
          <FilledButton
            label="Voltar ao início ›"
            onPress={() => {
              // Navigate first, then clear the boundary so the new route (not
              // the one that crashed) is what re-renders.
              router.replace('/');
              retry();
            }}
          />
          <TextLink label="Tentar esta tela de novo" onPress={() => retry()} />
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  body: { flex: 1, justifyContent: 'center', paddingHorizontal: spacing.xl },
  headline: {
    fontFamily: fontFamily.bold,
    fontSize: 22,
    lineHeight: 26,
    letterSpacing: -0.22,
    color: colors.secondary,
  },
  support: { ...typography.support, color: colors.secondary, marginTop: spacing.sm },
  actions: { gap: spacing.md - 2, marginTop: spacing.lg + 2 },
});
