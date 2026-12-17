import { View, Text, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, typography, radii, spacing } from '../constants/tokens';
import { Sheet, SheetDragZone } from './sheet';
import { ListRow } from './list-row';
import { BackLink } from './back-link';
import { ChainLogo } from './chain-logo';
import { SkeletonRows } from './skeleton';
import { FadeInContent } from './fade-in-content';
import { useLoadPhase } from '../hooks/use-load-phase';
import type { NearbyStore } from '../hooks/use-stores';

interface StorePickerSheetProps {
  visible: boolean;
  stores: NearbyStore[];
  isLoading: boolean;
  onClose: () => void;
  onClosed?: () => void;
  onPick: (chainLabel: string) => void;
}

// Folha "trocar" (Resposta, ONDE) — os 4 mercados, sobre a mesma Sheet das
// outras folhas (prancha 6f).
export function StorePickerSheet({ visible, stores, isLoading, onClose, onClosed, onPick }: StorePickerSheetProps) {
  const insets = useSafeAreaInsets();

  return (
    <Sheet visible={visible} onClose={onClose} onClosed={onClosed} style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, spacing.xl) }]}>
      <SheetDragZone>
        <View style={styles.dragZone}>
          <View style={styles.header}>
            <BackLink onPress={onClose} />
          </View>
          <Text style={styles.title}>Trocar mercado</Text>
        </View>
      </SheetDragZone>

      <StoreRows stores={stores} isLoading={isLoading} onPick={onPick} />
    </Sheet>
  );
}

// Its own component so the load clock starts when the sheet opens (Modal
// mounts its children only while visible): the sheet rises at once with its
// real title, and the skeleton enters only after 300 ms (prancha 5c).
function StoreRows({ stores, isLoading, onPick }: Pick<StorePickerSheetProps, 'stores' | 'isLoading' | 'onPick'>) {
  const { phase, fadeIn } = useLoadPhase(isLoading);
  if (isLoading) return phase === 'waiting' ? null : <SkeletonRows thumbnail />;
  return (
    <FadeInContent animate={fadeIn} style={styles.rows}>
      {stores.map((s) => (
        <ListRow
          key={s.chainLabel}
          title={s.chainLabel}
          leading={<ChainLogo chain={s.chainLabel} color={colors.ink} />}
          subtitle={s.distanceKm != null ? `${s.distanceKm.toFixed(1).replace('.', ',')} km` : undefined}
          chevron
          onPress={() => onPick(s.chainLabel)}
        />
      ))}
    </FadeInContent>
  );
}

const styles = StyleSheet.create({
  sheet: {
    maxHeight: '85%',
    backgroundColor: colors.background,
    borderTopLeftRadius: radii.lg,
    borderTopRightRadius: radii.lg,
    paddingHorizontal: 20,
    paddingTop: spacing.sm,
    gap: spacing.md,
  },
  dragZone: {
    gap: spacing.md,
  },
  header: {
    marginLeft: -spacing.sm,
  },
  title: {
    ...typography.phrase,
    color: colors.ink,
  },
  rows: {
    gap: spacing.sm,
    paddingBottom: spacing.xs,
  },
});
