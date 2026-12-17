import { useCallback, useEffect, useState } from 'react';

// Um valor que vive só durante um movimento. `entering` é lido quando a view
// monta: se a marca sobrevivesse ao movimento, montagens posteriores (ex.: abrir
// "ver todos os mercados") apareceriam suave sem terem sido pedidas.
export function useMomentary<T>(ms: number): [T | null, (value: T) => void] {
  // `n` reinicia o relógio quando o mesmo valor é erguido de novo.
  const [state, setState] = useState<{ value: T; n: number } | null>(null);
  const raise = useCallback((value: T) => setState((s) => ({ value, n: (s?.n ?? 0) + 1 })), []);

  useEffect(() => {
    if (!state) return;
    const t = setTimeout(() => setState(null), ms);
    return () => clearTimeout(t);
  }, [state, ms]);

  return [state?.value ?? null, raise];
}
