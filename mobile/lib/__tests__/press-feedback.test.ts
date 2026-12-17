// Mesmo motivo de __tests__/constants/motion.test.ts: o mock global do reanimated quebra aqui.
jest.mock('react-native-reanimated', () => ({ Easing: { bezier: () => () => 0 } }));

import { pressTarget } from '../press-feedback';

describe('pressTarget (7a)', () => {
  it('uses the exact pressed values', () => {
    expect(pressTarget('row', false)).toEqual({ prop: 'opacity', value: 0.6 });
    expect(pressTarget('link', false)).toEqual({ prop: 'opacity', value: 0.5 });
    expect(pressTarget('button', false)).toEqual({ prop: 'scale', value: 0.97 });
    expect(pressTarget('chip', false)).toEqual({ prop: 'scale', value: 0.96 });
  });

  it('turns scales into opacity 0.6 under "Reduzir movimento"', () => {
    expect(pressTarget('button', true)).toEqual({ prop: 'opacity', value: 0.6 });
    expect(pressTarget('chip', true)).toEqual({ prop: 'opacity', value: 0.6 });
    // Opacity already changes no size: unchanged.
    expect(pressTarget('row', true)).toEqual({ prop: 'opacity', value: 0.6 });
    expect(pressTarget('link', true)).toEqual({ prop: 'opacity', value: 0.5 });
  });
});
