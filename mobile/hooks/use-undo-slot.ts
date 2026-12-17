import { useEffect, useRef, useState } from 'react';
import { createUndoSlot, type UndoSlot } from '../lib/undo-slot';

// Faixa "desfazer" (7d): ver lib/undo-slot.ts. Desmontar a tela só para o
// relógio, e a remoção, já gravada, vale.
export function useUndoSlot<T>() {
  const [pending, setPending] = useState<T | null>(null);
  const slot = useRef<UndoSlot<T> | null>(null);
  if (!slot.current) slot.current = createUndoSlot<T>(setPending);

  useEffect(() => () => slot.current?.cancel(), []);

  return { pending, offer: slot.current.offer, take: slot.current.take, drop: slot.current.drop };
}
