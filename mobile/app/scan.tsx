import { useCallback, useEffect, useRef, useState } from 'react';
import { View, Text, StyleSheet, Linking } from 'react-native';
import { useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Camera, useCameraDevice, useCameraPermission, useCodeScanner } from 'react-native-vision-camera';
import Animated, { useSharedValue, useAnimatedStyle, withRepeat, withTiming, Easing, runOnJS } from 'react-native-reanimated';
import { colors, dark, fontFamily, typography, radii, spacing, targets, borderWidth, tabularNums } from '../constants/tokens';
import { ease, motion } from '../constants/motion';
import { useReduceMotion } from '../hooks/use-reduce-motion';
import { FilledButton } from '../components/filled-button';
import { TextLink } from '../components/text-link';
import { PressableFeedback } from '../components/pressable-feedback';
import { Provenance } from '../components/provenance';
import { triggerNotification } from '../hooks/use-haptics';
import { useAnalytics } from '../hooks/use-analytics';
import { useMarketFreshness, MATAO_CHAIN_COUNT } from '../hooks/use-market-freshness';
import { useScanLookup } from '../hooks/use-scan-lookup';
import { shouldProcessScan, resolveScanSurface, type ScanGateState, type ScanPhase } from '../lib/scan';
import { searchFieldRef } from '../lib/search-focus';
import { VIA_SCAN } from '../lib/transitions';

const FRAME_SIZE = 260;
const CORNER_SIZE = 32;
const FRAME_STROKE = 3;
const FRAME_RADIUS = 8;

type Phase = ScanPhase;

// Scanner (Etapa 6, decisão 6a–6c / artefato seção 5). Permissão de câmera é
// pedida aqui — nunca antes — porque esta rota só é alcançada pelo toque em
// "Escanear" na Raiz (mobile/CLAUDE.md "Permissões com contexto"). Sem
// histórico de leituras: uma leitura vai direto para a Resposta ou vira o
// cartão "não achamos", nunca uma lista.
export default function ScanScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { hasPermission, requestPermission } = useCameraPermission();
  const device = useCameraDevice('back');
  const { track } = useAnalytics();
  const { lookup } = useScanLookup();
  const freshCount = useMarketFreshness();

  const [phase, setPhaseState] = useState<Phase>('checking');
  const phaseRef = useRef<Phase>('checking');
  const setPhase = useCallback((p: Phase) => {
    phaseRef.current = p;
    setPhaseState(p);
  }, []);
  const [unknownEan, setUnknownEan] = useState<string | null>(null);
  const gateRef = useRef<ScanGateState>({ lastCode: null, lastReadAt: null });

  useEffect(() => {
    track('scan_opened');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      let granted = hasPermission;
      if (!granted) granted = await requestPermission();
      if (cancelled) return;
      if (!granted) {
        track('scan_permission_denied');
        setPhase('denied');
        return;
      }
      setPhase('scanning');
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Back from Ajustes with the camera now granted. The vision-camera hook
  // refreshes `hasPermission` on every app-state change, but the effect above
  // reads it once, at mount. iOS usually kills the app when a permission
  // changes in Ajustes (it then relaunches cold and never gets here), but when
  // the process survives this reopens the camera instead of leaving the screen
  // on "Sem acesso à câmera".
  useEffect(() => {
    if (phase === 'denied' && hasPermission) setPhase('scanning');
  }, [phase, hasPermission, setPhase]);

  const goToSearch = useCallback(() => {
    router.back();
    // Lets the pop transition start before focusing — see lib/search-focus.ts.
    requestAnimationFrame(() => searchFieldRef.current?.focus());
  }, [router]);

  const handleReadAnother = useCallback(() => {
    gateRef.current = { lastCode: null, lastReadAt: null };
    setUnknownEan(null);
    setPhase('scanning');
  }, [setPhase]);

  const handleCode = useCallback(
    async (code: string) => {
      if (phaseRef.current !== 'scanning') return;
      const now = Date.now();
      if (!shouldProcessScan(code, gateRef.current, now)) return;
      gateRef.current = { lastCode: code, lastReadAt: now };

      // 7b: vibração de sucesso no instante da leitura; a moldura fecha e segura
      // até motion.confirma contado daqui, não do fim da consulta.
      setPhase('reading');
      triggerNotification();

      const result = await lookup(code);
      track('scan_read', { productId: result.status === 'hit' ? result.productId : undefined, metadata: { ean: code, result: result.status } });
      const hold = Math.max(0, motion.confirma - (Date.now() - now));

      if (result.status === 'hit') {
        // replace, não push: a pilha fica Raiz → Resposta, nunca Raiz → Scanner → Resposta (6c).
        setTimeout(() => router.replace({ pathname: '/product/[id]', params: { id: result.productId, via: VIA_SCAN } }), hold);
      } else {
        track('scan_unknown_ean', { metadata: { ean: code } });
        setTimeout(() => {
          setUnknownEan(code);
          setPhase('unknown');
        }, hold);
      }
    },
    [lookup, router, track, setPhase],
  );

  const codeScanner = useCodeScanner({
    codeTypes: ['ean-13', 'ean-8'],
    onCodeScanned: (codes) => {
      const value = codes[0]?.value;
      if (value) handleCode(value);
    },
  });

  const surface = resolveScanSurface(phase, !!device);
  if (surface === 'denied') {
    return <DeniedState headline="Sem acesso à câmera" linkLabel="Abrir Ajustes do aparelho" onBuscar={goToSearch} onLink={() => Linking.openSettings()} />;
  }
  // No camera hardware (the iOS Simulator always lands here). Ajustes cannot
  // help, so the text exit is the typed search again, in other words.
  if (surface === 'no-camera') {
    return <DeniedState headline="Sem câmera neste aparelho" linkLabel="Digitar o nome em vez disso" onBuscar={goToSearch} onLink={goToSearch} />;
  }

  const frameState = phase === 'reading' ? 'success' : phase === 'unknown' ? 'muted' : 'idle';
  const showCameraLayer = !!device && phase !== 'checking';

  return (
    <View style={styles.root}>
      <StatusBar style="light" />
      {showCameraLayer && (
        <Camera style={StyleSheet.absoluteFill} device={device!} isActive codeScanner={codeScanner} />
      )}
      <View style={styles.scrim} pointerEvents="none" />

      <View style={[styles.topBar, { paddingTop: insets.top + spacing.sm }]}>
        <PressableFeedback feedback="link" onPress={() => router.back()} accessibilityRole="button" accessibilityLabel="Fechar" hitSlop={8} style={styles.closeTarget}>
          <Text style={styles.closeLabel}>fechar</Text>
        </PressableFeedback>
      </View>

      <View style={styles.center}>
        <ScanFrame state={frameState} />
        {phase !== 'unknown' && <Text style={styles.instruction}>Aponte para o código de barras</Text>}
      </View>

      {phase !== 'unknown' ? (
        <View style={[styles.bottomLinks, { paddingBottom: Math.max(insets.bottom, spacing.xl) }]}>
          <TextLink label="Digitar o nome em vez disso" color={colors.brand} onPress={goToSearch} />
        </View>
      ) : (
        unknownEan && (
          <View style={[styles.cardWrap, { paddingBottom: Math.max(insets.bottom, spacing.xl) }]}>
            <UnknownCard ean={unknownEan} freshCount={freshCount} onBuscar={goToSearch} onLerOutro={handleReadAnother} />
          </View>
        )
      )}
    </View>
  );
}

function ScanFrame({ state }: { state: 'idle' | 'success' | 'muted' }) {
  const reduce = useReduceMotion();
  const translateY = useSharedValue(0);
  // 0 = cantos de leitura, 1 = cantos que se encontram no meio de cada lado.
  const grow = useSharedValue(0);
  const [closed, setClosed] = useState(false);

  useEffect(() => {
    if (state !== 'idle') return;
    translateY.value = 0;
    translateY.value = withRepeat(withTiming(FRAME_SIZE - 20, { duration: 1600, easing: Easing.inOut(Easing.ease) }), -1, true);
  }, [state, translateY]);

  // 7b: os 4 cantos crescem juntos em 150 ms (ease.entrada, a exceção da
  // prancha 9a); só então fundo claro e brilho entram em corte seco. Com
  // "Reduzir movimento" a moldura inteira entra em corte seco no instante.
  useEffect(() => {
    if (state !== 'success') {
      grow.value = 0;
      setClosed(false);
      return;
    }
    if (reduce) {
      grow.value = 1;
      setClosed(true);
      return;
    }
    grow.value = withTiming(1, { duration: motion.saida.duration, easing: ease.entrada }, (done) => {
      if (done) runOnJS(setClosed)(true);
    });
    // Lido no instante da leitura; trocar o ajuste no meio não refaz a moldura.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state, grow]);

  const laserStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: translateY.value }],
  }));
  const cornerStyle = useAnimatedStyle(() => {
    const size = CORNER_SIZE + (FRAME_SIZE / 2 - CORNER_SIZE) * grow.value;
    return { width: size, height: size };
  });

  // Lendo: cantos #12A08C; a partir da leitura, #7FD9C8.
  const cornerColor = state === 'muted' ? colors.absence : state === 'success' ? colors.laser : colors.brand;

  return (
    <View style={styles.frame}>
      {closed ? (
        <View style={styles.frameClosed} />
      ) : (
        <>
          <Animated.View style={[styles.corner, styles.cornerTL, { borderColor: cornerColor }, cornerStyle]} />
          <Animated.View style={[styles.corner, styles.cornerTR, { borderColor: cornerColor }, cornerStyle]} />
          <Animated.View style={[styles.corner, styles.cornerBL, { borderColor: cornerColor }, cornerStyle]} />
          <Animated.View style={[styles.corner, styles.cornerBR, { borderColor: cornerColor }, cornerStyle]} />
        </>
      )}
      {state === 'idle' && <Animated.View style={[styles.laser, laserStyle]} />}
    </View>
  );
}

function DeniedState({ headline, linkLabel, onBuscar, onLink }: { headline: string; linkLabel: string; onBuscar: () => void; onLink: () => void }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.deniedScreen, { paddingTop: insets.top + spacing.xl, paddingBottom: Math.max(insets.bottom, spacing.xl) }]}>
      {/* Ausência em cinza, sem ícone — mesmo tratamento do "Nenhum produto
          com ..." em app/index.tsx: um fato, não um erro visual. */}
      <Text style={styles.deniedHeadline}>{headline}</Text>
      <View style={styles.stateActions}>
        <FilledButton label="Buscar pelo nome ›" onPress={onBuscar} />
        <TextLink label={linkLabel} onPress={onLink} />
      </View>
    </View>
  );
}

function UnknownCard({
  ean,
  freshCount,
  onBuscar,
  onLerOutro,
}: {
  ean: string;
  freshCount: number | null;
  onBuscar: () => void;
  onLerOutro: () => void;
}) {
  return (
    <View style={styles.card}>
      <Text style={styles.cardTitle}>Não achamos esse produto</Text>
      <Text style={styles.cardEan}>{ean}</Text>
      <View style={styles.cardProvenance}>
        <Provenance>{`preços de hoje${freshCount != null ? ` · ${freshCount} de ${MATAO_CHAIN_COUNT} mercados` : ''}`}</Provenance>
      </View>
      <View style={styles.stateActions}>
        <FilledButton label="Buscar pelo nome ›" onPress={onBuscar} />
        <TextLink label="Ler outro código" onPress={onLerOutro} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: dark.bg, // superfície escura — só o scanner (CLAUDE.md, prancha 9a)
  },
  scrim: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: dark.bg,
    opacity: 0.25,
  },
  topBar: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    paddingHorizontal: spacing.xl,
  },
  closeTarget: {
    height: targets.touch,
    justifyContent: 'center',
    paddingHorizontal: spacing.sm,
    marginRight: -spacing.sm,
  },
  closeLabel: {
    fontFamily: fontFamily.semibold,
    fontSize: 16,
    color: '#fff',
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xl,
  },
  instruction: {
    ...typography.phrase,
    color: '#fff',
    textAlign: 'center',
  },
  frame: {
    width: FRAME_SIZE,
    height: FRAME_SIZE,
  },
  corner: {
    position: 'absolute',
    width: CORNER_SIZE,
    height: CORNER_SIZE,
  },
  cornerTL: { top: 0, left: 0, borderTopWidth: FRAME_STROKE, borderLeftWidth: FRAME_STROKE, borderTopLeftRadius: FRAME_RADIUS },
  cornerTR: { top: 0, right: 0, borderTopWidth: FRAME_STROKE, borderRightWidth: FRAME_STROKE, borderTopRightRadius: FRAME_RADIUS },
  cornerBL: { bottom: 0, left: 0, borderBottomWidth: FRAME_STROKE, borderLeftWidth: FRAME_STROKE, borderBottomLeftRadius: FRAME_RADIUS },
  cornerBR: { bottom: 0, right: 0, borderBottomWidth: FRAME_STROKE, borderRightWidth: FRAME_STROKE, borderBottomRightRadius: FRAME_RADIUS },
  laser: {
    position: 'absolute',
    left: 10,
    right: 10,
    top: 0,
    height: 2,
    backgroundColor: colors.laser,
    borderRadius: 1,
  },
  // Moldura inteira (7b, 150–300 ms): fundo claro e brilho do verde sobre
  // escuro, valores do arquivo-fonte da prancha.
  frameClosed: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    borderWidth: FRAME_STROKE,
    borderColor: colors.laser,
    borderRadius: FRAME_RADIUS,
    backgroundColor: 'rgba(127,217,200,0.14)',
    boxShadow: '0 0 24px rgba(127,217,200,0.55)',
  },
  bottomLinks: {
    alignItems: 'center',
    paddingHorizontal: spacing.xl,
  },
  deniedScreen: {
    flex: 1,
    backgroundColor: colors.background,
    paddingHorizontal: spacing.xl,
    justifyContent: 'center',
  },
  deniedHeadline: {
    fontFamily: fontFamily.bold,
    fontSize: 22,
    lineHeight: 26,
    letterSpacing: -0.22,
    color: colors.secondary,
  },
  stateActions: {
    gap: spacing.md - 2,
    marginTop: spacing.lg + 2,
  },
  cardWrap: {
    paddingHorizontal: spacing.xl,
  },
  card: {
    backgroundColor: '#fff',
    borderWidth,
    borderColor: colors.border,
    borderRadius: radii.md,
    padding: spacing.xl,
  },
  cardTitle: {
    ...typography.phrase,
    color: colors.ink,
  },
  cardEan: {
    fontFamily: fontFamily.bold,
    fontSize: 16,
    color: colors.secondary,
    marginTop: spacing.sm,
    ...tabularNums,
  },
  cardProvenance: {
    marginTop: spacing.sm,
  },
});
