import { useCallback, useEffect, useRef, useState } from "react";
import { getIssues } from "../../../api/issuesApi.js";

/** Estados que se recuentan (uno por segmento de la franja). */
const COUNT_STATUSES = ["PENDING", "IN_PROGRESS", "RESOLVED", "REJECTED"];

/**
 * Hook `useIssuesCounts`: recuentos reales de la comunidad.
 *
 * La API no expone agregados, así que se pide el `total` de cada
 * estado (y el de las urgentes) con `limit=1`: cinco peticiones
 * ligeras que devuelven exactamente lo que muestran las tarjetas
 * métricas y los recuentos de la segmentación, tanto para
 * `NEIGHBOR` como para `PRESIDENT`.
 *
 * Se cancela sola al cambiar de comunidad o al desmontar, y `refresh`
 * permite recalcular tras un cambio de estado.
 *
 * @param {number|string|null} communityId - Comunidad activa.
 * @returns {{counts: Record<string, number>|null, urgent: number|null,
 *   loading: boolean, error: Error|null, refresh: () => Promise<void>}}
 *   Recuentos por estado, total de urgentes, estado de la carga y
 *   recálculo manual.
 */
export function useIssuesCounts(communityId) {
  const [state, setState] = useState({
    counts: null,
    urgent: null,
    loading: false,
    error: null,
  });
  const controllerRef = useRef(null);

  const fetchCounts = useCallback(async () => {
    // Sin comunidad no se pide nada (la vista ya lo explicaría).
    if (!communityId) {
      controllerRef.current?.abort();
      setState({ counts: null, urgent: null, loading: false, error: null });
      return;
    }

    controllerRef.current?.abort();
    const controller = new AbortController();
    controllerRef.current = controller;
    setState((previous) => ({ ...previous, loading: true, error: null }));

    try {
      const [byStatus, urgentResult] = await Promise.all([
        Promise.all(
          COUNT_STATUSES.map((status) =>
            getIssues(
              communityId,
              { status, limit: 1 },
              { signal: controller.signal },
            ),
          ),
        ),
        getIssues(
          communityId,
          { priority: "URGENT", limit: 1 },
          { signal: controller.signal },
        ),
      ]);

      if (controller.signal.aborted) return;

      setState({
        counts: Object.fromEntries(
          COUNT_STATUSES.map((status, index) => [
            status,
            byStatus[index].total,
          ]),
        ),
        urgent: urgentResult.total,
        loading: false,
        error: null,
      });
    } catch (err) {
      // Una cancelación no es un error visible para la vista.
      if (
        controller.signal.aborted ||
        err?.name === "AbortError" ||
        err?.code === "ABORTED"
      ) {
        return;
      }
      setState((previous) => ({ ...previous, loading: false, error: err }));
    }
  }, [communityId]);

  useEffect(() => {
    fetchCounts();
    return () => controllerRef.current?.abort();
  }, [fetchCounts]);

  return { ...state, refresh: fetchCounts };
}

export default useIssuesCounts;
