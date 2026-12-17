import type { Platform as PlatformType } from 'react-native';

// Teclado com a lista (prancha 7f). Sem React nem Reanimated para rodar no jest.

// O teclado cobre a janela inteira por baixo, mas a tela já recua o seu próprio
// inset inferior (barra de início / de navegação): só o que passa disso precisa
// virar espaço. Contar os dois faria a lista encolher a mais.
export function keyboardAvoidPadding(keyboardHeight: number, bottomInset: number): number {
  'worklet'; // chamada de dentro do estilo animado, na thread de UI
  return Math.max(0, keyboardHeight - bottomInset);
}

// Arrastar a lista para baixo recolhe o teclado: interativo no iOS (o teclado
// segue o dedo), ao arrastar no Android (não há arrasto interativo nativo).
export function keyboardDismissMode(os: typeof PlatformType.OS): 'interactive' | 'on-drag' {
  return os === 'ios' ? 'interactive' : 'on-drag';
}
