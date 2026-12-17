// O mock global do reanimated carrega react-native-worklets nativo e quebra aqui;
// estes testes só olham valores, então basta um Easing.bezier de mentira.
jest.mock('react-native-reanimated', () => ({ Easing: { bezier: () => () => 0 } }));

import { colors, dark, brandCoin } from '../../constants/tokens';
import { motion, spring, wait, pressed } from '../../constants/motion';

describe('motion tokens (prancha 9a)', () => {
  it('has the 4 durations', () => {
    expect(motion.toque.duration).toBe(100);
    expect(motion.saida.duration).toBe(150);
    expect(motion.suave.duration).toBe(200);
    expect(motion.confirma).toBe(300);
  });
  it('has 2 springs with overshootClamping', () => {
    expect(spring.folha).toEqual({ damping: 35, stiffness: 300, mass: 1, overshootClamping: true });
    expect(spring.layout).toEqual({ damping: 45, stiffness: 500, mass: 1, overshootClamping: true });
  });
  it('has waits and pressed values', () => {
    expect(wait).toEqual({ skeleton: 300, staleRowsInSearch: 300, offline: 8000, undo: 5000 });
    expect(pressed).toEqual({ rowOpacity: 0.6, linkOpacity: 0.5, buttonScale: 0.97, chipScale: 0.96, reducedOpacity: 0.6 });
  });
});

describe('added color tokens', () => {
  it('matches the handoff', () => {
    expect(colors.skeleton).toBe('#E3E9E6');
    expect(colors.red).toBe('#B4231B');
    expect(colors.redBg).toBe('#FBE5E3');
    expect(colors.backdrop).toBe('rgba(22,32,29,0.4)');
    expect(dark).toEqual({ bg: '#1C2422', text: '#C9D2CE' });
    expect(brandCoin.face).toBe('#F0B020');
    expect(colors.amberText).toBe('#9A5B00');
  });
});
