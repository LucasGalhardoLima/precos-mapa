import { pressed } from '../constants/motion';

// Estado pressionado (prancha 7a), sem Reanimated para rodar no jest.
export type PressKind = 'row' | 'link' | 'button' | 'chip';

export interface PressTarget {
  prop: 'opacity' | 'scale';
  value: number;
}

// Botão preenchido escala sem mudar cor nem contraste; com "Reduzir movimento"
// nada muda de tamanho, então as escalas viram opacidade.
export function pressTarget(kind: PressKind, reduceMotion: boolean): PressTarget {
  switch (kind) {
    case 'row':
      return { prop: 'opacity', value: pressed.rowOpacity };
    case 'link':
      return { prop: 'opacity', value: pressed.linkOpacity };
    case 'button':
      return reduceMotion ? { prop: 'opacity', value: pressed.reducedOpacity } : { prop: 'scale', value: pressed.buttonScale };
    case 'chip':
      return reduceMotion ? { prop: 'opacity', value: pressed.reducedOpacity } : { prop: 'scale', value: pressed.chipScale };
  }
}
