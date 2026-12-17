import { wait } from '../constants/motion';

// Faixa "desfazer" de Ajustes (prancha 7d), sem React para rodar no jest com
// relógio falso. Um lugar só, não uma pilha: remover outro item enquanto a
// faixa está aberta reinicia os 5 s e passa a nomear o último; o anterior fica
// removido de vez (10a). Sair da tela só cancela o relógio: a remoção já está
// gravada, então ela vale.
export interface UndoSlot<T> {
  offer(entry: T): void;
  take(): T | null;
  // Retira só se ainda for esta entrada: a gravação que falhou não pode
  // apagar a faixa de uma remoção mais nova.
  drop(entry: T): void;
  cancel(): void;
}

export function createUndoSlot<T>(onChange: (entry: T | null) => void, ms: number = wait.undo): UndoSlot<T> {
  let current: T | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;

  const stop = () => {
    if (timer) clearTimeout(timer);
    timer = null;
  };
  const set = (entry: T | null) => {
    current = entry;
    onChange(entry);
  };

  return {
    offer(entry) {
      stop();
      set(entry);
      timer = setTimeout(() => {
        timer = null;
        set(null);
      }, ms);
    },
    take() {
      stop();
      const entry = current;
      if (entry !== null) set(null);
      return entry;
    },
    drop(entry) {
      if (current !== entry) return;
      stop();
      set(null);
    },
    cancel: stop,
  };
}
