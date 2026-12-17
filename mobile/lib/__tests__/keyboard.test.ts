import { keyboardAvoidPadding, keyboardDismissMode } from '../keyboard';

describe('keyboardAvoidPadding', () => {
  it('fechado não reserva espaço', () => {
    expect(keyboardAvoidPadding(0, 34)).toBe(0);
  });

  it('desconta o inset inferior que a tela já recua', () => {
    expect(keyboardAvoidPadding(336, 34)).toBe(302);
  });

  it('nunca fica negativo enquanto o teclado ainda é menor que o inset', () => {
    expect(keyboardAvoidPadding(20, 34)).toBe(0);
  });

  it('sem inset (Android sem barra) usa a altura inteira', () => {
    expect(keyboardAvoidPadding(280, 0)).toBe(280);
  });
});

describe('keyboardDismissMode', () => {
  it('iOS: interativo', () => {
    expect(keyboardDismissMode('ios')).toBe('interactive');
  });

  it('Android: ao arrastar', () => {
    expect(keyboardDismissMode('android')).toBe('on-drag');
  });
});
