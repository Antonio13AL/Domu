/**
 * Hook `useDebounce`: retrasa la propagación de un valor.
 *
 * Pensado para campos de búsqueda: el valor «debounced» solo cambia cuando
 * deja de llegar actualizaciones durante `delay` ms. Se limpia el temporizador
 * al desmontar.
 */
import { useEffect, useState } from 'react';

/**
 * Devuelve una versión retardada del valor recibido.
 *
 * @param {*} value - Valor a debounced.
 * @param {number} [delay=300] - Milisegundos de espera.
 * @returns {*} Valor sin cambiar durante `delay` ms.
 */
export function useDebounce(value, delay = 300) {
  const [debouncedValue, setDebouncedValue] = useState(value);

  useEffect(() => {
    const timeout = setTimeout(() => setDebouncedValue(value), delay);
    return () => clearTimeout(timeout);
  }, [value, delay]);

  return debouncedValue;
}

export default useDebounce;
