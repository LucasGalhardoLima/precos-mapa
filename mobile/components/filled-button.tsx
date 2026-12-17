import { Text, StyleSheet, type GestureResponderEvent } from 'react-native';
import { colors, fontFamily, radii, targets } from '../constants/tokens';
import { PressableFeedback } from './pressable-feedback';

interface FilledButtonProps {
  label: string;
  onPress?: (e: GestureResponderEvent) => void;
}

// Never disabled: mobile/CLAUDE.md — "nenhum botão fica desabilitado
// esperando o usuário fazer algo opcional". Pressed = scale 0.97 with color and
// contrast unchanged (prancha 7a); never Pressable's `style={({ pressed }) => ...}`
// form, which under nativewind's jsxImportSource dropped the whole style.
export function FilledButton({ label, onPress }: FilledButtonProps) {
  return (
    <PressableFeedback feedback="button" onPress={onPress} style={styles.button} accessibilityRole="button">
      <Text style={styles.label}>{label}</Text>
    </PressableFeedback>
  );
}

const styles = StyleSheet.create({
  button: {
    height: targets.button,
    backgroundColor: colors.brandInk,
    borderRadius: radii.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: {
    fontFamily: fontFamily.bold,
    fontSize: 16,
    color: '#fff',
  },
});
