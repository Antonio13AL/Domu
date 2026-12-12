import { useEffect, useState } from "react";
import { getSpaces } from "../../../api/spacesApi.js";

/**
 * Catálogo real de espacios de la comunidad (`GET /spaces/:id`).
 *
 * Compartido por `BookingsView` (rejilla de disponibilidad del
 * listado) y `BookingCreateView` (selector + rejilla): la fuente de
 * verdad es la API — la rejilla ya no lleva catálogo propio.
 *
 * @param {number|string|null} communityId - Comunidad activa.
 * @returns {object[]|null} Espacios de la comunidad; `null` mientras
 *   carga o si no hay comunidad, y array (posiblemente vacío) después —
 *   vacío también si la petición falla.
 */
export function useSpacesQuery(communityId) {
  const [spaces, setSpaces] = useState(null);

  useEffect(() => {
    if (!communityId) return undefined;
    const controller = new AbortController();
    getSpaces(communityId, {}, { signal: controller.signal })
      .then((data) => setSpaces(data?.spaces ?? []))
      .catch(() => {
        if (!controller.signal.aborted) setSpaces([]);
      });
    return () => controller.abort();
  }, [communityId]);

  return spaces;
}
