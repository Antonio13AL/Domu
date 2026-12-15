import { useCallback, useEffect, useState } from "react";
import { getMeetings } from "../api/meetingsApi.js";
import { getVotes } from "../api/votesApi.js";

/**
 * Agregado «todas las votaciones» de la comunidad.
 *
 * El backend no expone un listado global de votaciones (solo
 * `GET /votes/meetings/:meetingId`), así que esta vista carga las
 * juntas de la comunidad (`GET /meetings/communities/:id`, hasta
 * el límite máximo de100 por página) y después las votaciones de
 * cada junta en paralelo, devolviendo las filas aplanadas con el
 * título de su junta para el chip de la tarjeta.
 *
 * Sin comunidad activa no se pide nada: `items` queda en `[]`.
 * Cualquier fallo (incluida la cancelación) se gestiona como en
 * `useApi`: `AbortError`/`ABORTED` se ignoran y el resto pasa a
 * `error` con `refetch` para reintentar.
 *
 * @param {number|null} communityId - Comunidad activa o `null`.
 * @returns {{items: object[]|null, loading: boolean, error: object|null, refetch: () => void}}
 *   Votaciones aplanadas (`vote` + `meetingTitle`/`meetingId`), carga, error y reintento.
 */
export function useVotesOverview(communityId) {
  const [items, setItems] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    // Sin comunidad no se pide nada: la vista pinta su estado vacío
    // sin llegar a consultar (no se toca ningún estado aquí para
    // no disparar renders en cascada desde el efecto).
    if (!communityId) return undefined;

    const controller = new AbortController();
    let alive = true;

    (async () => {
      setLoading(true);
      setError(null);
      try {
        const list = await getMeetings(
          communityId,
          { page: 1, limit: 100 },
          { signal: controller.signal },
        );
        const meetings = list?.meetings ?? [];
        // Votaciones de cada junta en paralelo (mismo signal de
        // cancelación; una falla propaga el error general).
        const batches = await Promise.all(
          meetings.map((meeting) =>
            getVotes(
              meeting.id_meeting,
              { limit: 100 },
              { signal: controller.signal },
            ),
          ),
        );
        if (!alive) return;
        const flat = [];
        meetings.forEach((meeting, index) => {
          for (const vote of batches[index]?.votes ?? []) {
            flat.push({
              ...vote,
              meetingId: meeting.id_meeting,
              meetingTitle: meeting.title,
            });
          }
        });
        setItems(flat);
      } catch (err) {
        if (
          !alive ||
          err?.name === "AbortError" ||
          err?.code === "ABORTED"
        ) {
          return;
        }
        setError(err);
      } finally {
        if (alive) setLoading(false);
      }
    })();

    return () => {
      alive = false;
      controller.abort();
    };
  }, [communityId, reloadKey]);

  const refetch = useCallback(() => {
    setReloadKey((key) => key + 1);
  }, []);

  return { items, loading, error, refetch };
}
