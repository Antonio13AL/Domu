import { useCallback, useEffect, useRef, useState } from "react";
import { getIssues } from "../api/issuesApi.js";

/** Estados que se recuentan (uno por segmento de la franja). */
const COUNT_STATUSES = ["PENDING", "IN_PROGRESS", "RESOLVED", "REJECTED"];

/**
 * Hook `useIssuesCounts`: recuentos reales de la comunidad.
 *
 * @param {number|string|null} communityId - Comunidad activa.
 * @returns {{counts: Record<string, number>|null, urgent: number|null, loading: boolean, error: Error|null, refresh: () => Promise<void>}} Recuentos por estado, total de urgentes abiertas, estado de la carga y recálculo manual.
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
      const [byStatus, urgentPending, urgentProgress] = await Promise.all([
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
          { priority: "URGENT", status: "PENDING", limit: 1 },
          { signal: controller.signal },
        ),
        getIssues(
          communityId,
          { priority: "URGENT", status: "IN_PROGRESS", limit: 1 },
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
        // Solo las urgentes siguen «en pie»: al resolver o descartar una, la tarjeta «Urgencia alta» baja sola.
        urgent: urgentPending.total + urgentProgress.total,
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
