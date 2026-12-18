import { useCallback, useEffect, useRef, useState } from 'react';
import { View, Text, Image, ScrollView, StyleSheet, Linking } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Animated from 'react-native-reanimated';
import { useLocalSearchParams, useNavigation, useRouter, useFocusEffect, type NativeStackNavigationProp } from 'expo-router';
import { colors, fontFamily, typography, spacing, targets, radii } from '../../constants/tokens';
import { motion } from '../../constants/motion';
import { BackLink } from '../../components/back-link';
import { BlockLabel } from '../../components/block-label';
import { AmberBanner } from '../../components/amber-banner';
import { StoreRow } from '../../components/store-row';
import { StorePickerSheet } from '../../components/store-picker-sheet';
import { AcompanharSheet } from '../../components/acompanhar-sheet';
import { TextLink } from '../../components/text-link';
import { FilledButton } from '../../components/filled-button';
import { Provenance } from '../../components/provenance';
import { ListRow } from '../../components/list-row';
import { SkeletonBar, SkeletonRows } from '../../components/skeleton';
import { FadeInContent } from '../../components/fade-in-content';
import { appear, appearAfterVanish, layoutSpring, vanish } from '../../components/motion-presets';
import { useReduceMotion } from '../../hooks/use-reduce-motion';
import { useMomentary } from '../../hooks/use-momentary';
import { useLoadPhase } from '../../hooks/use-load-phase';
import { useLocation } from '../../hooks/use-location';
import { useProduct } from '../../hooks/use-product';
import { useStores } from '../../hooks/use-stores';
import { useTrackedItems } from '../../hooks/use-tracked-items';
import { useSizeAlternatives } from '../../hooks/use-size-alternatives';
import { useAnalytics } from '../../hooks/use-analytics';
import { formatBRL } from '../../hooks/use-search';
import { freshnessLabel, formatSize, nameWithSize, resolveSizeAlternatives, sizeOptionTappedPayload } from '../../lib/resposta';
import { searchFieldRef } from '../../lib/search-focus';
import { VIA_SCAN } from '../../lib/transitions';
import { trackedRowLabel } from '../../lib/tracked-items';
import { resolveHereStore } from '../../lib/ajustes';
import { getPreferredChain, setPreferredChain } from '../../lib/preferred-store';

export default function ProductScreen() {
  const router = useRouter();
  // `name` is what the origin row showed, so the loading header can be real (3e).
  const { id, name: originName, via } = useLocalSearchParams<{ id: string; name?: string; via?: string }>();
  const navigation = useNavigation<NativeStackNavigationProp<Record<string, object | undefined>>>();
  const { latitude, longitude } = useLocation({ autoRequest: false });
  const { track, trackScreen, trackProductView, trackListAdd, trackAlertCreated } = useAnalytics();

  const [preferredChain, setPreferredChainState] = useState<string | null>(null);
  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      getPreferredChain().then((chain) => {
        if (!cancelled) setPreferredChainState(chain);
      });
      return () => {
        cancelled = true;
      };
    }, []),
  );

  const { stores: nearbyStores, isLoading: storesLoading } = useStores(latitude, longitude);
  // Same resolution Ajustes uses, over all active stores (not just those with a price for this product).
  const hereChain = resolveHereStore(nearbyStores, preferredChain)?.chainLabel ?? null;
  const { view, product, isLoading, error, notFound, retry } = useProduct({ productId: id, userLat: latitude, userLng: longitude, hereChain });
  const { trackedState, isSubmitting, error: trackError, clearError: clearTrackError, trackWithAlert, trackWithoutAlert } = useTrackedItems(id);
  const { candidates: sizeCandidates } = useSizeAlternatives(product);
  const { phase, fadeIn, restart } = useLoadPhase(!notFound && !error && (isLoading || !view || !product));
  const [expanded, setExpanded] = useState(false);
  const [pickerVisible, setPickerVisible] = useState(false);
  const [acompanharVisible, setAcompanharVisible] = useState(false);
  const reduce = useReduceMotion();

  // 7c: while the Acompanhar sheet is up (and while it descends) the row keeps
  // showing what it showed when the sheet opened; it swaps only once the sheet
  // is gone, so the eye sees what changed. The release takes two renders: the
  // first registers the exiting/layout animations (Reanimated uses what was set
  // before the change), the second makes the change.
  const [acompanharHeld, setAcompanharHeld] = useState(false);
  const [releaseTracked, setReleaseTracked] = useState(false);
  const [trackSwap, raiseTrackSwap] = useMomentary<true>(motion.saida.duration + motion.suave.duration);
  const heldTracked = useRef(trackedState);
  if (!acompanharHeld) heldTracked.current = trackedState;
  const shownTracked = heldTracked.current;
  useEffect(() => {
    if (!releaseTracked) return;
    setReleaseTracked(false);
    setAcompanharHeld(false);
  }, [releaseTracked]);
  // Height grows with spring.layout and what is below moves with it; under
  // "Reduzir movimento" the height changes in a hard cut, the texts still fade.
  const trackedLayout = trackSwap && !reduce ? layoutSpring : undefined;
  const onAcompanharClosed = useCallback(() => {
    raiseTrackSwap(true);
    setReleaseTracked(true);
  }, [raiseTrackSwap]);

  // 7g: the chosen market applies only after the "trocar" sheet has finished
  // descending; then only what changed (subphrase, "você está aqui" border and
  // its "trocar ›") appears in 200 ms. Numbers swap directly, ONDE order stays.
  const pendingChain = useRef<string | null>(null);
  const [hereSwaps, setHereSwaps] = useState(0);
  const [hereFade, raiseHereFade] = useMomentary<true>(motion.suave.duration);
  const onPickerClosed = useCallback(() => {
    const chain = pendingChain.current;
    if (!chain) return;
    pendingChain.current = null;
    setPreferredChainState(chain);
    setHereSwaps((n) => n + 1);
    if (!reduce) raiseHereFade(true);
  }, [reduce, raiseHereFade]);

  // Chegou do Scanner por replace (aparecer suave, 6c). A animação da tela é uma
  // opção só, para entrar e para sair: terminada a entrada, solta o `via` para
  // que "‹ voltar" volte a ser o desempilhar lateral.
  useEffect(() => {
    if (via !== VIA_SCAN) return;
    return navigation.addListener('transitionEnd', () => router.setParams({ via: undefined }));
  }, [via, navigation, router]);

  useEffect(() => {
    trackScreen('resposta');
  }, [trackScreen]);

  useEffect(() => {
    // Per-branch, not per-chain — the point is impression counts for the
    // B2B pitch (decisão 15), which cares about the physical stores shown.
    if (view) trackProductView(id, view.branchRows.map((b) => b.storeId));
    // Only re-fire when the resolved view itself changes, not on every
    // trackProductView identity change (same pattern as Raiz's trackSearch).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view, id]);

  const goToSearch = useCallback(() => {
    // The screen underneath may be Raiz, another product (arrived via QUAL
    // TAMANHO) or nothing (deep link), so go to Raiz explicitly: dismissTo pops
    // back to it when it is in the stack and navigates to it otherwise.
    // shortcut: fixed 400 ms wait before focusing, to cover a cold Raiz mount —
    // upgrade: Raiz reads a "focus search" flag in lib/search-focus.ts on mount.
    router.dismissTo('/');
    setTimeout(() => searchFieldRef.current?.focus(), 400);
  }, [router]);

  const handleSwap = useCallback(async (chainLabel: string) => {
    await setPreferredChain(chainLabel);
    pendingChain.current = chainLabel;
    setPickerVisible(false);
  }, []);

  // The winner is a chain now, not a single store — resolve one real branch
  // of it (matching the chain's winning price) for the analytics store_id,
  // rather than dropping it or attaching a fake chain-as-store id.
  const winnerStoreId = view
    ? (() => {
        const winnerRow = view.whereRows.find((r) => r.isWinner);
        return winnerRow ? view.branchRows.find((b) => b.chainLabel === winnerRow.chainLabel && b.price === winnerRow.price)?.storeId : undefined;
      })()
    : undefined;

  const handleTrackWithAlert = useCallback(
    async (targetPrice: number) => {
      const ok = await trackWithAlert(targetPrice);
      if (ok) {
        setAcompanharVisible(false);
        trackListAdd(id, winnerStoreId);
        trackAlertCreated(id, winnerStoreId);
      }
    },
    [trackWithAlert, id, winnerStoreId, trackListAdd, trackAlertCreated],
  );

  // No vibration, toast, confetti or animated check (7c): the row swap after
  // the sheet descends is the only confirmation.
  const handleTrackWithoutAlert = useCallback(async () => {
    const ok = await trackWithoutAlert();
    if (ok) {
      setAcompanharVisible(false);
      trackListAdd(id, winnerStoreId);
    }
  }, [trackWithoutAlert, id, winnerStoreId, trackListAdd]);

  const openAcompanhar = () => {
    clearTrackError();
    setAcompanharHeld(true);
    setAcompanharVisible(true);
  };

  // Id that does not exist / is not a uuid (deep link, stale link): a fact about
  // the product, not a connection problem. Two exits; the search one reuses the
  // Raiz field via lib/search-focus.ts.
  if (notFound) {
    return (
      <SafeAreaView style={styles.screen}>
        <Header onBack={() => router.back()} />
        <View style={styles.body}>
          <Text style={styles.stateHeadline}>Não achamos esse produto</Text>
          <View style={styles.stateActions}>
            <FilledButton label="Buscar pelo nome ›" onPress={goToSearch} />
            <TextLink label="Escanear o código" onPress={() => router.replace('/scan')} />
          </View>
        </View>
      </SafeAreaView>
    );
  }

  if (isLoading || !view || !product) {
    // Reuses the exact offline pattern already shipped for Resultado
    // (mobile/app/index.tsx) — same underlying reality (a failed Supabase
    // read), not a new invented state.
    if (error || phase === 'offline') {
      return (
        <SafeAreaView style={styles.screen}>
          <Header onBack={() => router.back()} />
          <View style={styles.body}>
            <Text style={styles.stateHeadline}>Sem conexão</Text>
            <Text style={styles.stateSupport}>Não deu para buscar os preços de hoje. Verifique a rede e tente de novo.</Text>
            <View style={styles.stateActions}>
              <FilledButton
                label="Tentar de novo ›"
                onPress={() => {
                  restart();
                  retry();
                }}
              />
              <TextLink label="Ajustes de rede do aparelho" onPress={() => Linking.openSettings()} />
            </View>
          </View>
        </SafeAreaView>
      );
    }
    // 3e: "voltar" and the name known at the origin are real from the start;
    // title, subphrase and ONDE become bars only after 300 ms.
    return (
      <SafeAreaView style={styles.screen}>
        <Header onBack={() => router.back()} />
        <View style={[styles.body, styles.skeletonBody]}>
          <View style={styles.skeletonTitleBlock}>
            {originName ? <Text style={styles.nameLine}>{originName}</Text> : null}
            {phase === 'skeleton' ? (
              <>
                <SkeletonBar width="90%" height={26} radius={8} />
                <SkeletonBar width="55%" height={26} radius={8} />
                <View style={styles.skeletonSubphrase}>
                  <SkeletonBar width="70%" height={12} />
                </View>
              </>
            ) : null}
          </View>
          {phase === 'skeleton' ? <SkeletonRows thumbnail /> : null}
        </View>
      </SafeAreaView>
    );
  }

  const nameLine = nameWithSize(product.name, product.sizeValue, product.sizeUnit);
  const qualTamanho = view.pricePerUnit ? resolveSizeAlternatives(product, view.pricePerUnit.value, sizeCandidates) : null;
  // Nearest priced branch OF the 'aqui' chain only (none if it has no price row).
  const nearestBranchId = view.branchRows.reduce<{ id: string; km: number } | null>((best, b) => {
    if (b.distanceKm == null || b.chainLabel !== hereChain) return best;
    return !best || b.distanceKm < best.km ? { id: b.storeId, km: b.distanceKm } : best;
  }, null)?.id;

  return (
    <SafeAreaView style={styles.screen}>
      <Header onBack={() => router.back()} />
      <FadeInContent animate={fadeIn} style={styles.content}>
        <ScrollView style={styles.body} contentContainerStyle={styles.bodyContent}>
          <View style={styles.titleBlock}>
            {product.imageUrl ? <Image source={{ uri: product.imageUrl }} style={styles.photo} /> : null}
            <Text style={styles.nameLine}>{nameLine}</Text>
            <Text style={[styles.title, view.mode === 'no-price' && styles.titleMuted]}>
              {view.title}
              {view.price != null ? <Text style={styles.titlePrice}>: {formatBRL(view.price)}</Text> : null}
            </Text>
            {view.mode === 'comparison' && (view.pricePerUnit || view.comparison) ? (
              // Keyed by market swap: remounts (and fades, 7g) only when "aqui" changes.
              <Animated.View key={`sub-${hereSwaps}`} entering={hereFade ? appear : undefined}>
                <Text style={styles.subphrase}>
                  {view.pricePerUnit ? `${formatBRL(view.pricePerUnit.value)}/${view.pricePerUnit.unit}` : null}
                  {view.pricePerUnit && view.comparison ? ' · ' : null}
                  {view.comparison
                    ? `${formatBRL(view.comparison.amount)} a menos que no ${view.comparison.storeName}${view.comparison.isHere ? ', onde você está' : ''}`
                    : null}
                </Text>
              </Animated.View>
            ) : null}
            {view.mode === 'no-price' ? (
              <Text style={styles.subphrase}>Nenhum dos 4 mercados atualizou este produto na rodada de hoje.</Text>
            ) : null}
          </View>

          <View style={styles.whereBlock}>
            {view.staleStores.map((s) => (
              <AmberBanner key={s.storeName}>{`${s.storeName}: preços de ${s.daysAgo} dias atrás`}</AmberBanner>
            ))}
            <BlockLabel>ONDE</BlockLabel>
            {expanded
              ? // "Filiais só em 'ver todos os mercados'" — every physical
                // location, unfiltered, no winner/chain-level badges (those are
                // a chain concept). The single geographically nearest branch
                // still gets isHere, informational only.
                view.branchRows.map((branch) => (
                  <StoreRow
                    key={branch.storeId}
                    storeName={branch.storeName}
                    distanceKm={branch.distanceKm}
                    price={branch.price}
                    isWinner={false}
                    isHere={branch.storeId === nearestBranchId}
                    freshnessLabel={freshnessLabel(branch.daysAgo)}
                    muted={branch.isStale}
                    animateHere={!!hereFade}
                    onSwap={() => setPickerVisible(true)}
                  />
                ))
              : view.whereRows.map((row) => (
                  <StoreRow
                    key={row.chainLabel}
                    storeName={row.chainLabel}
                    distanceKm={row.distanceKm}
                    price={row.price}
                    isWinner={row.isWinner}
                    isHere={row.isHere}
                    freshnessLabel={freshnessLabel(row.daysAgo)}
                    animateHere={!!hereFade}
                    onSwap={() => setPickerVisible(true)}
                  />
                ))}
            {/* Expanded, the nearest branch of the 'aqui' chain already carries 'você está aqui'; a second row would duplicate it. */}
            {view.hereAbsent && !(expanded && nearestBranchId) ? (
              <StoreRow
                key={`absent-${view.hereAbsent}`}
                storeName={view.hereAbsent}
                distanceKm={nearbyStores.find((st) => st.chainLabel === view.hereAbsent)?.distanceKm ?? null}
                price={null}
                isWinner={false}
                isHere
                absent
                freshnessLabel={null}
                onSwap={() => setPickerVisible(true)}
              />
            ) : null}
            {!expanded && view.whereHasMore ? <TextLink label="ver todos os mercados" onPress={() => setExpanded(true)} /> : null}
            {/* 7c: "acompanhar este item ›" fades out in 150 ms, then the two new
                lines fade in (200 ms); only after a save, never on load. */}
            <Animated.View layout={trackedLayout}>
              {shownTracked?.isTracked ? (
                <Animated.View
                  key="tracked"
                  style={styles.trackedBlock}
                  entering={trackSwap ? appearAfterVanish : undefined}
                  exiting={trackSwap ? vanish : undefined}
                >
                  <Text style={styles.trackedLabel}>{trackedRowLabel(shownTracked)}</Text>
                  <TextLink label="editar" onPress={openAcompanhar} />
                </Animated.View>
              ) : (
                <Animated.View key="untracked" entering={trackSwap ? appearAfterVanish : undefined} exiting={trackSwap ? vanish : undefined}>
                  <TextLink label="acompanhar este item" onPress={openAcompanhar} />
                </Animated.View>
              )}
            </Animated.View>
          </View>

          {qualTamanho && qualTamanho.kind !== 'none' ? (
            <Animated.View style={styles.whereBlock} layout={trackedLayout}>
              <BlockLabel>QUAL TAMANHO</BlockLabel>
              {qualTamanho.kind === 'current-best' ? (
                <ListRow title={qualTamanho.label} muted />
              ) : (
                qualTamanho.items.map((item) => (
                  <ListRow
                    key={item.productId}
                    title={item.name}
                    subtitle={`${item.pricePerUnitLabel} · menor no ${item.storeName}`}
                    chevron
                    chevronColor={colors.brand}
                    onPress={() => {
                      const { productId, metadata } = sizeOptionTappedPayload(product, item);
                      track('size_option_tapped', { productId, metadata });
                      router.push({ pathname: '/product/[id]', params: { id: item.productId, name: item.name } });
                    }}
                  />
                ))
              )}
            </Animated.View>
          ) : null}

          <Animated.View layout={trackedLayout}>
            <Provenance>{view.footerNote}</Provenance>
          </Animated.View>
        </ScrollView>
      </FadeInContent>
      <StorePickerSheet
        visible={pickerVisible}
        stores={nearbyStores}
        isLoading={storesLoading}
        onClose={() => setPickerVisible(false)}
        onClosed={onPickerClosed}
        onPick={handleSwap}
      />
      <AcompanharSheet
        visible={acompanharVisible}
        productName={product.name}
        productSize={product.sizeValue != null ? formatSize(product.sizeValue, product.sizeUnit) : null}
        // Editando um item já acompanhado: o alvo já salvo vence sobre o
        // preço de hoje (a sugestão original só vale na primeira vez).
        suggestedPrice={trackedState?.isTracked && trackedState.targetPrice != null ? trackedState.targetPrice : view.price}
        todayPrice={view.price}
        todayStoreName={view.whereRows.find((r) => r.isWinner)?.chainLabel ?? null}
        isSubmitting={isSubmitting}
        saveFailed={trackError}
        onClose={() => setAcompanharVisible(false)}
        onClosed={onAcompanharClosed}
        onTrackWithAlert={handleTrackWithAlert}
        onTrackWithoutAlert={handleTrackWithoutAlert}
      />
    </SafeAreaView>
  );
}

function Header({ onBack }: { onBack: () => void }) {
  return (
    <View style={styles.header}>
      <BackLink onPress={onBack} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  header: {
    paddingHorizontal: spacing.md,
    height: targets.touch + spacing.sm,
    justifyContent: 'center',
  },
  body: {
    flex: 1,
    paddingHorizontal: spacing.xl,
  },
  bodyContent: {
    paddingBottom: spacing.xl,
    gap: spacing.xl + 2,
  },
  content: {
    flex: 1,
  },
  skeletonBody: {
    paddingTop: spacing.sm,
    gap: 18,
  },
  skeletonTitleBlock: {
    gap: 10,
  },
  skeletonSubphrase: {
    marginTop: spacing.xs,
  },
  titleBlock: {
    gap: spacing.sm,
  },
  photo: {
    width: 96,
    height: 96,
    borderRadius: radii.md,
    marginBottom: spacing.xs,
  },
  nameLine: {
    fontFamily: fontFamily.semibold,
    fontSize: 15,
    lineHeight: 19,
    color: colors.secondary,
  },
  title: {
    ...typography.title,
    color: colors.ink,
    lineHeight: 30,
    letterSpacing: -0.26,
  },
  titleMuted: {
    color: colors.secondary,
  },
  titlePrice: {
    fontFamily: fontFamily.extrabold,
  },
  subphrase: {
    ...typography.support,
    color: colors.secondary,
    lineHeight: 20,
  },
  whereBlock: {
    gap: spacing.sm,
  },
  trackedBlock: {
    gap: 2,
  },
  trackedLabel: {
    ...typography.support,
    color: colors.secondary,
    height: targets.touch,
    textAlignVertical: 'center',
  },
  stateHeadline: {
    fontFamily: fontFamily.bold,
    fontSize: 22,
    lineHeight: 26,
    letterSpacing: -0.22,
    // Estado sem lista é ausência, não fato dado: cinza (secondary), como o
    // "Nenhum produto com ..." da Raiz.
    color: colors.secondary,
    marginTop: spacing.lg,
  },
  stateSupport: {
    ...typography.support,
    color: colors.secondary,
    marginTop: spacing.sm,
  },
  stateActions: {
    gap: spacing.md - 2,
    marginTop: spacing.lg + 2,
  },
});
