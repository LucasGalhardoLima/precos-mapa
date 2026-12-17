// Tokens de movimento (prancha 9a): 4 durações, 2 molas. Valores exatos do handoff.
import { Easing } from 'react-native-reanimated';

export const ease = {
  entrada: Easing.bezier(0.2, 0, 0, 1), // o que chega
  saida: Easing.bezier(0.4, 0, 1, 1), // o que vai embora
};

export const motion = {
  toque: { duration: 100, easing: ease.entrada }, // volta do estado pressionado
  saida: { duration: 150, easing: ease.saida }, // tudo que sai
  suave: { duration: 200, easing: ease.entrada }, // tudo que aparece; saída de folha usa ease.saida
  confirma: 300, // leitura do scanner; janela total da abertura
};

export const spring = {
  folha: { damping: 35, stiffness: 300, mass: 1, overshootClamping: true }, // entrada e soltar do arrasto
  layout: { damping: 45, stiffness: 500, mass: 1, overshootClamping: true }, // altura que muda
};

// Esperas (temporizadores, não animação), em ms.
export const wait = { skeleton: 300, staleRowsInSearch: 300, offline: 8000, undo: 5000 } as const;

// Estado pressionado (prancha 7a). Com "Reduzir movimento" as escalas viram opacidade 0,6.
export const pressed = { rowOpacity: 0.6, linkOpacity: 0.5, buttonScale: 0.97, chipScale: 0.96, reducedOpacity: 0.6 } as const;
