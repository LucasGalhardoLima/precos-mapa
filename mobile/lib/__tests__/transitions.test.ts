// Mesmo motivo de __tests__/constants/motion.test.ts: o mock global do reanimated quebra aqui.
jest.mock('react-native-reanimated', () => ({ Easing: { bezier: () => () => 0 } }));

import { motion } from '../../constants/motion';
import {
  FIRST_SCREEN_ENTER_DELAY_MS,
  NATIVE_PUSH_MS,
  SPLASH_HIDE_OPTIONS,
  VIA_SCAN,
  onboardingScreenOptions,
  previousStep,
  productScreenOptions,
  raizScreenOptions,
  resultadoSwap,
  scanScreenOptions,
  shouldClearSearchOnBack,
  shouldDismissSheet,
  splashWaitsForScreen,
  stackScreenOptions,
  stepDirection,
} from '../transitions';

describe('shouldDismissSheet (6f)', () => {
  const height = 400;
  it('closes past 30% of the height', () => {
    expect(shouldDismissSheet({ translationY: 121, velocityY: 0, height })).toBe(true);
  });
  it('returns at exactly 30% and below when slow', () => {
    expect(shouldDismissSheet({ translationY: 120, velocityY: 0, height })).toBe(false);
    expect(shouldDismissSheet({ translationY: 10, velocityY: 799, height })).toBe(false);
  });
  it('closes past 800 pt/s even for a short drag', () => {
    expect(shouldDismissSheet({ translationY: 10, velocityY: 801, height })).toBe(true);
  });
  it('an upward fling never closes', () => {
    expect(shouldDismissSheet({ translationY: 0, velocityY: -2000, height })).toBe(false);
  });
  it('an unmeasured sheet never closes', () => {
    expect(shouldDismissSheet({ translationY: 500, velocityY: 2000, height: 0 })).toBe(false);
  });
});

describe('stack options (6a–6e)', () => {
  it('uses the native animation unless Reduzir movimento is on', () => {
    expect(stackScreenOptions(false)).toEqual({ animation: 'default' });
  });
  it('Reduzir movimento turns every stack transition into a 200 ms fade', () => {
    expect(stackScreenOptions(true)).toEqual({ animation: 'fade', animationDuration: 200 });
    expect(scanScreenOptions(true)).toMatchObject({ animation: 'fade', animationDuration: 200 });
  });
  it('Scanner is a full-screen modal that cannot be dragged shut', () => {
    expect(scanScreenOptions(false)).toMatchObject({ presentation: 'fullScreenModal', gestureEnabled: false });
  });
  it('Raiz appears with a 200 ms fade when the stack is replaced (onboarding → Raiz)', () => {
    expect(raizScreenOptions()).toEqual({ animation: 'fade', animationDuration: 200 });
  });
  it('Resposta fades in only while it carries via=scan', () => {
    expect(productScreenOptions({ id: '1', via: VIA_SCAN }, false)).toMatchObject({ animation: 'fade' });
    expect(productScreenOptions({ id: '1' }, false)).toEqual({ animation: 'default' });
    expect(productScreenOptions(undefined, false)).toEqual({ animation: 'default' });
    expect(productScreenOptions({ id: '1' }, true)).toMatchObject({ animation: 'fade' });
  });
});

describe('resultadoSwap (6g vs 5e)', () => {
  it('cross-fades only when the answer is already there', () => {
    expect(resultadoSwap(false)).toEqual({ raizExit: 'fade', resultadoEnter: 'fade' });
  });
  it('cuts to the skeleton while still searching', () => {
    expect(resultadoSwap(true)).toEqual({ raizExit: 'cut', resultadoEnter: 'cut' });
  });
});

describe('back handling', () => {
  it('Android back clears the search only with Resultado open', () => {
    expect(shouldClearSearchOnBack(true)).toBe(true);
    expect(shouldClearSearchOnBack(false)).toBe(false);
  });
  it('onboarding: step 2 and the detours go back to step 1; step 1 exits', () => {
    expect(previousStep('items')).toBe('location');
    expect(previousStep('city')).toBe('location');
    expect(previousStep('outside')).toBe('location');
    expect(previousStep('location')).toBeNull();
  });
  it('direction follows depth', () => {
    expect(stepDirection('location', 'items')).toBe('forward');
    expect(stepDirection('city', 'items')).toBe('forward');
    expect(stepDirection('items', 'location')).toBe('back');
    expect(stepDirection('outside', 'location')).toBe('back');
  });
});

it('the emulated onboarding push lasts as long as the iOS one', () => {
  expect(NATIVE_PUSH_MS).toBe(350);
});

describe('passagem do splash (4c)', () => {
  it('waits for Raiz and Onboarding to lay out', () => {
    expect(splashWaitsForScreen('/')).toBe(true);
    expect(splashWaitsForScreen('/onboarding')).toBe(true);
  });
  it('does not wait on a route a link opens directly (no screen there would hide it)', () => {
    expect(splashWaitsForScreen('/product/123')).toBe(false);
    expect(splashWaitsForScreen('/scan')).toBe(false);
    expect(splashWaitsForScreen('/settings')).toBe(false);
  });
  it('splash leaves in 150 ms; first screen enters at 100 ms for 200 ms: 300 ms total', () => {
    expect(SPLASH_HIDE_OPTIONS).toEqual({ duration: motion.saida.duration, fade: true });
    expect(motion.saida.duration).toBe(150);
    expect(FIRST_SCREEN_ENTER_DELAY_MS + motion.suave.duration).toBe(motion.confirma);
  });
  it('enters Onboarding without the stack push: the splash crossfade is the movement', () => {
    expect(onboardingScreenOptions()).toEqual({ animation: 'none' });
  });
});
