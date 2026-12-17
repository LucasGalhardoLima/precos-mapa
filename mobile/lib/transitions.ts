import { Platform } from 'react-native';
import { motion } from '../constants/motion';

// Regras de transição da prancha 6 (6a–6g), sem React nem Reanimated para
// rodarem no jest sem renderizador.

// Empilhar/desempilhar e modal de tela cheia são da plataforma (react-native-screens)
// e ficam fora dos 4 tokens; este é só o tempo do empilhar lateral emulado dentro
// do Onboarding (6e), que não é uma rota própria. ≈ UINavigationController.
export const NATIVE_PUSH_MS = 350;

// Folhas (6f): fecha se passou de 30% da altura ou se a velocidade passa de 800 pt/s.
export const SHEET_DISMISS_FRACTION = 0.3;
export const SHEET_DISMISS_VELOCITY = 800;

// Opacidade do fundo da folha aberta: ink a 40% (colors.backdrop).
export const SHEET_BACKDROP_OPACITY = 0.4;

export function shouldDismissSheet({
  translationY,
  velocityY,
  height,
}: {
  translationY: number;
  velocityY: number;
  height: number;
}): boolean {
  'worklet'; // chamada de dentro do gesto de arrasto, na thread de UI
  if (height <= 0) return false;
  return translationY > height * SHEET_DISMISS_FRACTION || velocityY > SHEET_DISMISS_VELOCITY;
}

// Pilha (6a–6f). Sem "Reduzir movimento" a animação é a nativa da plataforma;
// com ele, todas as transições de pilha e modal viram aparecer suave.
// `animationDuration` só vale no iOS; no Android o fade é o do react-native-screens.
interface StackOptions {
  animation?: 'default' | 'fade' | 'slide_from_bottom' | 'none';
  animationDuration?: number;
  presentation?: 'fullScreenModal';
  gestureEnabled?: boolean;
}

const FADE: StackOptions = { animation: 'fade', animationDuration: motion.suave.duration };

export function stackScreenOptions(reduceMotion: boolean): StackOptions {
  return reduceMotion ? FADE : { animation: 'default' };
}

// 6b: modal de baixo, tela cheia, sem arrastar para fechar (a mão está mirando
// a câmera). No iOS o 'default' de um modal já sobe de baixo; no Android o
// 'default' é o de um card, então o modal de baixo é pedido explicitamente.
export function scanScreenOptions(reduceMotion: boolean): StackOptions {
  return {
    presentation: 'fullScreenModal',
    gestureEnabled: false,
    ...(reduceMotion ? FADE : { animation: Platform.OS === 'android' ? 'slide_from_bottom' : 'default' }),
  };
}

// 6e: Onboarding → Raiz troca a pilha e a Raiz aparece suave (200 ms), com ou
// sem "Reduzir movimento". A saída da Raiz (empilhar outra tela) usa a animação
// da tela que entra, então isto não muda Raiz → Resposta.
export function raizScreenOptions(): StackOptions {
  return FADE;
}

// 4c: a única entrada no Onboarding é a guarda da Raiz no primeiro uso, ainda
// sob o splash. O movimento até ele é o da passagem do splash (mesmo da Raiz),
// não o empilhar: a pilha troca sem animação.
export function onboardingScreenOptions(): StackOptions {
  return { animation: 'none' };
}

// 4c: o splash sai em motion.saida e a primeira tela entra em motion.suave
// começando aos 100 ms (300 ms no total, motion.confirma).
export const FIRST_SCREEN_ENTER_DELAY_MS = 100;
export const SPLASH_HIDE_OPTIONS = { duration: motion.saida.duration, fade: true } as const;

// O splash espera a primeira tela desenhar só nos destinos da abertura (Raiz,
// que redireciona ao Onboarding no primeiro uso, e o próprio Onboarding). Um
// link que abre direto outra rota não tem quem avise: sai assim que a pilha
// desenha, senão o splash ficaria para sempre.
export function splashWaitsForScreen(initialPathname: string): boolean {
  return initialPathname === '/' || initialPathname === '/onboarding';
}

// 6c: Scanner → Resposta é um replace e a Resposta aparece suave sobre o escuro;
// depois, "‹ voltar" é o empilhar lateral de sempre. A animação da Resposta é uma
// opção só (vale para entrar e para sair), então o fade vale enquanto o parâmetro
// `via=scan` existir e a tela o remove quando a transição termina.
export const VIA_SCAN = 'scan';

export function productScreenOptions(params: Record<string, unknown> | undefined, reduceMotion: boolean): StackOptions {
  return params?.via === VIA_SCAN ? FADE : stackScreenOptions(reduceMotion);
}

// 6g: o que acontece quando o Resultado toma o lugar da frase + itens, ou devolve.
// O cruzamento só acontece quando a resposta já chegou. Se ainda está buscando,
// o que entra é o esqueleto, que sempre entra em corte seco (5e), e a frase +
// itens saem junto, em corte, em vez de se sobrepor a ele.
export interface ResultadoSwap {
  raizExit: 'fade' | 'cut';
  resultadoEnter: 'fade' | 'cut';
}

export function resultadoSwap(isSearching: boolean): ResultadoSwap {
  return isSearching ? { raizExit: 'cut', resultadoEnter: 'cut' } : { raizExit: 'fade', resultadoEnter: 'fade' };
}

// A lista aparece começando aos 100 ms; a frase + itens saem em motion.saida.
export const RESULTADO_ENTER_DELAY_MS = 100;

// Android voltar com Resultado aberto limpa a busca; sem Resultado, deixa o
// sistema sair do app.
export function shouldClearSearchOnBack(resultadoActive: boolean): boolean {
  return resultadoActive;
}

// Onboarding (6e): passo 1 = localização e seus desvios (cidade, fora de
// Matão); passo 2 = itens. Voltar é entrar na tela de menor profundidade.
export type OnboardingStep = 'location' | 'city' | 'outside' | 'items';

const STEP_DEPTH: Record<OnboardingStep, number> = { location: 0, city: 1, outside: 1, items: 2 };

export function stepDirection(from: OnboardingStep, to: OnboardingStep): 'forward' | 'back' {
  return STEP_DEPTH[to] < STEP_DEPTH[from] ? 'back' : 'forward';
}

// Voltar (botão ou gesto): do passo 2, ou de um desvio do passo 1, volta ao
// passo 1; no passo 1 não há para onde voltar dentro do Onboarding.
export function previousStep(step: OnboardingStep): OnboardingStep | null {
  return step === 'location' ? null : 'location';
}
