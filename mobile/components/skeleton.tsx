import { View, Text, StyleSheet, type DimensionValue } from 'react-native';
import { colors, fontFamily, radii, borderWidth, spacing, targets } from '../constants/tokens';

// Skeleton of pranchas 4d/3e/5a/5c (measures from the artifact markup). Static
// on purpose: no shimmer, no pulse, no counter — it appears in a hard cut, so
// "Reduzir movimento" needs no variant.
export function SkeletonBar({ width, height, radius = height / 2 }: { width: DimensionValue; height: number; radius?: number }) {
  return <View style={[styles.bar, { width, height, borderRadius: radius }]} />;
}

interface SkeletonRowProps {
  // The 44 thumbnail block of 4d/3e. regras-de-design and the 5c note ("mesmo
  // componente do 4d") put it in the sheets too; only Raiz (5a) leaves it out,
  // since its real row has no thumbnail.
  thumbnail?: boolean;
  // Raiz (5a): the item's name is local and shows for real; only the
  // "menor no X" line and the price turn into bars.
  title?: string;
}

export function SkeletonRow({ thumbnail, title }: SkeletonRowProps) {
  if (title != null) {
    return (
      <View style={[styles.row, styles.rowCentered]}>
        <View style={styles.textColumn}>
          <Text style={styles.title} numberOfLines={1}>
            {title}
          </Text>
          <SkeletonBar width="45%" height={10} />
        </View>
        <SkeletonBar width={44} height={16} />
      </View>
    );
  }
  return (
    <View style={styles.row}>
      {thumbnail ? <View style={styles.thumbnail} /> : null}
      <View style={[styles.textColumn, styles.barsColumn]}>
        <SkeletonBar width="75%" height={14} />
        <SkeletonBar width="45%" height={10} />
      </View>
      <View style={styles.valueOffset}>
        <SkeletonBar width={44} height={16} />
      </View>
    </View>
  );
}

// The three rows every list loading state shows (4d, 3e, 5c, 5d).
export function SkeletonRows({ thumbnail }: { thumbnail?: boolean }) {
  return (
    <View style={styles.rows}>
      <SkeletonRow thumbnail={thumbnail} />
      <SkeletonRow thumbnail={thumbnail} />
      <SkeletonRow thumbnail={thumbnail} />
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    backgroundColor: colors.skeleton,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.md,
    minHeight: 64,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.lg,
    backgroundColor: '#fff',
    borderWidth,
    borderColor: colors.border,
    borderRadius: radii.md,
  },
  rowCentered: {
    alignItems: 'center',
  },
  thumbnail: {
    width: targets.touch,
    height: targets.touch,
    borderRadius: 10,
    backgroundColor: colors.skeleton,
  },
  textColumn: {
    flex: 1,
    minWidth: 0,
    gap: spacing.sm,
  },
  barsColumn: {
    paddingTop: 3,
  },
  valueOffset: {
    marginTop: 3,
  },
  title: {
    fontFamily: fontFamily.semibold,
    fontSize: 16,
    color: colors.ink,
  },
  rows: {
    gap: spacing.sm,
  },
});
