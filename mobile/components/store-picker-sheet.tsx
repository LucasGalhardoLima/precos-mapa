import { Modal, View, Text, Pressable, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, typography, radii, spacing } from '../constants/tokens';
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
  onPick: (chainLabel: string) => void;
}

// Folha "trocar" (Resposta, ONDE) — os 4 mercados, mesmo padrão de Modal +
// backdrop já usado em product-sheet.tsx (onboarding), não @gorhom/bottom-
// sheet (instalado mas não usado em nenhuma tela nova ainda).
export function StorePickerSheet({ visible, stores, isLoading, onClose, onPick }: StorePickerSheetProps) {
  const insets = useSafeAreaInsets();

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.root}>
        <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Fechar" />
        <View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, spacing.xl) }]}>
          <View style={styles.header}>
            <BackLink onPress={onClose} />
          </View>
          <Text style={styles.title}>Trocar mercado</Text>

          <StoreRows stores={stores} isLoading={isLoading} onPick={onPick} />
        </View>
      </View>
    </Modal>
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
  root: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  backdrop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: colors.ink,
    opacity: 0.4,
  },
  sheet: {
    maxHeight: '85%',
    backgroundColor: colors.background,
    borderTopLeftRadius: radii.lg,
    borderTopRightRadius: radii.lg,
    paddingHorizontal: 20,
    paddingTop: spacing.sm,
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
