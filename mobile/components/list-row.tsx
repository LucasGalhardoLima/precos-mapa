import type { ReactNode } from 'react';
import { View, Text, Image, Pressable, StyleSheet, type GestureResponderEvent } from 'react-native';
import Animated from 'react-native-reanimated';
import { ChevronRight, X } from 'lucide-react-native';
import { usePressFeedback } from '../hooks/use-press-feedback';
import { colors, fontFamily, radii, targets, borderWidth, spacing, tabularNums } from '../constants/tokens';

interface ListRowProps {
  title: string;
  subtitle?: string;
  imageUrl?: string | null;
  // Trailing price text (e.g. "R$ 24,90"), right-aligned, bold, tabular-nums.
  // "—" + muted is the "sem preço hoje" rendering (2a/4a on the artifact).
  value?: string;
  // "sem preço hoje" treatment (verified on the artifact's own row markup):
  // title drops to colors.secondary (subtitle is already that color), value
  // and chevron drop further to colors.absence — two different mutes, not one.
  muted?: boolean;
  chevron?: boolean; // fato nunca leva chevron — só linhas tocáveis
  // Onboarding's city-picker row (already shipped) relies on the original
  // brandInk default; Raiz/Resultado's price rows pass colors.brand
  // explicitly (verified var(--brand) on their own artifact markup) rather
  // than changing what every existing caller renders.
  chevronColor?: string;
  // Ajustes rows without a subtitle are 56 tall on the artifact; every other
  // screen keeps 64.
  compact?: boolean;
  leading?: ReactNode; // e.g. a chain logo, before the text
  onRemove?: (e: GestureResponderEvent) => void; // presence alone shows the leading ✕
  onPress?: (e: GestureResponderEvent) => void;
}

// Card-styled row (min-height 64, or 56 when `compact`; verified on the
// artifact) used across Raiz/Resultado/Ajustes. No image_url → no thumbnail
// slot and no gray placeholder square; the row just closes the gap (per the
// 91.7%-coverage decision in docs/poup-mlp-decisoes.md).
export function ListRow({
  title,
  subtitle,
  imageUrl,
  value,
  muted,
  chevron,
  chevronColor = colors.brandInk,
  compact,
  leading,
  onRemove,
  onPress,
}: ListRowProps) {
  const Body = onPress ? Pressable : View;
  // The whole card dims (7a: linha · opacidade 0,6), not just the body, so the
  // feedback lives on the outer card and the body only drives it.
  const fb = usePressFeedback('row');
  const resolvedChevronColor = muted ? colors.absence : chevronColor;

  // The ✕ and the tappable body are siblings, not parent/child: a screen
  // reader treats a Pressable as one accessible element and hides whatever is
  // nested inside it, so a nested ✕ was unreachable. Padding lives on the two
  // pieces (not on the outer View) so the body's hit area still spans the row.
  return (
    <Animated.View style={[styles.row, compact && styles.rowCompact, fb.style]}>
      {onRemove && (
        <Pressable onPress={onRemove} accessibilityRole="button" accessibilityLabel={`Remover ${title}`} style={styles.removeTarget}>
          <X size={20} color={colors.absence} strokeWidth={2.2} />
        </Pressable>
      )}
      <Body
        style={[styles.body, onRemove ? styles.bodyAfterRemove : styles.bodyAlone]}
        onPress={onPress}
        onPressIn={onPress ? fb.onPressIn : undefined}
        onPressOut={onPress ? fb.onPressOut : undefined}
        accessibilityRole={onPress ? 'button' : undefined}
      >
        {leading}
        {imageUrl ? <Image source={{ uri: imageUrl }} style={styles.thumbnail} /> : null}
        <View style={styles.textColumn}>
          {/* No numberOfLines cap: "nome quebra em 2 linhas, nunca reticências
              — o tamanho distingue as linhas; altura da linha acompanha"
              (docs/poup-mlp-decisoes.md, Resultado). Most names fit 2 lines,
              but the row grows for the ones that don't rather than truncate —
              real catalog names (e.g. "Refrigerante Coca Cola Pet Sem Açúcar
              200ml") can run longer than the artifact's own examples. */}
          <Text style={[styles.title, muted && styles.titleMuted]}>{title}</Text>
          {subtitle ? (
            // 2 lines, not 1: the subtitle carries the winning branch name
            // ("menor no Tenda Atacado - Matão"), and cutting it to "Tenda
            // Atacado - Mat…" hides which branch wins. Still capped so a
            // pathological name can't grow the row without bound.
            <Text style={styles.subtitle} numberOfLines={2}>
              {subtitle}
            </Text>
          ) : null}
        </View>
        {value ? <Text style={[styles.value, muted && styles.valueMuted]}>{value}</Text> : null}
        {chevron && <ChevronRight size={18} color={resolvedChevronColor} strokeWidth={2.4} />}
      </Body>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'stretch',
    minHeight: 64,
    backgroundColor: '#fff',
    borderWidth,
    borderColor: colors.border,
    borderRadius: radii.md,
  },
  rowCompact: {
    minHeight: 56,
  },
  body: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.md,
    paddingRight: spacing.lg,
  },
  bodyAlone: {
    paddingLeft: spacing.lg,
  },
  // The ✕ target (44) starts 2 from the edge and ends 46 in, i.e. 12 before
  // the content: same visual gap as before the ✕ and body became siblings.
  bodyAfterRemove: {
    paddingLeft: spacing.md,
  },
  removeTarget: {
    width: targets.touch,
    height: targets.touch,
    alignSelf: 'center',
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: spacing.lg - spacing.md, // touch target stays 44, visual gap stays 12
  },
  thumbnail: {
    width: targets.touch,
    height: targets.touch,
    borderRadius: 8,
  },
  textColumn: {
    flex: 1,
    minWidth: 0,
  },
  title: {
    fontFamily: fontFamily.semibold,
    fontSize: 16,
    color: colors.ink,
  },
  subtitle: {
    fontFamily: fontFamily.medium,
    fontSize: 13,
    color: colors.secondary,
    marginTop: 2,
  },
  value: {
    fontFamily: fontFamily.extrabold,
    fontSize: 18,
    color: colors.ink,
    ...tabularNums,
  },
  titleMuted: {
    color: colors.secondary,
  },
  valueMuted: {
    color: colors.absence,
  },
});
