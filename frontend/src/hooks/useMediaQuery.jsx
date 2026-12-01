/**
 * Hook `useMediaQuery`: consulta de media query reactiva.
 *
 * Para cuando el CSS por sí solo no basta (p. ej. decidir si montar un
 * `Drawer` móvil). Se suscribe a `matchMedia` con `useSyncExternalStore`,
 * de modo que no hay `setState` dentro de efectos y la suscripción se retira
 * automáticamente al desmontar o al cambiar la consulta.
 */
import { useCallback, useSyncExternalStore } from 'react';

/**
 * Indica si el entorno soporta `matchMedia`.
 *
 * @returns {boolean} `true` en navegador con `matchMedia`.
 */
function canUseMatchMedia() {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function';
}

/**
 * Escucha una media query.
 *
 * @param {string} query - Consulta CSS (p. ej. `(max-width: 1023px)`).
 * @returns {boolean} `true` si la consulta se cumple ahora mismo.
 */
export function useMediaQuery(query) {
  const subscribe = useCallback((onChange) => {
    if (!canUseMatchMedia()) return () => {};

    const mediaQueryList = window.matchMedia(query);
    mediaQueryList.addEventListener('change', onChange);
    return () => mediaQueryList.removeEventListener('change', onChange);
  }, [query]);

  const getSnapshot = useCallback(() => {
    if (!canUseMatchMedia()) return false;
    return window.matchMedia(query).matches;
  }, [query]);

  const getServerSnapshot = useCallback(() => false, []);

  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}

export default useMediaQuery;
