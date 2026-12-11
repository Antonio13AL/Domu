import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';

/**
 * Servidor MSW compartido por la suite unitaria.
 * Los tests declaran sus handlers con `server.use(...)`; aquí solo viven los
 * endpoints por defecto para que las peticiones no previstas fallen ruidoso.
 */
export const server = setupServer(
  http.get('*/api/v1/health', () =>
    HttpResponse.json({ status: 'success', data: { ok: true } })
  ),
  // Listado de votaciones de una junta: lo consume `MeetingDetailView`
  // en cualquier test que monte el detalle. Por defecto, sin
  // votaciones; los que necesiten datos lo sobrescriben con
  // `server.use(...)` (los handlers propios tienen prioridad).
  http.get('*/api/v1/votes/meetings/*', () =>
    envelope({ votes: [], page: 1, limit: 100, total: 0, total_pages: 0 })
  ),
  // Resultados de una votación: lo consume `VoteDetailView` cuando la
  // votación está cerrada (o el rol es presidencia). Por defecto,
  // recuento a cero; los tests con datos lo sobrescriben con
  // `server.use(...)`.
  http.get('*/api/v1/votes/*/results', () =>
    envelope({
      results: { AGREE: 0, DISAGREE: 0, NULL: 0 },
      total_responses: 0,
    })
  ),
  // Disponibilidad de un espacio: la consume `AvailabilityGrid` en todo
  // test que monte la vista de reservas. Por defecto, día sin ocupadas.
  http.get('*/api/v1/bookings/availability/communities/*', ({ request }) => {
    const url = new URL(request.url);
    return envelope({
      availability: {
        space_name: url.searchParams.get('space_name') ?? '',
        booking_date: url.searchParams.get('booking_date') ?? '',
        occupied: [],
      },
    });
  })
);

/**
 * Helper compartido: responde con el sobre estándar `{ status, data }` de la API.
 *
 * @param {unknown} data - Contenido del bloque `data`.
 * @param {number} [status=200] - Código HTTP de la respuesta.
 * @returns {Response} Respuesta JSON lista para el handler de MSW.
 */
export const envelope = (data, status = 200) =>
  HttpResponse.json({ status: 'success', data }, { status });
