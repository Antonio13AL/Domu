/**
 * Hook `usePagination`: estado de paginación de listados.
 *
 * Mantiene `page`, `limit` y `total`, calcula `totalPages` y expone `change`
 * (actualización parcial) y `reset` (vuelve a los valores iniciales).
 * El límite superior de página lo decide la vista con `totalPages`, para no
 * pisar un `total` que aún esté cargando.
 */
import { useCallback, useState } from 'react';

/**
 * Gestiona la paginación de un listado.
 *
 * @param {number} [initialPage=1] - Página inicial (mínimo 1).
 * @param {number} [initialLimit=10] - Tamaño de página inicial.
 * @returns {{
 *   page: number, limit: number, total: number, totalPages: number,
 *   setPage: (page: number) => void,
 *   setLimit: (limit: number) => void,
 *   setTotal: (total: number) => void,
 *   change: (patch: {page?: number, limit?: number, total?: number}) => void,
 *   reset: () => void
 * }}
 */
export function usePagination(initialPage = 1, initialLimit = 10) {
  const [page, setPageState] = useState(Math.max(1, initialPage));
  const [limit, setLimitState] = useState(Math.max(1, initialLimit));
  const [total, setTotalState] = useState(0);

  /** Página válida: nunca por debajo de 1. */
  const setPage = useCallback((value) => {
    setPageState(Math.max(1, Number(value) || 1));
  }, []);

  /** Tamaño de página válido: nunca por debajo de 1. */
  const setLimit = useCallback((value) => {
    setLimitState(Math.max(1, Number(value) || 1));
  }, []);

  /** Total de registros (negativos se tratan como 0). */
  const setTotal = useCallback((value) => {
    setTotalState(Math.max(0, Number(value) || 0));
  }, []);

  /**
   * Actualiza de forma parcial el estado de paginación.
   *
   * @param {{page?: number, limit?: number, total?: number}} [patch] - Campos a cambiar.
   */
  const change = useCallback(
    (patch = {}) => {
      if (patch.page !== undefined) setPage(patch.page);
      if (patch.limit !== undefined) setLimit(patch.limit);
      if (patch.total !== undefined) setTotal(patch.total);
    },
    [setPage, setLimit, setTotal],
  );

  /** Vuelve a la paginación inicial (página y límite) y limpia el total. */
  const reset = useCallback(() => {
    setPageState(Math.max(1, initialPage));
    setLimitState(Math.max(1, initialLimit));
    setTotalState(0);
  }, [initialPage, initialLimit]);

  const totalPages = Math.max(1, Math.ceil(total / limit));

  return { page, limit, total, totalPages, setPage, setLimit, setTotal, change, reset };
}

export default usePagination;
