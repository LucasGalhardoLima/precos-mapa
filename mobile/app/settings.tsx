import { useCallback, useEffect, useRef, useState, type ComponentProps } from 'react';
import { View, Text, ScrollView, Switch, Linking, StyleSheet, AccessibilityInfo, Platform } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter, useFocusEffect } from 'expo-router';
import { ChevronRight } from 'lucide-react-native';
import Animated, { ReduceMotion, runOnJS, useAnimatedStyle, useSharedValue, withTiming, type EntryExitAnimationFunction } from 'react-native-reanimated';
import { colors, fontFamily, typography, spacing, radii, targets, borderWidth } from '../constants/tokens';
import { ease, motion } from '../constants/motion';
import { BackLink } from '../components/back-link';
import { BlockLabel } from '../components/block-label';
import { ListRow } from '../components/list-row';
import { EmptyCard } from '../components/empty-card';
import { TextLink } from '../components/text-link';
import { StorePickerSheet } from '../components/store-picker-sheet';
import { PressableFeedback } from '../components/pressable-feedback';
import { FadeInContent } from '../components/fade-in-content';
import { appear, layoutSpring, vanish } from '../components/motion-presets';
import { useReduceMotion } from '../hooks/use-reduce-motion';
import { useReveal } from '../hooks/use-reveal';
import { useUndoSlot } from '../hooks/use-undo-slot';
import { useAnalytics } from '../hooks/use-analytics';
import { useLocation } from '../hooks/use-location';
import { useStores } from '../hooks/use-stores';
import { useTrackedList, type TrackedListItem } from '../hooks/use-tracked-list';
import { useNotificationSetting } from '../hooks/use-notification-setting';
import { getPreferredChain, setPreferredChain } from '../lib/preferred-store';
import {
  trackedHeader,
  verTodosLabel,
  visibleItems,
  hasMoreItems,
  undoText,
  undoAnnouncement,
  BLOCKED_SWITCH_VALUE,
  resolveHereStore,
  hereSubtitle,
  cityLabel,
} from '../lib/ajustes';
import { PRIVACY_URL, policyLinkUrl, type PolicyLink } from '../lib/privacy-url';

const FOOTER_LINKS: readonly PolicyLink[] = ['sobre', 'termos', 'privacidade'];

export default function SettingsScreen() {
  const router = useRouter();
  const { track, trackScreen } = useAnalytics();
  const { latitude, longitude, city, hasResolvedLocation } = useLocation({ autoRequest: false });
  const { stores, isLoading: storesLoading } = useStores(latitude, longitude);
  const { items, status, remove, restore, retry } = useTrackedList();
  const { ui: notificationUi, toggle: toggleNotification } = useNotificationSetting();

  const reduce = useReduceMotion();
  const [expanded, setExpanded] = useState(false);
  const { linkLeaving, revealFrom, reveal } = useReveal(() => setExpanded(true));
  const [pickerVisible, setPickerVisible] = useState(false);
  const [preferredChain, setPreferredChainState] = useState<string | null>(null);
  // 7d: one slot, not a stack — a second removal names the last one and the
  // previous stays removed for good. Leaving the screen with the bar open
  // keeps the removal (it is already written).
  const { pending: undo, offer, take, drop } = useUndoSlot<{ item: TrackedListItem; index: number }>();
  // The spring that closes/reopens the gap is registered from the first ✕ on:
  // Reanimated applies a `layout` only to changes committed after it is set,
  // and the initial load must not spring the blocks below into place.
  const [layoutLive, setLayoutLive] = useState(false);
  const [restoredId, setRestoredId] = useState<string | null>(null);
  // The empty state fades in only when the last item was removed here, not on load.
  const [emptiedHere, setEmptiedHere] = useState(false);
  const layout = layoutLive && !reduce ? layoutSpring : undefined;

  useEffect(() => {
    trackScreen('ajustes');
  }, [trackScreen]);

  const undoId = undo?.item.id ?? null;
  const undoName = undo?.item.name ?? null;
  useEffect(() => {
    if (undoName && Platform.OS === 'ios') AccessibilityInfo.announceForAccessibility(undoAnnouncement(undoName));
    // Keyed on the item, so a second removal re-announces but a re-render doesn't.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [undoId]);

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

  // Runs once the row has faded out (TrackedRow): the gap closes and the bar
  // enters together (7d). The bar is offered before the write so it arrives with
  // the gap, and withdrawn if the write fails (the row comes back).
  const handleRemove = useCallback(
    async (item: TrackedListItem) => {
      const index = items.findIndex((i) => i.id === item.id);
      if (index < 0) return;
      if (items.length === 1) setEmptiedHere(true);
      const entry = { item, index };
      offer(entry);
      const removed = await remove(item.id);
      if (!removed) {
        drop(entry);
        return;
      }
      track('settings_item_removed', { productId: item.productId ?? undefined });
    },
    [items, offer, drop, remove, track],
  );

  const handleUndo = useCallback(async () => {
    const entry = take();
    if (!entry) return;
    setRestoredId(entry.item.id);
    const ok = await restore(entry.item, entry.index);
    if (ok) track('settings_item_restored', { productId: entry.item.productId ?? undefined });
  }, [take, restore, track]);

  const handlePick = useCallback(
    async (chainLabel: string) => {
      await setPreferredChain(chainLabel);
      setPreferredChainState(chainLabel);
      setPickerVisible(false);
      track('settings_location_changed', { metadata: { chain: chainLabel } });
    },
    [track],
  );

  const handleToggle = useCallback(async () => {
    const result = await toggleNotification();
    if (result === 'on') track('settings_notifications_on');
    else if (result === 'off') track('settings_notifications_off');
  }, [toggleNotification, track]);

  const openDeviceSettings = useCallback(() => {
    track('settings_notifications_blocked_link');
    Linking.openSettings();
  }, [track]);

  const openPolicyLink = useCallback(
    (link: PolicyLink) => {
      if (!PRIVACY_URL) return;
      track('settings_link_opened', { metadata: { link } });
      Linking.openURL(policyLinkUrl(PRIVACY_URL, link)).catch(() => {});
    },
    [track],
  );

  const here = resolveHereStore(stores, preferredChain);
  const subtitle = hereSubtitle(here);
  const blocked = notificationUi?.kind === 'blocked';
  const shown = visibleItems(items, expanded);

  return (
    <SafeAreaView style={styles.screen}>
      <View style={styles.backRow}>
        <BackLink onPress={() => router.back()} />
      </View>
      <ScrollView style={styles.body} contentContainerStyle={styles.bodyContent}>
        <Text style={styles.title}>Ajustes</Text>

        <View style={styles.block}>
          {status === 'items' ? <BlockLabel>{trackedHeader(items.length)}</BlockLabel> : <BlockLabel>ITENS ACOMPANHADOS</BlockLabel>}
          {status === 'items' &&
            shown.map((item, i) => (
              <TrackedRow
                key={item.id}
                // A restored row reappears in its slot (200 ms); rows revealed by
                // "ver todos" appear together, no cascade (7e).
                entering={item.id === restoredId || (revealFrom !== null && i >= revealFrom) ? appear : undefined}
                layout={layout}
                onLeaveStart={() => setLayoutLive(true)}
                onLeft={() => handleRemove(item)}
                title={item.name}
                chevron={!!item.productId}
                chevronColor={colors.brand}
                compact // no subtitle here → 56 tall on the artifact (7a)
                // A generic item with no product pinned has no Resposta to open.
                onPress={
                  item.productId
                    ? () => {
                        track('settings_item_opened', { productId: item.productId! });
                        router.push({ pathname: '/product/[id]', params: { id: item.productId!, name: item.name } });
                      }
                    : undefined
                }
              />
            ))}
          {status === 'items' && hasMoreItems(items.length, expanded) && (
            <Animated.View exiting={linkLeaving ? vanish : undefined} layout={layout}>
              <TextLink
                label={verTodosLabel(items.length)}
                onPress={() => {
                  track('settings_see_all_items');
                  reveal(shown.length);
                }}
              />
            </Animated.View>
          )}
          {status === 'empty' && (
            <FadeInContent animate={emptiedHere}>
              <EmptyCard>{'Nenhum ainda. Ao ver o preço de um produto, toque em "acompanhar este item".'}</EmptyCard>
            </FadeInContent>
          )}
          {/* A failed read is not an empty list: never say "Nenhum ainda" for it. */}
          {status === 'error' && (
            <View>
              <Text style={styles.support}>Não deu para carregar seus itens.</Text>
              <TextLink label="Tentar de novo" onPress={retry} />
            </View>
          )}
        </View>

        <Animated.View style={styles.block} layout={layout}>
          <BlockLabel>LOCALIZAÇÃO</BlockLabel>
          <View style={styles.card}>
            <View style={styles.cardText}>
              <Text style={styles.cardTitle}>{cityLabel(hasResolvedLocation, city)}</Text>
              {subtitle ? <Text style={styles.cardSub}>{subtitle}</Text> : null}
            </View>
            <PressableFeedback
              feedback="link"
              style={styles.trocar}
              accessibilityRole="button"
              onPress={() => {
                track('settings_location_swap_opened');
                setPickerVisible(true);
              }}
            >
              <Text style={styles.trocarLabel}>trocar</Text>
              <ChevronRight size={18} color={colors.brand} strokeWidth={2.4} />
            </PressableFeedback>
          </View>
        </Animated.View>

        <Animated.View style={styles.block} layout={layout}>
          <BlockLabel>NOTIFICAÇÕES</BlockLabel>
          <View style={styles.card}>
            <View style={styles.cardText}>
              <Text style={[styles.cardTitle, blocked && { color: colors.secondary }]}>Avisar quando um item baixar</Text>
              {blocked ? (
                <View style={styles.blockedRow}>
                  <Text style={styles.cardSub}>bloqueado no aparelho · </Text>
                  <PressableFeedback feedback="link" onPress={openDeviceSettings} accessibilityRole="button" style={styles.deviceLink}>
                    <Text style={styles.deviceLinkLabel}>Ajustes do aparelho</Text>
                    <ChevronRight size={14} color={colors.brand} strokeWidth={2.6} />
                  </PressableFeedback>
                </View>
              ) : (
                <Text style={styles.cardSub}>no máximo 1 por dia</Text>
              )}
            </View>
            <Switch
              accessibilityLabel="Avisar quando um item baixar"
              // Locked is announced as a value, not just a dimmed control.
              accessibilityValue={blocked ? { text: BLOCKED_SWITCH_VALUE } : undefined}
              value={notificationUi?.kind === 'on'}
              disabled={blocked || notificationUi === null}
              onValueChange={handleToggle}
              trackColor={{ false: colors.absence, true: colors.brandInk }}
              ios_backgroundColor={colors.absence}
              thumbColor="#fff"
              style={blocked ? styles.switchLocked : undefined}
            />
          </View>
        </Animated.View>

        <View style={styles.spacer} />
        {/* Hidden, not dead, while the build has no real policy URL: a link
            that opens a placeholder would be a broken promise. */}
        {PRIVACY_URL ? (
          <View style={styles.footer}>
            {FOOTER_LINKS.map((link, i) => (
              <View key={link} style={styles.footerItem}>
                {i > 0 ? <Text style={styles.footerDot}>·</Text> : null}
                <TextLink label={link} onPress={() => openPolicyLink(link)} />
              </View>
            ))}
          </View>
        ) : null}
      </ScrollView>

      {/* Android announces content that changes inside a live region that already
          exists (a region mounted already filled is often silent), so the wrapper
          stays mounted and only the bar comes and goes. iOS ignores the region and
          gets the announceForAccessibility effect above instead. */}
      <View style={styles.undoSlot} accessibilityLiveRegion="polite" pointerEvents="box-none">
        {undo && (
          <Animated.View style={styles.undoBar} entering={reduce ? appear : barEnter} exiting={reduce ? vanish : barExit}>
            <Text style={styles.undoText}>{undoText(undo.item.name)}</Text>
            <PressableFeedback feedback="link" onPress={handleUndo} accessibilityRole="button" style={styles.undoAction}>
              <Text style={styles.undoActionLabel}>desfazer</Text>
            </PressableFeedback>
          </Animated.View>
        )}
      </View>

      <StorePickerSheet visible={pickerVisible} stores={stores} isLoading={storesLoading} onClose={() => setPickerVisible(false)} onPick={handlePick} />
    </SafeAreaView>
  );
}

// Faixa "desfazer" (7d): entra subindo 16 px e aparecendo, 200 ms ease.entrada;
// sai descendo 16 px e sumindo, 150 ms ease.saida. Com "Reduzir movimento",
// sem deslocamento (appear/vanish).
const BAR_SHIFT = 16;

const barEnter: EntryExitAnimationFunction = () => {
  'worklet';
  const cfg = { ...motion.suave, reduceMotion: ReduceMotion.Never };
  return {
    initialValues: { opacity: 0, transform: [{ translateY: BAR_SHIFT }] },
    animations: { opacity: withTiming(1, cfg), transform: [{ translateY: withTiming(0, cfg) }] },
  };
};

const barExit: EntryExitAnimationFunction = () => {
  'worklet';
  const cfg = { duration: motion.saida.duration, easing: ease.saida, reduceMotion: ReduceMotion.Never };
  return {
    initialValues: { opacity: 1, transform: [{ translateY: 0 }] },
    animations: { opacity: withTiming(0, cfg), transform: [{ translateY: withTiming(BAR_SHIFT, cfg) }] },
  };
};

type TrackedRowProps = Omit<ComponentProps<typeof ListRow>, 'onRemove'> & {
  entering?: ComponentProps<typeof Animated.View>['entering'];
  layout?: ComponentProps<typeof Animated.View>['layout'];
  onLeaveStart: () => void;
  onLeft: () => void;
};

// Linha de Ajustes com ✕ (7d): sai em opacidade 1 → 0, 150 ms ease.saida, e só
// então a tela a remove e o espaço fecha. Opacidade continua sob "Reduzir
// movimento"; ali o espaço fecha em corte seco (sem `layout`).
function TrackedRow({ entering, layout, onLeaveStart, onLeft, ...row }: TrackedRowProps) {
  const opacity = useSharedValue(1);
  const [leaving, setLeaving] = useState(false);
  const fade = useAnimatedStyle(() => ({ opacity: opacity.value }));
  // Called 150 ms after the tap: it must see the list as it is then (another
  // row may have left meanwhile), not as it was at the tap.
  const onLeftRef = useRef(onLeft);
  onLeftRef.current = onLeft;
  const left = () => onLeftRef.current();

  const leave = () => {
    if (leaving) return;
    setLeaving(true);
    onLeaveStart();
    opacity.value = withTiming(0, { duration: motion.saida.duration, easing: ease.saida, reduceMotion: ReduceMotion.Never }, (done) => {
      if (done) runOnJS(left)();
    });
  };

  // `entering`/`layout` on the outer view, the fade on the inner one: two
  // opacity drivers on the same view would fight.
  return (
    <Animated.View entering={entering} layout={layout}>
      <Animated.View style={fade} pointerEvents={leaving ? 'none' : 'auto'}>
        <ListRow {...row} onRemove={leave} />
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  backRow: { paddingHorizontal: spacing.md, paddingTop: spacing.xs },
  body: { flex: 1 },
  bodyContent: { flexGrow: 1, paddingHorizontal: spacing.xl, paddingTop: spacing.sm, paddingBottom: spacing.xl, gap: spacing.xl - 2 },
  title: { ...typography.headlineSm, color: colors.ink },
  block: { gap: spacing.sm },
  support: { ...typography.support, color: colors.secondary },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: 64,
    backgroundColor: '#fff',
    borderWidth,
    borderColor: colors.border,
    borderRadius: radii.md,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.lg,
  },
  cardText: { flex: 1, minWidth: 0 },
  cardTitle: { fontFamily: fontFamily.semibold, fontSize: 16, color: colors.ink },
  cardSub: { fontFamily: fontFamily.medium, fontSize: 13, color: colors.secondary, marginTop: 2 },
  trocar: { minHeight: targets.touch, flexDirection: 'row', alignItems: 'center', gap: 2 },
  trocarLabel: { fontFamily: fontFamily.semibold, fontSize: 15, color: colors.brandInk },
  blockedRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', marginTop: 2 },
  deviceLink: { flexDirection: 'row', alignItems: 'center', minHeight: targets.touch, marginVertical: -spacing.sm },
  deviceLinkLabel: { fontFamily: fontFamily.semibold, fontSize: 13, color: colors.brandInk },
  switchLocked: { opacity: 0.55 },
  spacer: { flex: 1 },
  footer: { flexDirection: 'row', justifyContent: 'center', flexWrap: 'wrap' },
  footerItem: { flexDirection: 'row', alignItems: 'center' },
  footerDot: { fontFamily: fontFamily.semibold, fontSize: 14, color: colors.absence, paddingHorizontal: spacing.xs },
  undoSlot: {
    position: 'absolute',
    left: spacing.xl,
    right: spacing.xl,
    bottom: spacing.xl,
  },
  undoBar: {
    minHeight: targets.button,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md - 2,
    backgroundColor: colors.ink,
    borderRadius: radii.md,
    paddingLeft: spacing.lg,
    paddingRight: spacing.xs + 2,
  },
  undoText: { flex: 1, fontFamily: fontFamily.medium, fontSize: 15, color: '#fff' },
  undoAction: { height: targets.touch, paddingHorizontal: spacing.md, justifyContent: 'center' },
  undoActionLabel: { fontFamily: fontFamily.bold, fontSize: 15, color: colors.laser },
});
