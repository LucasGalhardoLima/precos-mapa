import { View, Text, StyleSheet, type GestureResponderEvent } from 'react-native';
import Animated from 'react-native-reanimated';
import { colors, fontFamily, radii, borderWidth, spacing, tabularNums } from '../constants/tokens';
import { formatBRL } from '../hooks/use-search';
import { ChainLogo } from './chain-logo';
import { PressableFeedback } from './pressable-feedback';
import { appear } from './motion-presets';

interface StoreRowProps {
  storeName: string;
  distanceKm: number | null;
  price: number | null; // null = o mercado de "aqui" sem preço deste produto (absent)
  isWinner: boolean;
  isHere: boolean;
  freshnessLabel: string | null; // "há N dias" or null (last round)
  onSwap?: (e: GestureResponderEvent) => void; // "trocar ›" — only meaningful when isHere
  // 3d ("sem preço hoje"): "tudo em cinza: título, linhas com 'há N dias',
  // nenhum vencedor, nenhum selo" — no badges even if isWinner/isHere are
  // true, name/price drop to secondary gray, border never colors.
  muted?: boolean;
  // Troca de mercado (7g): o "você está aqui" que chega aparece suave em vez
  // de em corte seco. Preço e ordem nunca animam.
  animateHere?: boolean;
  // "aqui" é o local, não o produto: sem preço hoje a linha segue existindo,
  // toda em cinza, com "você está aqui · trocar ›" e "sem preço hoje" no lugar do preço.
  absent?: boolean;
}

// One line of the ONDE block (Resposta, artifact 3a–3d). Distinct from
// ListRow: this needs a per-row border color (winner=brand, here=ink,
// default=border) and two different badge shapes — a standalone pill
// ("menor preço") vs. a combined here+winner pill ("◉ você está aqui ·
// menor preço") — which ListRow's single fixed-style subtitle can't express.
export function StoreRow({ storeName, distanceKm, price, isWinner, isHere, freshnessLabel, onSwap, muted, animateHere, absent }: StoreRowProps) {
  const borderColor = muted ? colors.border : isWinner ? colors.brand : colors.border;
  // The dark "você está aqui" border is its own layer so it can fade in (7g)
  // while the row itself, and its price, stay put.
  const hereBorder = !muted && !absent && !isWinner && isHere;
  const hereEntering = animateHere ? appear : undefined;

  return (
    <View style={[styles.row, { borderColor }]}>
      {hereBorder && <Animated.View pointerEvents="none" style={styles.hereBorder} entering={hereEntering} />}
      {/* Ink normally; gray once the price is not from the last round ("há N dias") or the row is muted. */}
      <ChainLogo chain={storeName} color={muted || absent || freshnessLabel ? colors.secondary : colors.ink} />
      <View style={styles.textColumn}>
        <Text style={[styles.name, (muted || absent) && styles.mutedText]}>
          {storeName}
          {distanceKm != null ? <Text style={styles.distance}> · {distanceKm.toFixed(1).replace('.', ',')} km</Text> : null}
        </Text>
        {absent ? (
          <View style={styles.hereLine}>
            <Text style={styles.hereText}>você está aqui ·</Text>
            <PressableFeedback feedback="link" onPress={onSwap} hitSlop={8}>
              <Text style={styles.swapLink}>trocar ›</Text>
            </PressableFeedback>
          </View>
        ) : muted ? (
          freshnessLabel ? <Text style={styles.freshness}>{freshnessLabel}</Text> : null
        ) : isHere && isWinner ? (
          <Animated.View style={styles.hereWinnerBadge} entering={hereEntering}>
            <Text style={styles.hereWinnerBadgeText}>◉ você está aqui · menor preço</Text>
          </Animated.View>
        ) : isHere ? (
          // A row of siblings, not a Pressable nested inside the Text: a View
          // inside Text drops the parent's font size and sits off its baseline
          // ("trocar ›" came out bigger and higher than the words before it).
          <Animated.View style={styles.hereLine} entering={hereEntering}>
            <Text style={styles.hereText}>você está aqui ·</Text>
            <PressableFeedback feedback="link" onPress={onSwap} hitSlop={8}>
              <Text style={styles.swapLink}>trocar ›</Text>
            </PressableFeedback>
          </Animated.View>
        ) : isWinner ? (
          <View style={styles.winnerBadge}>
            <Text style={styles.winnerBadgeText}>menor preço</Text>
          </View>
        ) : freshnessLabel ? (
          <Text style={styles.freshness}>{freshnessLabel}</Text>
        ) : null}
      </View>
      <Text style={[styles.price, isWinner && !muted && styles.priceWinner, (muted || absent) && styles.mutedText, absent && styles.absentPrice]}>
        {price == null ? 'sem preço hoje' : formatBRL(price)}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: 64,
    backgroundColor: '#fff',
    borderWidth,
    borderRadius: radii.md,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.lg,
  },
  // Over the row's own 1.5 px border: absolute offsets start inside the border.
  hereBorder: {
    position: 'absolute',
    top: -borderWidth,
    left: -borderWidth,
    right: -borderWidth,
    bottom: -borderWidth,
    borderWidth,
    borderColor: colors.ink,
    borderRadius: radii.md,
  },
  textColumn: {
    flex: 1,
    minWidth: 0,
  },
  name: {
    fontFamily: fontFamily.semibold,
    fontSize: 16,
    color: colors.ink,
  },
  distance: {
    fontFamily: fontFamily.medium,
    color: colors.secondary,
  },
  freshness: {
    fontFamily: fontFamily.medium,
    fontSize: 13,
    color: colors.secondary,
    marginTop: 4,
  },
  hereLine: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'baseline',
    gap: 4,
    marginTop: 4,
  },
  hereText: {
    fontFamily: fontFamily.medium,
    fontSize: 13,
    color: colors.secondary,
  },
  swapLink: {
    fontFamily: fontFamily.semibold,
    fontSize: 13,
    color: colors.brandInk,
  },
  winnerBadge: {
    alignSelf: 'flex-start',
    marginTop: 6,
    backgroundColor: colors.brandTint,
    borderRadius: 999,
    paddingVertical: 3,
    paddingHorizontal: 9,
  },
  winnerBadgeText: {
    fontFamily: fontFamily.bold,
    fontSize: 13,
    color: colors.brandInk,
  },
  hereWinnerBadge: {
    alignSelf: 'flex-start',
    marginTop: 6,
    backgroundColor: colors.brandTint,
    borderRadius: 999,
    paddingVertical: 3,
    paddingHorizontal: 9,
  },
  hereWinnerBadgeText: {
    fontFamily: fontFamily.bold,
    fontSize: 13,
    color: colors.brandInk,
  },
  price: {
    fontFamily: fontFamily.extrabold,
    fontSize: 18,
    color: colors.ink,
    ...tabularNums,
  },
  priceWinner: {
    color: colors.brandInk,
  },
  // "sem preço hoje" é fato cinza, não preço: menor que um valor, para a linha não quebrar.
  absentPrice: {
    fontFamily: fontFamily.medium,
    fontSize: 13,
  },
  mutedText: {
    color: colors.secondary,
  },
});
