import { useEffect, useState } from 'react';
import { motion } from '../constants/motion';
import { useMomentary } from './use-momentary';

// "ver mais N" / "ver todos" (prancha 7e). Em dois passos: primeiro o link
// recebe o `exiting` (o Reanimated usa o último `exiting` registrado antes de
// a view sair), e só no render seguinte a lista cresce. As linhas a partir de
// `revealFrom` montam com o aparecer suave, todas juntas.
export function useReveal(expand: () => void) {
  const [pendingFrom, setPendingFrom] = useState<number | null>(null);
  const [revealFrom, raiseReveal] = useMomentary<number>(motion.suave.duration);

  useEffect(() => {
    if (pendingFrom === null) return;
    raiseReveal(pendingFrom);
    expand();
    setPendingFrom(null);
    // `expand` é lido no momento; só o pedido dispara.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingFrom]);

  return { linkLeaving: pendingFrom !== null, revealFrom, reveal: setPendingFrom };
}
