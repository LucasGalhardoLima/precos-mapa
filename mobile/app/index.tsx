import { useCallback, useEffect, useMemo, useState } from 'react';
import { View, Text, ScrollView, StyleSheet, Pressable, Linking, BackHandler, Platform } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Animated from 'react-native-reanimated';
import { useRouter, useFocusEffect } from 'expo-router';
import { Settings, ScanLine } from 'lucide-react-native';
import { colors, fontFamily, typography, spacing, targets, radii } from '../constants/tokens';
import { SearchField } from '../components/search-field';
import { ListRow } from '../components/list-row';
import { PressableFeedback } from '../components/pressable-feedback';
import { FilledButton } from '../components/filled-button';
import { TextLink } from '../components/text-link';
import { SkeletonBar, SkeletonRow, SkeletonRows } from '../components/skeleton';
import { FadeInContent } from '../components/fade-in-content';
import { SwapLayer } from '../components/swap-layer';
import { KeyboardAvoidingArea } from '../components/keyboard-avoiding-area';
import { useFirstScreenReady } from '../components/first-screen-reveal';
import { appear, vanish } from '../components/motion-presets';
import { useLoadPhase, type LoadPhase } from '../hooks/use-load-phase';
import { useReveal } from '../hooks/use-reveal';
import { wait } from '../constants/motion';
import { useLocation } from '../hooks/use-location';
import { useSearch, formatBRL } from '../hooks/use-search';
import { useTrackedSummary } from '../hooks/use-tracked-summary';
import { useMarketFreshness, MATAO_CHAIN_LABELS, MATAO_CHAIN_COUNT } from '../hooks/use-market-freshness';
import { useAnalytics } from '../hooks/use-analytics';
import { useNotificationTap } from '../hooks/use-notification-tap';
import { isOnboardingDone } from '../lib/onboarding';
import { syncWithin } from '../lib/onboarding-sync';
import { supabaseSyncDeps } from '../lib/onboarding-sync-deps';
import { computeTitlePhrase, raizBodyState, type RaizBodyState, type TitlePhrase } from '../lib/raiz';
import { searchFieldRef } from '../lib/search-focus';
import { keyboardDismissMode } from '../lib/keyboard';
import { resultadoSwap, shouldClearSearchOnBack } from '../lib/transitions';

const RAIZ_TETO = 4;
const RESULTADO_TETO_TECLADO = 5;
const RESULTADO_TETO_SEM_TECLADO = 8;

export default function RaizScreen() {
  const router = useRouter();
  const firstScreenReady = useFirstScreenReady();
  const { trackScreen, trackSearch } = useAnalytics();
  const { latitude, longitude } = useLocation({ autoRequest: false });

  // Redirect guard: onboarding owns the mandatory-location step (decisão 9);
  // a device that never completed it has no business seeing Raiz yet. Read
  // fresh on every focus, not just mount, so finishing onboarding and coming
  // back doesn't show a stale "still onboarding" read.
  const [checkedOnboarding, setCheckedOnboarding] = useState(false);
  // The tracked_items read waits for the onboarding sync (a no-op once it has
  // succeeded) so a first opening doesn't flash "dia zero" before the items
  // land; `refreshKey` re-reads on every focus (e.g. after removing in Ajustes).
  const [syncSettled, setSyncSettled] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);
  // Items still pending locally: an empty read is then not "no items", so the
  // body stays blank instead of stating dia zero.
  const [syncFailed, setSyncFailed] = useState(false);

  const runSync = useCallback(async (isCancelled: () => boolean) => {
    const outcome = await syncWithin(supabaseSyncDeps, wait.offline);
    if (isCancelled()) return;
    setSyncFailed(outcome === 'failed');
    setSyncSettled(true);
    setRefreshKey((k) => k + 1);
  }, []);

  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      isOnboardingDone().then(async (done) => {
        if (cancelled) return;
        if (!done) {
          router.replace('/onboarding');
          return;
        }
        setCheckedOnboarding(true);
        await runSync(() => cancelled);
      });
      return () => {
        cancelled = true;
      };
    }, [router, runSync]),
  );

  // "Tentar de novo" on the empty-Raiz failure states: redo the sync AND the read.
  const retryRaiz = useCallback(() => {
    runSync(() => false);
  }, [runSync]);

  useEffect(() => {
    if (checkedOnboarding) trackScreen('raiz');
  }, [checkedOnboarding, trackScreen]);

  // Tap on a price push opens that item's Resposta — only after the guard
  // above has resolved, so a cold start from a tap never skips onboarding.
  useNotificationTap(checkedOnboarding);

  const [query, setQuery] = useState('');
  const [keyboardVisible, setKeyboardVisible] = useState(false);
  const resultadoActive = query.trim().length >= 2;

  const {
    rows: trackedRows,
    isLoading: trackedLoading,
    hasError: trackedError,
    localNames,
  } = useTrackedSummary(latitude, longitude, syncSettled, refreshKey);
  const bodyState = raizBodyState({ rowCount: trackedRows.length, isLoading: trackedLoading, syncFailed, readFailed: trackedError });
  const raizLoad = useLoadPhase(bodyState === 'loading');
  const freshCount = useMarketFreshness();

  const { results, isSearching, error: searchError, retry: retrySearch } = useSearch({
    query,
    userLat: latitude,
    userLng: longitude,
  });
  const searchLoad = useLoadPhase(isSearching, wait.staleRowsInSearch);
  // 0–300 ms of a search change nothing (prancha 5e). Before the first answer
  // of this search session that means Raiz stays as it was; once Resultado has
  // shown something, Resultado keeps it (old rows, or a blank body).
  const searchWaiting = isSearching && searchLoad.phase === 'waiting';
  const [resultadoShown, setResultadoShown] = useState(false);
  const showResultado = resultadoActive && (resultadoShown || !searchWaiting);
  if (showResultado !== resultadoShown) setResultadoShown(showResultado);

  useEffect(() => {
    if (!resultadoActive || isSearching || searchError) return;
    trackSearch(
      query.trim(),
      results.length,
      results.map((r) => r.winnerStoreId).filter((id): id is string => !!id),
    );
    // Only re-fire when the result set itself changes, not on every
    // keystroke re-render — trackSearch/query/resultadoActive are stable
    // per search, results is the actual completion signal.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [results]);

  const cap = keyboardVisible ? RESULTADO_TETO_TECLADO : RESULTADO_TETO_SEM_TECLADO;
  const [expanded, setExpanded] = useState(false);
  const { linkLeaving, revealFrom, reveal } = useReveal(() => setExpanded(true));
  const visibleResults = expanded ? results : results.slice(0, cap);
  const hasMore = !expanded && results.length > cap;

  const titlePhrase = useMemo(() => computeTitlePhrase(trackedRows), [trackedRows]);

  // Android voltar com Resultado aberto limpa a busca (6g); sem Resultado o
  // evento segue e o segundo voltar sai do app. Só enquanto a Raiz está em foco:
  // com a Resposta por cima, o voltar é dela.
  useFocusEffect(
    useCallback(() => {
      const sub = BackHandler.addEventListener('hardwareBackPress', () => {
        if (!shouldClearSearchOnBack(resultadoActive)) return false;
        setQuery('');
        return true;
      });
      return () => sub.remove();
    }, [resultadoActive]),
  );
  const swap = resultadoSwap(isSearching);

  if (!checkedOnboarding) return null;

  return (
    // O splash sai quando a Raiz desenha (4c); no primeiro uso quem o tira é o Onboarding.
    <SafeAreaView style={styles.screen} onLayout={firstScreenReady}>
      <Header router={router} />
      {/* O topo (marca, busca, Escanear) é fixo; só a área de baixo troca (6g). */}
      <SearchHeader
        query={query}
        onChangeText={setQuery}
        onFocus={() => setKeyboardVisible(true)}
        onBlur={() => setKeyboardVisible(false)}
        onScan={() => router.push('/scan')}
      />
      {/* A área de baixo encolhe com o teclado (7f); a lista rola dentro dela. O
          recuo é paddingBottom, que o Yoga não desconta de filhos absolutos
          (top/bottom 0 vão até a borda): as SwapLayer ficam numa View no fluxo,
          que encolhe, e preenchem essa View. */}
      <KeyboardAvoidingArea style={styles.content}>
        <View style={styles.content}>
          <SwapLayer visible={!showResultado} enter="fade" exit={swap.raizExit}>
            <RaizBody
              trackedRows={trackedRows}
              bodyState={bodyState}
              phase={raizLoad.phase}
              fadeIn={raizLoad.fadeIn}
              localNames={localNames}
              onRetry={() => {
                raizLoad.restart();
                retryRaiz();
              }}
              onScanPress={() => router.push('/scan')}
              titlePhrase={titlePhrase}
              freshCount={freshCount}
              onProductPress={(id, name) => router.push({ pathname: '/product/[id]', params: { id, name } })}
              // "ver todos" para itens acompanhados: no dedicated all-items
              // screen exists — Ajustes (7a) lists the same tracked_items with
              // its own teto+"ver todos".
              onVerTodos={() => router.push('/settings')}
            />
          </SwapLayer>
          <SwapLayer visible={showResultado} enter={swap.resultadoEnter} enterDelay exit="fade">
            <ResultadoBody
              query={query}
              results={visibleResults}
              totalCount={results.length}
              isSearching={isSearching}
              phase={searchLoad.phase}
              fadeIn={searchLoad.fadeIn}
              hasMore={hasMore}
              onVerMais={() => reveal(visibleResults.length)}
              linkLeaving={linkLeaving}
              revealFrom={revealFrom}
              onProductPress={(id, name) => router.push({ pathname: '/product/[id]', params: { id, name } })}
              onBuscarSoPrimeira={() => setQuery(query.trim().split(/\s+/)[0] ?? '')}
              onScan={() => router.push('/scan')}
              onOffline={!!searchError || searchLoad.phase === 'offline'}
              onRetry={() => {
                searchLoad.restart();
                retrySearch();
              }}
            />
          </SwapLayer>
        </View>
      </KeyboardAvoidingArea>
    </SafeAreaView>
  );
}

function Header({ router }: { router: ReturnType<typeof useRouter> }) {
  return (
    <View style={styles.header}>
      <Text style={styles.wordmark}>poup</Text>
      <Pressable
        accessibilityLabel="Ajustes"
        accessibilityRole="button"
        onPress={() => router.push('/settings')}
        style={styles.settingsTarget}
      >
        <Settings size={22} color={colors.secondary} strokeWidth={2} />
      </Pressable>
    </View>
  );
}

function SearchHeader({
  query,
  onChangeText,
  onFocus,
  onBlur,
  onScan,
}: {
  query: string;
  onChangeText: (t: string) => void;
  onFocus: () => void;
  onBlur: () => void;
  onScan: () => void;
}) {
  return (
    <View style={styles.searchRow}>
      <View style={styles.searchFieldFlex}>
        <SearchField ref={searchFieldRef} value={query} onChangeText={onChangeText} onFocus={onFocus} onBlur={onBlur} />
      </View>
      <PressableFeedback feedback="button" style={styles.scanButton} onPress={onScan} accessibilityRole="button">
        <ScanLine size={20} color="#fff" strokeWidth={2.2} />
        <Text style={styles.scanLabel}>Escanear</Text>
      </PressableFeedback>
    </View>
  );
}

function RaizBody({
  trackedRows,
  bodyState,
  phase,
  fadeIn,
  localNames,
  onRetry,
  onScanPress,
  titlePhrase,
  freshCount,
  onProductPress,
  onVerTodos,
}: {
  trackedRows: ReturnType<typeof useTrackedSummary>['rows'];
  bodyState: RaizBodyState;
  phase: LoadPhase;
  fadeIn: boolean;
  localNames: string[];
  onRetry: () => void;
  onScanPress: () => void;
  titlePhrase: TitlePhrase | null;
  freshCount: number | null;
  onProductPress: (id: string, name: string) => void;
  onVerTodos: () => void;
}) {
  // Failure states with no rows: never "dia zero" / "nenhum item" — the empty
  // list is our gap (sync pending or read failed), not the user having no items.
  // 8 s with no answer is the same "Sem conexão" as a sync that timed out.
  if (bodyState === 'sync-pending' || (bodyState === 'loading' && phase === 'offline')) {
    return (
      <StateBody
        headline="Sem conexão"
        support="Seus itens aparecem aqui assim que a rede voltar."
        onRetry={onRetry}
        linkLabel="Ajustes de rede do aparelho"
        onLink={() => Linking.openSettings()}
      />
    );
  }
  if (bodyState === 'read-failed') {
    return (
      <StateBody
        headline="Não deu para carregar seus itens"
        support="Tente de novo em instantes."
        onRetry={onRetry}
        linkLabel="Escanear o código"
        onLink={onScanPress}
      />
    );
  }
  // Dia zero: no tracked items at all — a fact, not an empty list (nada de
  // convite, nada de bloco). Distinct from "still resolving prices"
  // ('loading'), which never flashes dia zero first: nothing for 300 ms, then
  // the skeleton.
  if (trackedRows.length === 0) {
    if (bodyState === 'loading') {
      return phase === 'skeleton' ? <RaizSkeleton names={localNames} onVerTodos={onVerTodos} /> : <View style={styles.body} />;
    }
    return (
      <FadeInContent animate={fadeIn} style={styles.body}>
        <Text style={typography.phrase}>Preços de hoje nos {MATAO_CHAIN_COUNT} mercados de Matão</Text>
        <Text style={styles.diaZeroSub}>atualizados todo dia · {MATAO_CHAIN_LABELS.join(', ')}</Text>
      </FadeInContent>
    );
  }

  const visible = trackedRows.slice(0, RAIZ_TETO);
  const hasMore = trackedRows.length > RAIZ_TETO;

  return (
    <FadeInContent animate={fadeIn} style={styles.content}>
      <ScrollView style={styles.body} contentContainerStyle={styles.bodyContent} keyboardShouldPersistTaps="handled">
        <View style={styles.titleBlock}>
          {titlePhrase ? (
            <Text style={typography.phrase}>
              Hoje o <Text style={styles.titleWinner}>{titlePhrase.winner}</Text> tem o menor preço em{' '}
              {titlePhrase.count} dos seus {titlePhrase.total} itens
            </Text>
          ) : (
            <Text style={typography.phrase}>Preços de hoje dos seus itens</Text>
          )}
          <Text style={styles.provenance}>
            preços de hoje{freshCount != null ? ` · ${freshCount} de ${MATAO_CHAIN_COUNT} mercados` : ''}
          </Text>
        </View>

        <View style={styles.listBlock}>
          <View style={styles.listHeader}>
            <Text style={styles.blockLabel}>SEUS ITENS</Text>
            <Text style={styles.blockLabelRight}>menor preço de hoje</Text>
          </View>
          {visible.map((row) => (
            <ListRow
              key={row.key}
              title={row.size ? `${row.name} · ${row.size}` : row.name}
              subtitle={row.hasPriceToday ? `menor no ${row.winnerStoreName}` : 'sem preço hoje'}
              value={row.priceLabel}
              muted={!row.hasPriceToday}
              // A generic item whose category search hasn't resolved a
              // product yet has nowhere to navigate to — not tappable rather
              // than pushing a broken route.
              chevron={!!row.productId}
              chevronColor={colors.brand}
              onPress={row.productId ? () => onProductPress(row.productId!, row.size ? `${row.name} · ${row.size}` : row.name) : undefined}
            />
          ))}
          {hasMore && <TextLink label={`ver todos os ${trackedRows.length}`} onPress={onVerTodos} />}
        </View>
      </ScrollView>
    </FadeInContent>
  );
}

// Raiz loading (prancha 5a): the item names live on the device and show at
// once; only the phrase, provenance, "menor no X" and price become bars. No
// names known yet → only the phrase bars, never rows that assert items.
function RaizSkeleton({ names, onVerTodos }: { names: string[]; onVerTodos: () => void }) {
  return (
    <View style={[styles.body, styles.bodyContent]}>
      <View style={styles.skeletonPhrase}>
        <SkeletonBar width="92%" height={18} />
        <SkeletonBar width="64%" height={18} />
        <View style={styles.skeletonPhraseGap} />
        <SkeletonBar width="52%" height={10} />
      </View>
      {names.length > 0 ? (
        <View style={styles.listBlock}>
          <View style={styles.listHeader}>
            <Text style={styles.blockLabel}>SEUS ITENS</Text>
            <Text style={styles.blockLabelRight}>menor preço de hoje</Text>
          </View>
          {names.slice(0, RAIZ_TETO).map((name, i) => (
            <SkeletonRow key={i} title={name} />
          ))}
          {names.length > RAIZ_TETO && <TextLink label={`ver todos os ${names.length}`} onPress={onVerTodos} />}
        </View>
      ) : null}
    </View>
  );
}

// Shared layout of the "sem lista" failure states: gray headline + support, one
// button, one text exit (mobile/CLAUDE.md "duas saídas").
function StateBody({
  headline,
  support,
  onRetry,
  linkLabel,
  onLink,
}: {
  headline: string;
  support: string;
  onRetry: () => void;
  linkLabel: string;
  onLink: () => void;
}) {
  return (
    <View style={styles.body}>
      <Text style={styles.stateHeadline}>{headline}</Text>
      <Text style={styles.stateSupport}>{support}</Text>
      <View style={styles.stateActions}>
        <FilledButton label="Tentar de novo ›" onPress={onRetry} />
        <TextLink label={linkLabel} onPress={onLink} />
      </View>
    </View>
  );
}

function ResultadoBody({
  query,
  results,
  totalCount,
  isSearching,
  phase,
  fadeIn,
  hasMore,
  onVerMais,
  linkLeaving,
  revealFrom,
  onProductPress,
  onBuscarSoPrimeira,
  onScan,
  onOffline,
  onRetry,
}: {
  query: string;
  results: ReturnType<typeof useSearch>['results'];
  totalCount: number;
  isSearching: boolean;
  phase: LoadPhase;
  fadeIn: boolean;
  hasMore: boolean;
  onVerMais: () => void;
  linkLeaving: boolean;
  revealFrom: number | null;
  onProductPress: (id: string, name: string) => void;
  onBuscarSoPrimeira: () => void;
  onScan: () => void;
  onOffline: boolean;
  onRetry: () => void;
}) {
  if (onOffline) {
    return (
      <StateBody
        headline="Sem conexão"
        support="Não deu para buscar os preços de hoje. Verifique a rede e tente de novo."
        onRetry={onRetry}
        linkLabel="Ajustes de rede do aparelho"
        onLink={() => Linking.openSettings()}
      />
    );
  }

  // 4d: from 300 ms (wait.staleRowsInSearch) the skeleton replaces whatever
  // the previous text left, old rows included. Before that, nothing changes.
  if (isSearching && phase === 'skeleton') {
    return (
      <View style={[styles.body, styles.bodyContent]}>
        <SkeletonRows thumbnail />
      </View>
    );
  }
  if (isSearching && results.length === 0) return <View style={styles.body} />;

  if (!isSearching && results.length === 0) {
    const firstWord = query.trim().split(/\s+/)[0] ?? query.trim();
    return (
      <View style={styles.body}>
        <Text style={styles.stateHeadline}>Nenhum produto com &quot;{query.trim()}&quot;</Text>
        <Text style={styles.stateSupport}>nos {MATAO_CHAIN_COUNT} mercados de Matão hoje</Text>
        <View style={styles.stateActions}>
          <FilledButton label={`Buscar só "${firstWord}" ›`} onPress={onBuscarSoPrimeira} />
          <TextLink label="Escanear o código" onPress={onScan} />
        </View>
      </View>
    );
  }

  return (
    <FadeInContent animate={fadeIn} style={styles.content}>
      <ScrollView
        style={styles.body}
        contentContainerStyle={styles.bodyContent}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode={keyboardDismissMode(Platform.OS)}
      >
        <View style={styles.listHeader}>
          <Text style={styles.blockLabel}>{totalCount} PRODUTOS</Text>
          <Text style={styles.blockLabelRight}>menor preço de hoje</Text>
        </View>
        <View style={styles.listBlock}>
          {/* 7e: the old rows keep their keys and never remount, so they don't
              move and the scroll doesn't jump; only rows past `revealFrom`
              appear, all together. */}
          {results.map((r, i) => (
            <Animated.View key={r.productId} entering={revealFrom !== null && i >= revealFrom ? appear : undefined}>
              <ListRow
                title={r.name}
                subtitle={r.hasPriceToday ? (r.singleStore ? `só no ${r.winnerStoreName}` : `menor no ${r.winnerStoreName}`) : 'sem preço hoje'}
                imageUrl={r.imageUrl}
                value={r.hasPriceToday && r.price != null ? formatBRL(r.price) : '—'}
                muted={!r.hasPriceToday}
                chevron
                chevronColor={colors.brand}
                onPress={() => onProductPress(r.productId, r.name)}
              />
            </Animated.View>
          ))}
          {hasMore && (
            // Fades out (150 ms) only when tapped; a new search swaps it in a hard cut (6g).
            <Animated.View exiting={linkLeaving ? vanish : undefined}>
              <TextLink label={`ver mais ${totalCount - results.length}`} onPress={onVerMais} />
            </Animated.View>
          )}
        </View>
      </ScrollView>
    </FadeInContent>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    height: targets.touch,
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.sm,
  },
  wordmark: {
    ...typography.wordmark,
    color: colors.brandInk,
  },
  settingsTarget: {
    width: targets.touch,
    height: targets.touch,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: -spacing.md,
  },
  searchRow: {
    flexDirection: 'row',
    gap: spacing.sm + 2,
    paddingHorizontal: spacing.xl,
    paddingBottom: spacing.lg,
  },
  searchFieldFlex: {
    flex: 1,
    minWidth: 0,
  },
  scanButton: {
    height: targets.button,
    backgroundColor: colors.brandInk,
    borderRadius: radii.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.lg + 2,
  },
  scanLabel: {
    fontFamily: fontFamily.bold,
    fontSize: 16,
    color: '#fff',
  },
  body: {
    flex: 1,
    paddingHorizontal: spacing.xl,
  },
  content: {
    flex: 1,
  },
  skeletonPhrase: {
    gap: 10,
  },
  // The artifact's 2 px spacer: provenance sits a little further from the phrase.
  skeletonPhraseGap: {
    height: 2,
  },
  bodyContent: {
    paddingBottom: spacing.xl,
    gap: spacing.xl - 2,
  },
  diaZeroSub: {
    ...typography.support,
    color: colors.secondary,
    marginTop: spacing.sm,
  },
  titleBlock: {
    gap: spacing.sm - 2,
  },
  titleWinner: {
    fontFamily: fontFamily.extrabold,
  },
  provenance: {
    ...typography.provenance,
    color: colors.secondary,
  },
  listBlock: {
    gap: spacing.sm,
  },
  listHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    paddingHorizontal: 2,
  },
  blockLabel: {
    ...typography.label,
    color: colors.secondary,
  },
  blockLabelRight: {
    ...typography.support,
    color: colors.secondary,
  },
  stateHeadline: {
    fontFamily: fontFamily.bold,
    fontSize: 22,
    lineHeight: 26,
    letterSpacing: -0.22,
    // Estado sem lista é ausência (cinza), não fato dado (tinta).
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
